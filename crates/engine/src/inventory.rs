//! Fixed read-only sources. Names, queries and fields are defined here, never by IPC.
mod managed;
use crate::job::now_ms;
use serde::{Deserialize, Serialize};
use std::io::{self, ErrorKind};
use winreg::{RegKey, enums::*};
use wmi::{AuthLevel, Variant, WMIConnection, WMIError};

const UNINSTALL: &str = r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall";
pub const RULE: &str = "candidates-0.2.0";

#[derive(Debug, Clone, Copy, Eq, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Mode {
    Quick,
    Security,
    Full,
}

#[derive(Debug, Clone, Copy, Eq, PartialEq, Serialize, Deserialize)]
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
    IdentityMismatch,
    NotAttempted,
}

#[derive(Debug, Serialize)]
pub struct Source {
    pub(crate) antivirus: bool,
    pub name: &'static str,
    pub group: &'static str,
    pub status: Status,
    pub at: u64,
    pub detail: Vec<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    pub mode: Mode,
    pub remote: bool,
    pub rule: &'static str,
    pub installation: &'static str,
    pub inventory: Status,
    pub name: String,
    pub os: String,
    pub manufacturer: String,
    pub model: String,
    pub versions: Vec<String>,
    pub service_states: Vec<String>,
    pub products: Vec<String>,
    pub contradiction: bool,
    pub sources: Vec<Source>,
}

#[derive(Debug, Clone, Copy, PartialEq)]
enum Kind {
    Computer,
    Os,
    Product,
    Registry64,
    Registry32,
    Service,
    Av,
    Bios,
    Cpu,
    Disk,
    Patches,
}

#[derive(Serialize)]
struct Query {
    #[serde(skip)]
    kind: Kind,
    namespace: &'static str,
    class: &'static str,
    fields: &'static [&'static str],
    filter: &'static str,
    limit: usize,
}

fn plan(mode: Mode, remote: bool) -> Vec<Query> {
    use Kind::*;
    if mode == Mode::Quick {
        return vec![];
    }
    let full = mode == Mode::Full;
    let q = |kind, class, fields: &'static [&'static str], filter, limit| Query {
        kind,
        namespace: if kind == Av {
            r"root\SecurityCenter2"
        } else {
            r"root\cimv2"
        },
        class,
        fields,
        filter,
        limit,
    };
    let mut queries = vec![
        q(
            Computer,
            "Win32_ComputerSystem",
            if full {
                &[
                    "Name",
                    "Domain",
                    "Manufacturer",
                    "Model",
                    "TotalPhysicalMemory",
                ]
            } else {
                &["Name", "Domain", "Manufacturer", "Model"]
            },
            "",
            1,
        ),
        q(
            Os,
            "Win32_OperatingSystem",
            &[
                "Caption",
                "Version",
                "BuildNumber",
                "OSArchitecture",
                "ProductType",
            ],
            "",
            1,
        ),
        q(
            Service,
            "Win32_Service",
            &["DisplayName", "State", "StartMode", "Name"],
            if full {
                ""
            } else {
                "DisplayName LIKE '%Cortex XDR%' OR DisplayName LIKE 'Traps%'"
            },
            if full { 1024 } else { 32 },
        ),
    ];
    // Run root\cimv2 software inventory before the complementary SecurityCenter2 namespace.
    if remote {
        queries.push(q(
            Product,
            "Win32_InstalledWin32Program",
            &["Name", "Vendor", "Version"],
            if full {
                ""
            } else {
                "Name LIKE '%Cortex XDR%' OR Name LIKE 'Traps%'"
            },
            if full { 1024 } else { 32 },
        ));
    }
    queries.push(q(Av, "AntiVirusProduct", &["displayName"], "", 32));
    if full {
        queries.extend([
            q(Bios, "Win32_BIOS", &["SerialNumber"], "", 1),
            q(
                Cpu,
                "Win32_Processor",
                &["Name", "NumberOfCores", "NumberOfLogicalProcessors"],
                "",
                16,
            ),
            q(
                Disk,
                "Win32_LogicalDisk",
                &["DeviceID", "Size", "FreeSpace"],
                "DriveType = 3",
                64,
            ),
            q(
                Patches,
                "Win32_QuickFixEngineering",
                &["HotFixID", "InstalledOn"],
                "",
                1024,
            ),
        ]);
    }
    queries
}

