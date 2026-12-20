//! Fixed, read-only workstation diagnostic. No target, query or password from IPC.
use serde::{Deserialize, Serialize};
use std::io::{self, ErrorKind};
use winreg::{RegKey, enums::*};
use wmi::{AuthLevel, WMIConnection, WMIError};

const UNINSTALL: &str = r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall";
pub const RULE: &str = "candidates-0.1.0";

#[derive(Debug, Clone, Copy, Eq, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Status {
    Success,
    Partial,
    AccessDenied,
    AuthFailed,
    Timeout,
    Unreachable,
    Unsupported,
    Error,
}

#[derive(Debug, Serialize)]
pub struct Source {
    pub name: &'static str,
    pub status: Status,
    pub detail: Vec<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    pub rule: &'static str,
    pub installation: &'static str,
    pub inventory: Status,
    pub sources: Vec<Source>,
}

fn classify_wmi(error: &WMIError) -> Status {
    if let WMIError::HResultError { hres } = error {
        return match *hres as u32 {
            0x80070005 | 0x80041003 => Status::AccessDenied,
            0x8007052e => Status::AuthFailed,
            0x800705b4 | 0x80043001 => Status::Timeout,
            0x800706ba => Status::Unreachable,
            0x8004100e | 0x80041010 => Status::Unsupported,
            _ => Status::Error,
        };
    }
    Status::Error
}

fn clean(text: &str) -> String {
    text.chars()
        .filter(|ch| {
            !ch.is_control() && !matches!(*ch,'\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}')
        })
        .take(120)
        .collect()
}

fn candidate(name: &str) -> bool {
    let value = name.trim().to_ascii_lowercase();
    value.contains("cortex xdr") || value == "traps" || value.starts_with("traps ")
}

fn value(key: &RegKey, field: &str) -> io::Result<String> {
    match key.get_value::<String, _>(field) {
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(String::new()),
        result => result,
    }
}

fn registry(name: &'static str, view: u32) -> Source {
    let mut s = Source {
        name,
        status: Status::Success,
        detail: vec![],
    };
    let base = RegKey::predef(HKEY_LOCAL_MACHINE);
    let root = match base.open_subkey_with_flags(UNINSTALL, KEY_READ | view) {
        Ok(key) => key,
        Err(e) => {
            s.status = if e.kind() == ErrorKind::PermissionDenied {
                Status::AccessDenied
            } else {
                Status::Error
            };
            return s;
        }
    };
    // Discard unrelated products immediately. A missing DisplayName is legal.
    for (index, entry) in root.enum_keys().enumerate() {
        if index >= 4096 || s.detail.len() >= 32 {
            s.status = Status::Partial;
            break;
        }
        let inspect = || -> io::Result<Option<String>> {
            let key = root.open_subkey_with_flags(entry?, KEY_READ | view)?;
            let product = value(&key, "DisplayName")?;
            if !candidate(&product) {
                return Ok(None);
            }
            let publisher = value(&key, "Publisher")?;
            let version = value(&key, "DisplayVersion")?;
            Ok(Some(
                [product, publisher, version]
                    .iter()
                    .filter(|v| !v.is_empty())
                    .map(|v| clean(v))
                    .collect::<Vec<_>>()
                    .join(" · "),
            ))
        };
        match inspect() {
            Ok(Some(description)) => s.detail.push(description),
            Ok(None) => {}
            Err(_) => s.status = Status::Partial,
        }
    }
    s
}

#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct Os {
    caption: String,
    version: String,
    build_number: String,
    #[serde(rename = "OSArchitecture")]
    architecture: String,
}
#[derive(Deserialize)]
#[serde(rename_all = "PascalCase")]
struct Service {
    display_name: String,
    state: String,
}
#[derive(Deserialize)]
struct Antivirus {
    #[serde(rename = "displayName")]
    display_name: String,
}

fn connect(namespace: &str) -> Result<WMIConnection, WMIError> {
    let wmi = WMIConnection::with_namespace_path(namespace)?;
    wmi.set_proxy_blanket(AuthLevel::PktPrivacy)?;
    Ok(wmi)
}

fn reading(name: &'static str, data: Result<Vec<String>, Status>) -> Source {
    match data {
        Ok(detail) => Source {
            name,
            status: Status::Success,
            detail,
        },
        Err(status) => Source {
            name,
            status,
            detail: vec![],
        },
    }
}

