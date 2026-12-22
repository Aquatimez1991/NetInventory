//! One operator-approved domain workstation per request. No shell IPC, script
//! file, host-derived command text, remote process execution or saved identity.
use super::{Batch, Mode, Query, Report, Status, plan};
use serde::{Deserialize, Serialize};
use std::{
    ffi::OsString,
    io::{Read, Write},
    net::Ipv4Addr,
    os::windows::{ffi::OsStringExt, process::CommandExt},
    path::PathBuf,
    process::{Command, Stdio},
    thread,
    time::{Duration, Instant},
};
use windows_sys::Win32::System::SystemInformation::GetSystemDirectoryW;

const CLIENT: &str = include_str!("managed.ps1");
const MAX_RESPONSE: u64 = 6 * 1024 * 1024;
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Request<'a> {
    host_name: &'a str,
    address: Ipv4Addr,
    queries: &'a [Query],
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Response {
    status: Status,
    batches: Vec<Batch>,
}

fn powershell() -> Result<PathBuf, Status> {
    let mut buf = [0u16; 512];
    // SAFETY: caller owns this buffer, and checks the length before use.
    let n = unsafe { GetSystemDirectoryW(buf.as_mut_ptr(), buf.len() as u32) } as usize;
    if n == 0 || n >= buf.len() {
        return Err(Status::Unsupported);
    }
    Ok(PathBuf::from(OsString::from_wide(&buf[..n])).join(r"WindowsPowerShell\v1.0"))
}

fn request(input: &Request<'_>) -> Result<Response, Status> {
    #[cfg(not(test))]
    let client = CLIENT;
    #[cfg(test)]
    let mock = mock_client("");
    #[cfg(test)]
    let client = mock.as_str();
    exec_request(input, client)
}

#[cfg(test)]
fn mock_client(scenario: &str) -> String {
    let text = CLIENT
        .replace("[Net.Dns]::GetHostAddresses($fqdn)", "@('10.0.0.8')")
        .replace("New-CimSession", "New-SyntheticSession")
        .replace("Get-CimInstance", "Get-SyntheticInstance")
        .replace("Remove-CimSession", "Remove-SyntheticSession");
    assert!(
        !text.contains("Net.Dns")
            && !text.contains("CimSession -ComputerName")
            && !text.contains("Get-CimInstance")
    );
    format!(
        "$syntheticScenario = '{scenario}'\n{}\n{}",
        include_str!("../../../../tests/managed-fixture.ps1"),
        text
    )
}

fn exec_request(input: &Request<'_>, client: &str) -> Result<Response, Status> {
    let bytes = serde_json::to_vec(input).map_err(|_| Status::Error)?;
    let dir = powershell()?;
    let started = Instant::now();
    let mut child = Command::new(dir.join("powershell.exe"))
        .current_dir(&dir)
        .env("PSModulePath", dir.join("Modules"))
        .args([
            "-NoLogo",
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            client,
        ])
        .creation_flags(0x08000000) // CREATE_NO_WINDOW
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| Status::Unsupported)?;
    let response = (|| {
        let stdout = child.stdout.take().ok_or(Status::Error)?;
        let reader = thread::Builder::new()
            .spawn(move || {
                let mut data = Vec::new();
                stdout
                    .take(MAX_RESPONSE + 1)
                    .read_to_end(&mut data)
                    .map(|_| data)
            })
            .map_err(|_| Status::Error)?;
        child
            .stdin
            .take()
            .ok_or(Status::Error)?
            .write_all(&bytes)
            .map_err(|_| Status::Error)?;
        loop {
            if let Some(exit) = child.try_wait().map_err(|_| Status::Error)? {
                if !exit.success() {
                    return Err(Status::Error);
                }
                break;
            }
            if started.elapsed() >= Duration::from_secs(43) {
                return Err(Status::Timeout);
            }
            thread::sleep(Duration::from_millis(50));
        }
        let data = reader
            .join()
            .map_err(|_| Status::Error)?
            .map_err(|_| Status::Error)?;
        if data.len() as u64 > MAX_RESPONSE {
            return Err(Status::Error);
        }
        serde_json::from_slice(&data).map_err(|_| Status::Error)
    })();
    if response.is_err() {
        // Only our local child. Never act on a service or process on the peer.
        let _ = child.kill();
        let _ = child.wait();
    }
    response
}

fn assemble(
    mode: Mode,
    host: &str,
    queries: &[Query],
    response: Result<Response, Status>,
) -> Report {
    let mut report = Report::new(mode, true);
    let mut batches = match response {
        Ok(r)
            if r.status == Status::Success
                && !r.batches.is_empty()
                && r.batches.len() <= queries.len() =>
        {
            r.batches
        }
        Ok(r) if r.status != Status::Success => vec![Batch::empty(r.status)],
        Err(status) => vec![Batch::empty(status)],
        _ => vec![Batch::empty(Status::Error)],
    };
    if let Some(first) = batches.first() {
        let matches = first.rows.len() == 1
            && first.rows[0].len() >= 2
            && format!("{}.{}", first.rows[0][0], first.rows[0][1]).eq_ignore_ascii_case(host);
        if !matches && (!first.rows.is_empty() || first.status == Status::Success) {
            batches = vec![Batch::empty(Status::IdentityMismatch)];
        }
    }
    let mut stop = false;
    let mut data = batches.into_iter();
    for q in queries {
        let mut batch = if stop { None } else { data.next() }
            .unwrap_or_else(|| Batch::empty(Status::NotAttempted));
        if batch.rows.len() > q.limit || batch.rows.iter().any(|r| r.len() != q.fields.len()) {
            batch = Batch::empty(Status::Error);
        }
        // SecurityCenter2 is complementary; namespace-local errors must not block CIMv2 reads.
        stop = if q.kind == super::Kind::Av {
            matches!(
                batch.status,
                Status::AuthFailed | Status::Unreachable | Status::Timeout
            )
        } else {
            (!matches!(
                batch.status,
                Status::Success | Status::Partial | Status::Unsupported
            )) || (q.kind == super::Kind::Computer && batch.status != Status::Success)
        };
        report.add(q.kind, batch);
    }
    report.finish()
}