#[derive(Debug, Deserialize)]
struct Batch {
    status: Status,
    rows: Vec<Vec<String>>,
}
impl Batch {
    fn empty(status: Status) -> Self {
        Self {
            status,
            rows: vec![],
        }
    }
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

fn registry(view: u32, full: bool) -> Batch {
    let base = RegKey::predef(HKEY_LOCAL_MACHINE);
    let root = match base.open_subkey_with_flags(UNINSTALL, KEY_READ | view) {
        Ok(key) => key,
        Err(e) => {
            return Batch::empty(if e.kind() == ErrorKind::PermissionDenied {
                Status::AccessDenied
            } else {
                Status::Error
            });
        }
    };
    let mut batch = Batch::empty(Status::Success);
    for (index, entry) in root.enum_keys().enumerate() {
        if index >= 4096 || batch.rows.len() >= if full { 1024 } else { 32 } {
            batch.status = Status::Partial;
            break;
        }
        let inspect = || -> io::Result<Option<Vec<String>>> {
            let key = root.open_subkey_with_flags(entry?, KEY_READ | view)?;
            let product = value(&key, "DisplayName")?;
            if product.trim().is_empty() || (!full && !candidate(&product)) {
                return Ok(None);
            }
            Ok(Some(vec![
                clean(&product),
                clean(&value(&key, "Publisher")?),
                clean(&value(&key, "DisplayVersion")?),
            ]))
        };
        match inspect() {
            Ok(Some(row)) => batch.rows.push(row),
            Ok(None) => {}
            Err(_) => batch.status = Status::Partial,
        }
    }
    batch
}

fn connect(namespace: &str) -> Result<WMIConnection, WMIError> {
    let wmi = WMIConnection::with_namespace_path(namespace)?;
    wmi.set_proxy_blanket(AuthLevel::PktPrivacy)?;
    Ok(wmi)
}

fn local_batch(connection: Result<&WMIConnection, Status>, q: &Query) -> Batch {
    let connection = match connection {
        Ok(c) => c,
        Err(e) => return Batch::empty(e),
    };
    let mut query = format!("SELECT {} FROM {}", q.fields.join(", "), q.class);
    if !q.filter.is_empty() {
        query.push_str(" WHERE ");
        query.push_str(q.filter);
    }
    let items = match connection.exec_query(query) {
        Ok(i) => i,
        Err(e) => return Batch::empty(classify_wmi(&e)),
    };
    let mut batch = Batch::empty(Status::Success);
    for (index, item) in items.enumerate() {
        if index >= q.limit {
            batch.status = Status::Partial;
            break;
        }
        let row = match item {
            Ok(r) => r,
            Err(e) => {
                batch.status = if index == 0 {
                    classify_wmi(&e)
                } else {
                    Status::Partial
                };
                break;
            }
        };
        batch.rows.push(
            q.fields
                .iter()
                .map(|field| match row.get_property(field) {
                    Ok(Variant::String(s)) => clean(&s),
                    Ok(Variant::UI4(n)) => n.to_string(),
                    Ok(Variant::UI8(n)) => n.to_string(),
                    Ok(Variant::I4(n)) => n.to_string(),
                    Ok(Variant::I8(n)) => n.to_string(),
                    Ok(Variant::Null | Variant::Empty) => String::new(),
                    _ => {
                        batch.status = Status::Partial;
                        String::new()
                    }
                })
                .collect(),
        );
    }
    batch
}

fn gib(s: &str) -> String {
    s.parse::<u64>()
        .map(|n| format!("{:.1} GiB", n as f64 / 1073741824.0))
        .unwrap_or_else(|_| "N/D".into())
}

fn display(s: &str) -> &str {
    match s {
        "Running" => "En ejecución",
        "Stopped" => "Detenido",
        "Paused" => "En pausa",
        "Auto" => "Automático",
        "Manual" => "Manual",
        "Disabled" => "Deshabilitado",
        "" => "N/D",
        s => s,
    }
}
fn push_unique(out: &mut Vec<String>, s: &str) {
    if !s.is_empty() && !out.iter().any(|v| v == s) {
        out.push(s.to_owned());
    }
}

impl Report {
    fn new(mode: Mode, remote: bool) -> Self {
        Self {
            mode,
            remote,
            rule: RULE,
            installation: "inconclusive",
            inventory: Status::NotAttempted,
            name: String::new(),
            os: String::new(),
            manufacturer: String::new(),
            model: String::new(),
            versions: vec![],
            service_states: vec![],
            products: vec![],
            contradiction: false,
            sources: vec![],
        }
    }
    fn add(&mut self, kind: Kind, batch: Batch) {
        use Kind::*;
        let full = self.mode == Mode::Full;
        let (name, group) = match kind {
            Computer => ("Equipo · Windows", "general"),
            Os => ("Sistema operativo", "general"),
            Product => (
                "Programas Win32 · CIM",
                if full { "software" } else { "security" },
            ),
            Registry64 => ("HKLM · 64 bits", if full { "software" } else { "security" }),
            Registry32 => ("HKLM · 32 bits", if full { "software" } else { "security" }),
            Service => {
                if full {
                    ("Servicios de Windows", "services")
                } else {
                    ("Servicios candidatos", "security")
                }
            }
            Av => ("Antivirus · Security Center", "security"),
            Cpu => ("Procesador", "hardware"),
            Disk => ("Discos locales", "hardware"),
            Bios => ("Número de serie · BIOS", "hardware"),
            Patches => ("Actualizaciones registradas · QFE", "patches"),
        };
        let mut s = Source {
            antivirus: kind == Kind::Av,
            name,
            group,
            status: batch.status,
            at: now_ms(),
            detail: vec![],
        };
        for row in batch.rows {
            let v: Vec<String> = row.iter().map(|v| clean(v.trim())).collect();
            let field = |i| v.get(i).map(String::as_str).unwrap_or("");
            let (a, b, c, d, e) = (field(0), field(1), field(2), field(3), field(4));
            if a.is_empty() {
                s.status = Status::Partial;
                continue;
            }
            let line = match kind {
                Computer => {
                    self.name = a.into();
                    self.manufacturer = c.into();
                    self.model = d.into();
                    if full {
                        s.detail.push(format!("Memoria física · {}", gib(e)));
                    }
                    format!(
                        "{} · Dominio o grupo {} · {} {}",
                        a,
                        display(b),
                        display(c),
                        display(d)
                    )
                }
                Os => {
                    self.os = a.strip_prefix("Microsoft ").unwrap_or(a).into();
                    let role = match e {
                        "1" => "Estación",
                        "2" => "Controlador de dominio",
                        "3" => "Servidor",
                        _ => "Tipo desconocido",
                    };
                    format!(
                        "{a} · Versión {} · Compilación {} · {} · {role}",
                        display(b),
                        display(c),
                        display(d)
                    )
                }
                Product | Registry32 | Registry64 => {
                    if candidate(a) {
                        push_unique(&mut self.products, a);
                        push_unique(&mut self.versions, c);
                    } else if !full {
                        continue;
                    }
                    format!("{a} · {} · {}", display(b), display(c))
                }
                Service => {
                    if candidate(a) {
                        push_unique(&mut self.service_states, display(b));
                    } else if !full {
                        continue;
                    }
                    format!(
                        "{a} ({}) · {} · Inicio {}",
                        display(d),
                        display(b),
                        display(c)
                    )
                }
                Av => a.to_owned(),
                Cpu => format!(
                    "{a} · {} núcleos · {} procesadores lógicos",
                    display(b),
                    display(c)
                ),
                Disk => format!("{a} · {} en total · {} libres", gib(b), gib(c)),
                Bios => {
                    if matches!(
                        a.to_ascii_lowercase().as_str(),
                        "to be filled by o.e.m."
                            | "default string"
                            | "none"
                            | "unknown"
                            | "system serial number"
                    ) || a.chars().all(|c| c == '0')
                    {
                        s.status = Status::Partial;
                        continue;
                    }
                    a.into()
                }
                Patches => format!("{a} · Fecha registrada {}", display(b)),
            };
            s.detail.push(line);
        }
        if matches!(kind, Computer | Os | Bios | Cpu)
            && s.detail.is_empty()
            && s.status == Status::Success
        {
            s.status = Status::Partial;
        }
        s.detail.sort();
        self.sources.push(s);
    }