fn summarize(sources: Vec<Source>) -> Report {
    let first = sources.first().map(|s| s.status).unwrap_or(Status::Error);
    let inventory = if !sources.is_empty() && sources.iter().all(|s| s.status == first) {
        first
    } else {
        Status::Partial
    };
    // There are zero validated signatures in this release. Even matching names
    // cannot attest an installation, service association or absence.
    Report {
        rule: RULE,
        installation: "inconclusive",
        inventory,
        sources,
    }
}

/// Run once on an isolated blocking worker. All COM objects stay on this thread.
pub fn inspect_local() -> Report {
    let wmi = connect(r"ROOT\CIMV2").map_err(|e| classify_wmi(&e));
    let os = wmi.as_ref().map_err(|e| *e).and_then(|c| {
        let rows: Vec<Os> = c
            .raw_query(
                "SELECT Caption, Version, BuildNumber, OSArchitecture FROM Win32_OperatingSystem",
            )
            .map_err(|e| classify_wmi(&e))?;
        let [row] = rows.as_slice() else {
            return Err(Status::Error);
        };
        Ok(vec![format!(
            "{} · {} · {} · {}",
            clean(&row.caption),
            clean(&row.version),
            clean(&row.build_number),
            clean(&row.architecture)
        )])
    });
    const SERVICES: &str = "SELECT DisplayName, State FROM Win32_Service \
        WHERE DisplayName LIKE '%Cortex XDR%' OR DisplayName LIKE 'Traps%'";
    let services = wmi.as_ref().map_err(|e| *e).and_then(|c| {
        let rows: Vec<Service> = c.raw_query(SERVICES).map_err(|e| classify_wmi(&e))?;
        Ok(rows
            .into_iter()
            .filter(|s| candidate(&s.display_name))
            .map(|s| format!("{} · {}", clean(&s.display_name), clean(&s.state)))
            .collect())
    });
    let av = connect(r"ROOT\SecurityCenter2")
        .and_then(|c| c.raw_query::<Antivirus>("SELECT displayName FROM AntiVirusProduct"))
        .map(|rows| rows.into_iter().map(|a| clean(&a.display_name)).collect())
        .map_err(|e| classify_wmi(&e));
    summarize(vec![
        reading("Windows · WMI", os),
        registry("HKLM · 64 bits", KEY_WOW64_64KEY),
        registry("HKLM · 32 bits", KEY_WOW64_32KEY),
        reading("Servicios candidatos", services),
        reading("Antivirus · Security Center", av),
    ])
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn never_equate_publisher_to_product() {
        assert!(!candidate("Palo Alto Networks GlobalProtect"));
        assert!(!candidate("Mouse Traps"));
        assert!(candidate("Cortex XDR Agent"));
        assert!(candidate("Traps"));
        assert_eq!(clean("abc\n\u{202e}def"), "abcdef");
    }
    #[test]
    fn incomplete_or_experimental_sources_never_imply_absence() {
        for status in [
            Status::Success,
            Status::AccessDenied,
            Status::Timeout,
            Status::Partial,
            Status::Unsupported,
            Status::AuthFailed,
        ] {
            let result = summarize(vec![
                reading("OS", Ok(vec!["Windows (sintético)".into()])),
                Source {
                    name: "HKLM",
                    status,
                    detail: vec![],
                },
            ]);
            assert_eq!(result.installation, "inconclusive");
            assert_eq!(
                result.inventory,
                if status == Status::Success {
                    Status::Success
                } else {
                    Status::Partial
                }
            );
        }
        let result = summarize(vec![
            reading("Registro", Ok(vec!["Traps".into()])),
            reading("AV", Ok(vec!["Otro AV".into()])),
        ]);
        assert_eq!(result.installation, "inconclusive");
    }
    #[test]
    fn normalize_failures() {
        for (hr, expected) in [
            (0x80070005u32, Status::AccessDenied),
            (0x8007052e, Status::AuthFailed),
            (0x8004100e, Status::Unsupported),
            (0x800706ba, Status::Unreachable),
        ] {
            assert_eq!(
                classify_wmi(&WMIError::HResultError { hres: hr as i32 }),
                expected
            );
        }
    }
}