pub(super) fn inspect(mode: Mode, ip: Ipv4Addr, host: &str) -> Report {
    let queries = plan(mode, true);
    if queries.is_empty() {
        return Report::new(mode, true);
    }
    let result = if crate::names::domain().is_some_and(|d| crate::names::approved_name(host, &d)) {
        request(&Request {
            host_name: host,
            address: ip,
            queries: &queries,
        })
    } else {
        Err(Status::IdentityMismatch)
    };
    assemble(mode, host, &queries, result)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn structured_client_uses_synthetic_session_only() {
        for mode in [Mode::Full, Mode::Security] {
            let queries = plan(mode, true);
            let call = |ip| {
                request(&Request {
                    host_name: "pc.lab.test",
                    address: Ipv4Addr::new(10, 0, 0, ip),
                    queries: &queries,
                })
            };
            let result = assemble(mode, "pc.lab.test", &queries, call(8));
            assert_eq!(result.inventory, Status::Success, "{result:?}");
            assert_eq!(result.name, "PC");
            assert_eq!(result.versions, ["demo"]);
            assert_eq!(result.service_states, ["Detenido"]);
            assert_eq!(result.sources.len(), queries.len());
            assert_eq!(call(9).unwrap().status, Status::IdentityMismatch);
        }
    }

    fn sample(computer: &str) -> Response {
        Response {
            status: Status::Success,
            batches: vec![
                Batch {
                    status: Status::Success,
                    rows: vec![vec![
                        computer.into(),
                        "lab.test".into(),
                        "Lab".into(),
                        "VM".into(),
                    ]],
                },
                Batch::empty(Status::AccessDenied),
                Batch {
                    status: Status::Success,
                    rows: vec![vec![
                        "Traps".into(),
                        "Stopped".into(),
                        "Manual".into(),
                        "lab".into(),
                    ]],
                },
            ],
        }
    }
    #[test]
    fn mismatched_identity_is_discarded_and_denial_stops_new_sources() {
        let mode = Mode::Security;
        let q = plan(mode, true);
        let mismatch = assemble(mode, "pc.lab.test", &q, Ok(sample("other")));
        assert!(mismatch.name.is_empty());
        assert_eq!(mismatch.inventory, Status::IdentityMismatch);
        let partial = assemble(mode, "pc.lab.test", &q, Ok(sample("PC")));
        assert_eq!(partial.inventory, Status::Partial);
        assert!(partial.service_states.is_empty());
        assert_eq!(partial.sources[2].status, Status::NotAttempted);
        for status in [
            Status::AuthFailed,
            Status::Timeout,
            Status::Unreachable,
            Status::Unsupported,
        ] {
            let failed = assemble(mode, "pc.lab.test", &q, Err(status));
            assert_eq!(failed.inventory, status);
            assert_eq!(failed.installation, "inconclusive");
        }
    }

    #[test]
    fn winrm_kerberos_and_security_center_errors_are_classified_independently() {
        let mode = Mode::Full;
        let queries = plan(mode, true);
        let run = |scenario: &str| {
            assemble(
                mode,
                "pc.lab.test",
                &queries,
                exec_request(
                    &Request {
                        host_name: "pc.lab.test",
                        address: Ipv4Addr::new(10, 0, 0, 8),
                        queries: &queries,
                    },
                    &mock_client(scenario),
                ),
            )
        };
        for scenario in ["av-denied", "av-unsupported"] {
            let result = run(scenario);
            assert_eq!(result.products, ["Traps Lab"], "{scenario}");
            assert_eq!(result.versions, ["demo"], "{scenario}");
            let av = result.sources.iter().find(|s| s.antivirus).unwrap().status;
            assert_eq!(
                av,
                if scenario == "av-denied" {
                    Status::AccessDenied
                } else {
                    Status::Unsupported
                }
            );
            assert_eq!(
                result
                    .sources
                    .iter()
                    .find(|s| s.name == "Procesador")
                    .unwrap()
                    .status,
                Status::Success,
                "{scenario}: SecurityCenter2 failure must not abort CIMv2 queries"
            );
            assert_eq!(result.inventory, Status::Partial);
            assert_eq!(result.installation, "inconclusive");
        }
        for (scenario, expected) in [
            ("service-auth-spn", Status::AuthFailed),
            ("service-auth-skew", Status::AuthFailed),
            ("service-auth-logon", Status::AuthFailed),
            ("service-wsman-unmapped", Status::AuthFailed),
            ("service-wsman-untrusted", Status::AuthFailed),
            ("service-wsman-timeout", Status::Timeout),
            ("service-wsman-unreachable", Status::Unreachable),
            ("service-denied", Status::AccessDenied),
        ] {
            let result = run(scenario);
            let svc = result
                .sources
                .iter()
                .find(|s| s.name == "Servicios de Windows")
                .unwrap()
                .status;
            assert_eq!(svc, expected, "{scenario}");
            assert_eq!(
                result
                    .sources
                    .iter()
                    .find(|s| s.name == "Programas Win32 · CIM")
                    .unwrap()
                    .status,
                Status::NotAttempted,
                "{scenario}: transport/auth/permission failure on CIMv2 must stop"
            );
            assert_eq!(result.installation, "inconclusive");
        }
    }
}