    fn finish(mut self) -> Self {
        let status = self.sources.first().map_or(Status::Error, |s| s.status);
        self.inventory = if self.sources.iter().all(|s| s.status == status) {
            status
        } else if self
            .sources
            .iter()
            .any(|s| matches!(s.status, Status::Success | Status::Partial))
        {
            Status::Partial
        } else {
            self.sources
                .iter()
                .find(|s| s.status != Status::NotAttempted)
                .map_or(Status::Error, |s| s.status)
        };
        let has_product = !self.products.is_empty();
        let has_service = !self.service_states.is_empty();
        let status_of = |name: &str| {
            self.sources
                .iter()
                .find(|s| s.name == name)
                .map(|s| s.status)
        };
        let service_complete = matches!(
            status_of("Servicios candidatos").or_else(|| status_of("Servicios de Windows")),
            Some(Status::Success)
        );
        let product_complete = if self.remote {
            status_of("Programas Win32 · CIM") == Some(Status::Success)
        } else {
            status_of("HKLM · 64 bits") == Some(Status::Success)
                && status_of("HKLM · 32 bits") == Some(Status::Success)
        };
        self.contradiction = self.service_states.len() > 1
            || (has_product && !has_service && service_complete)
            || (has_service && !has_product && product_complete);
        // Candidate matches and incomplete sources cannot establish a verdict.
        self
    }
}

pub fn inspect_local(mode: Mode) -> Report {
    let mut report = Report::new(mode, false);
    if mode == Mode::Quick {
        return report;
    }
    let wmi = connect(r"ROOT\CIMV2").map_err(|e| classify_wmi(&e));
    for q in plan(mode, false) {
        let batch = if q.kind == Kind::Av {
            let av = connect(q.namespace).map_err(|e| classify_wmi(&e));
            local_batch(av.as_ref().map_err(|e| *e), &q)
        } else {
            local_batch(wmi.as_ref().map_err(|e| *e), &q)
        };
        report.add(q.kind, batch);
    }
    report.add(
        Kind::Registry64,
        registry(KEY_WOW64_64KEY, mode == Mode::Full),
    );
    report.add(
        Kind::Registry32,
        registry(KEY_WOW64_32KEY, mode == Mode::Full),
    );
    report.finish()
}

pub(crate) fn inspect_managed(mode: Mode, ip: std::net::Ipv4Addr, host: &str) -> Report {
    managed::inspect(mode, ip, host)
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

    fn rows(items: &[&[&str]]) -> Batch {
        Batch {
            status: Status::Success,
            rows: items
                .iter()
                .map(|r| r.iter().map(|s| s.to_string()).collect())
                .collect(),
        }
    }

    #[test]
    fn allowlists_are_specific_to_each_mode() {
        for remote in [false, true] {
            assert!(plan(Mode::Quick, remote).is_empty());
            for q in plan(Mode::Security, remote) {
                assert!(!matches!(
                    q.kind,
                    Kind::Cpu | Kind::Bios | Kind::Disk | Kind::Patches
                ));
                if matches!(q.kind, Kind::Product | Kind::Service) {
                    assert!(!q.filter.is_empty());
                }
            }
            let full = plan(Mode::Full, remote);
            for kind in [
                Kind::Bios,
                Kind::Cpu,
                Kind::Disk,
                Kind::Patches,
                Kind::Service,
                Kind::Av,
            ] {
                assert!(full.iter().any(|q| q.kind == kind));
            }
            assert!(
                full.iter()
                    .all(|q| q.class != "Win32_Product" && !q.fields.contains(&"PathName"))
            );
        }
    }

    #[test]
    fn partial_or_experimental_sources_never_imply_absence() {
        for status in [
            Status::Success,
            Status::AccessDenied,
            Status::Timeout,
            Status::Unsupported,
            Status::AuthFailed,
        ] {
            let mut report = Report::new(Mode::Security, false);
            report.add(
                Kind::Os,
                rows(&[&["Microsoft Windows LAB", "10", "123", "64", "1"]]),
            );
            report.add(Kind::Registry32, Batch::empty(status));
            let report = report.finish();
            assert_eq!(report.os, "Windows LAB");
            assert_eq!(report.installation, "inconclusive");
            assert_eq!(
                report.inventory,
                if status == Status::Success {
                    Status::Success
                } else {
                    Status::Partial
                }
            );
        }
    }

    #[test]
    fn security_discards_unrelated_software_and_separates_av_and_service() {
        let mut report = Report::new(Mode::Security, false);
        report.add(
            Kind::Registry64,
            rows(&[&["Other", "Lab", "1"], &["Cortex XDR Agent", "Lab", "demo"]]),
        );
        report.add(
            Kind::Service,
            rows(&[&["Traps demo", "Stopped", "Manual", "lab"]]),
        );
        report.add(Kind::Av, rows(&[&["AV de laboratorio"]]));
        let report = report.finish();
        assert_eq!(report.products, ["Cortex XDR Agent"]);
        assert_eq!(report.versions, ["demo"]);
        assert_eq!(report.service_states, ["Detenido"]);
        assert_eq!(report.sources[0].detail.len(), 1);
        assert_eq!(report.sources[2].detail, ["AV de laboratorio"]);
        assert_eq!(report.installation, "inconclusive");
    }

    #[test]
    fn full_reading_keeps_other_software_and_does_not_invent_serials() {
        let mut report = Report::new(Mode::Full, true);
        report.add(
            Kind::Computer,
            rows(&[&["PC", "LAB", "Lab", "VM", "8589934592"]]),
        );
        report.add(Kind::Product, rows(&[&["Editor", "Lab", "1"]]));
        report.add(Kind::Bios, rows(&[&["Default string"]]));
        report.add(Kind::Disk, rows(&[&["C:", "21474836480", "1073741824"]]));
        assert!(
            report.sources[0]
                .detail
                .iter()
                .any(|s| s.contains("8.0 GiB"))
        );
        assert_eq!(report.sources[1].detail.len(), 1);
        assert!(report.sources[2].detail.is_empty());
        assert!(report.sources[3].detail[0].contains("1.0 GiB libres"));
        assert_eq!(report.finish().inventory, Status::Partial);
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

    #[test]
    fn remote_plan_queries_cim_product_before_security_center() {
        let sec = plan(Mode::Security, true);
        let product = sec.iter().position(|q| q.kind == Kind::Product).unwrap();
        let av = sec.iter().position(|q| q.kind == Kind::Av).unwrap();
        assert!(product < av);
        assert_eq!(sec[av].namespace, r"root\SecurityCenter2");
    }

    #[test]
    fn laboratory_evidence_matrix_stays_inconclusive_without_false_negatives() {
        // 1. Installed with known version and running service
        let mut running = Report::new(Mode::Security, false);
        running.add(
            Kind::Os,
            rows(&[&["Microsoft Windows 11", "10", "26100", "64", "1"]]),
        );
        running.add(
            Kind::Registry64,
            rows(&[&["Cortex XDR Agent", "Palo Alto Networks", "8.4.0.100"]]),
        );
        running.add(Kind::Registry32, rows(&[]));
        running.add(
            Kind::Service,
            rows(&[&["Cortex XDR Agent", "Running", "Auto", "cyserver"]]),
        );
        running.add(Kind::Av, rows(&[&["Cortex XDR"]]));
        let running = running.finish();
        assert_eq!(running.inventory, Status::Success);
        assert_eq!(running.products, ["Cortex XDR Agent"]);
        assert_eq!(running.versions, ["8.4.0.100"]);
        assert_eq!(running.service_states, ["En ejecución"]);
        assert!(!running.contradiction);
        assert_eq!(running.installation, "inconclusive");

        // 2. Installed with stopped service (not contradictory, remains inconclusive)
        let mut stopped = Report::new(Mode::Security, false);
        stopped.add(
            Kind::Registry64,
            rows(&[&["Cortex XDR Agent", "Palo Alto Networks", "8.4.0.100"]]),
        );
        stopped.add(Kind::Registry32, rows(&[]));
        stopped.add(
            Kind::Service,
            rows(&[&["Cortex XDR Agent", "Stopped", "Auto", "cyserver"]]),
        );
        stopped.add(Kind::Av, rows(&[]));
        let stopped = stopped.finish();
        assert_eq!(stopped.service_states, ["Detenido"]);
        assert!(!stopped.contradiction);
        assert_eq!(stopped.installation, "inconclusive");

        // 3. Not registered in Windows Security Center (empty or unsupported on Server)
        for av_batch in [rows(&[]), Batch::empty(Status::Unsupported)] {
            let mut no_wsc = Report::new(Mode::Security, true);
            no_wsc.add(
                Kind::Product,
                rows(&[&["Cortex XDR Agent", "Palo Alto Networks", "8.4.0.100"]]),
            );
            no_wsc.add(
                Kind::Service,
                rows(&[&["Cortex XDR Agent", "Running", "Auto", "cyserver"]]),
            );
            no_wsc.add(Kind::Av, av_batch);
            let no_wsc = no_wsc.finish();
            assert_eq!(no_wsc.products, ["Cortex XDR Agent"]);
            assert!(!no_wsc.contradiction);
            assert_eq!(no_wsc.installation, "inconclusive");
        }

        // 4. Contradictory evidence: product present, complete service query empty
        let mut contra_prod = Report::new(Mode::Security, false);
        contra_prod.add(
            Kind::Registry64,
            rows(&[&["Cortex XDR Agent", "Palo Alto Networks", "8.4.0.100"]]),
        );
        contra_prod.add(Kind::Registry32, rows(&[]));
        contra_prod.add(Kind::Service, rows(&[]));
        let contra_prod = contra_prod.finish();
        assert!(contra_prod.contradiction);
        assert_eq!(contra_prod.installation, "inconclusive");

        // 5. Contradictory evidence: service present, both HKLM views complete and empty
        let mut contra_svc = Report::new(Mode::Security, false);
        contra_svc.add(Kind::Registry64, rows(&[]));
        contra_svc.add(Kind::Registry32, rows(&[]));
        contra_svc.add(
            Kind::Service,
            rows(&[&["Traps Agent", "Running", "Auto", "lab"]]),
        );
        let contra_svc = contra_svc.finish();
        assert!(contra_svc.contradiction);
        assert_eq!(contra_svc.installation, "inconclusive");

        // 6. Contradictory mixed service states
        let mut mixed = Report::new(Mode::Security, false);
        mixed.add(
            Kind::Registry64,
            rows(&[&["Cortex XDR Agent", "Lab", "8.4"]]),
        );
        mixed.add(Kind::Registry32, rows(&[]));
        mixed.add(
            Kind::Service,
            rows(&[
                &["Cortex XDR", "Running", "Auto", "a"],
                &["Traps", "Stopped", "Manual", "b"],
            ]),
        );
        assert!(mixed.finish().contradiction);

        // 7. Reference host with no Cortex evidence (still inconclusive without validated rules)
        let mut absent = Report::new(Mode::Security, false);
        absent.add(
            Kind::Os,
            rows(&[&["Microsoft Windows 11", "10", "26100", "64", "1"]]),
        );
        absent.add(Kind::Registry64, rows(&[]));
        absent.add(Kind::Registry32, rows(&[]));
        absent.add(Kind::Service, rows(&[]));
        absent.add(Kind::Av, rows(&[&["Microsoft Defender Antivirus"]]));
        let absent = absent.finish();
        assert_eq!(absent.inventory, Status::Success);
        assert!(absent.products.is_empty());
        assert!(!absent.contradiction);
        assert_eq!(absent.installation, "inconclusive");

        // 8. Incomplete query (service denied) must NOT flag contradiction or absence
        let mut denied = Report::new(Mode::Security, false);
        denied.add(
            Kind::Registry64,
            rows(&[&["Cortex XDR Agent", "Lab", "8.4"]]),
        );
        denied.add(Kind::Registry32, rows(&[]));
        denied.add(Kind::Service, Batch::empty(Status::AccessDenied));
        let denied = denied.finish();
        assert_eq!(denied.inventory, Status::Partial);
        assert!(!denied.contradiction);
        assert_eq!(denied.installation, "inconclusive");
    }
}
