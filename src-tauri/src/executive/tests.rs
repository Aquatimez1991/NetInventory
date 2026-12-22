use super::*;
use netinventory_engine::job::Observation;
use std::net::Ipv4Addr;

fn sample_read(index: usize) -> Option<InventoryEvidence> {
    let mut r = InventoryEvidence {
        at: 1797710480000 + index as u64 * 10000,
        mode: Mode::Security,
        remote: true,
        rule: "candidates-0.2.0".into(),
        contradiction: false,
        status: Status::Success,
        name: format!("LAB-{:02}", index + 1),
        os: "Windows 11 Pro".into(),
        antivirus: Status::Success,
        registered: vec![],
        candidates: vec![],
        versions: vec![],
        services: vec![],
    };
    match index {
        0 => {
            r.mode = Mode::Full;
            r.registered = vec!["Microsoft Defender Antivirus".into()];
        }
        1 => {
            r.registered = vec!["Antivirus de laboratorio".into()];
            r.candidates = vec!["Cortex XDR Agent".into()];
            r.versions = vec!["Demo".into()];
            r.services = vec!["Detenido".into()];
        }
        2 => {
            r.registered = vec!["Defender".into(), "Antivirus de prueba".into()];
        }
        3 => {}
        4 => {
            r.status = Status::Partial;
            r.os = "Windows Server".into();
            r.antivirus = Status::Unsupported;
        }
        5 => {
            r.status = Status::AccessDenied;
            r.antivirus = Status::NotAttempted;
            r.os.clear();
            r.name.clear();
        }
        _ => return None,
    }
    Some(r)
}
fn fixture() -> ReportData {
    let mut hosts = vec![];
    for i in 0..8 {
        hosts.push(ReportedHost {
            observation: Observation {
                ip: Ipv4Addr::new(10, 0, 0, (i + 1) as u8),
                at: 1797710400000 + i as u64 * 1000,
                hint: None,
                result: match i {
                    2 | 6 => Outcome::NoResponse,
                    7 => Outcome::Error {
                        reason: "synthetic",
                    },
                    _ => Outcome::Observed {
                        latency: i as u32 + 1,
                        mac: None,
                    },
                },
            },
            inventory: sample_read(i),
        });
    }
    ReportData {
        mode: Mode::Full,
        started_at: 1797710400000,
        elapsed_ms: 19400,
        phase: Phase::Finished,
        targets: 8,
        observed: 5,
        no_response: 2,
        errors: 1,
        hosts,
    }
}
fn xml(word: Vec<u8>) -> String {
    let mut zip = zip::ZipArchive::new(std::io::Cursor::new(word)).unwrap();
    std::io::read_to_string(zip.by_name("word/document.xml").unwrap()).unwrap()
}
#[test]
fn denominator_is_explicit_even_after_cancellation() {
    let mut d = fixture();
    d.phase = Phase::Running;
    assert!(Document::from_job(d.clone(), Edition::Executive).is_err());
    d.phase = Phase::Cancelled;
    d.hosts.clear();
    d.observed = 0;
    d.no_response = 0;
    d.errors = 0;
    let doc = Document::from_job(d, Edition::Technical).unwrap();
    assert_eq!(doc.charts[0].bars[3].count, 8);
    assert_eq!(doc.charts[1].bars[0].percent(), "N/D");
    assert_eq!(doc.kpis[1].1, "N/D");
    assert!(doc.details.is_empty());
    assert!(!xml(Format::Docx.bytes(&doc).unwrap()).contains(DETAIL_TITLE));
}
#[test]
fn distinct_evidence_states_and_failed_reads() {
    let mut r = sample_read(0).unwrap();
    assert_eq!(Av::from_read(None), Av::Unchecked);
    r.antivirus = Status::Partial;
    assert_eq!(Av::from_read(Some(&r)), Av::Registered);
    r.registered.clear();
    assert_eq!(Av::from_read(Some(&r)), Av::Unavailable);
    r.antivirus = Status::Success;
    assert_eq!(Av::from_read(Some(&r)), Av::Empty);
    for status in [
        Status::AccessDenied,
        Status::Unsupported,
        Status::AuthFailed,
        Status::Timeout,
        Status::NotAttempted,
        Status::Error,
    ] {
        r.antivirus = status;
        assert_eq!(Av::from_read(Some(&r)), Av::Unavailable);
    }
}
#[test]
fn quick_scan_does_not_report_missing_products() {
    let mut d = fixture();
    d.mode = Mode::Quick;
    for host in &mut d.hosts {
        host.inventory = None;
    }
    let doc = Document::from_job(d, Edition::Technical).unwrap();
    assert_eq!(doc.charts[1].bars.each_ref().map(|b| b.count), [0, 0, 0, 8]);
    assert!(doc.lead.contains("Falta consultar"));
}
#[test]
fn technical_output_escapes_content_and_paginates() {
    let mut d = fixture();
    let read = d.hosts[0].inventory.as_mut().unwrap();
    read.registered = vec!["ACME <AV> & difusión\n".into(), "W".repeat(120)];
    d.hosts = d.hosts.iter().cloned().cycle().take(1024).collect();
    for (i, h) in d.hosts.iter_mut().enumerate() {
        h.observation.ip = Ipv4Addr::from(0x0a000001 + i as u32);
    }
    d.targets = 1024;
    d.observed = 640;
    d.no_response = 256;
    d.errors = 128;
    let doc = Document::from_job(d, Edition::Technical).unwrap();
    let word = xml(Format::Docx.bytes(&doc).unwrap());
    assert!(word.contains("ACME &lt;AV&gt; &amp; difusión"));
    assert!(word.contains("10.0.4.0") && word.contains("<w:tblHeader/>"));
    let bytes = Format::Pdf.bytes(&doc).unwrap();
    let raw = String::from_utf8_lossy(&bytes);
    assert!(raw.contains("10.0.4.0") && raw.matches("/Type /Page\n").count() > 5);
}
#[test]
fn files_are_new_and_format_bound() {
    let tmp = std::env::temp_dir().join(format!("netinventory-{}-test.pdf", std::process::id()));
    assert!(save_new(&tmp, Format::Docx, b"bad").is_err());
    save_new(&tmp, Format::Pdf, b"first").unwrap();
    assert!(save_new(&tmp, Format::Pdf, b"second").is_err());
    assert_eq!(std::fs::read(&tmp).unwrap(), b"first");
    std::fs::remove_file(tmp).unwrap();
}

#[test]
fn render_both_formats_from_same_summary() {
    for edition in [Edition::Executive, Edition::Technical] {
        let mut doc = Document::from_job(fixture(), edition).unwrap();
        doc.label = "EJEMPLO CON DATOS SINTÉTICOS";
        let pdf = Format::Pdf.bytes(&doc).unwrap();
        let word = Format::Docx.bytes(&doc).unwrap();
        assert!(pdf.starts_with(b"%PDF-") && word.starts_with(b"PK"));
        let text = xml(word.clone());
        assert_eq!(doc.charts[0].bars.each_ref().map(|b| b.count), [5, 2, 1, 0]);
        assert_eq!(doc.charts[1].bars.each_ref().map(|b| b.count), [3, 1, 2, 2]);
        assert!(text.contains(&doc.lead) && text.contains("62,5 %") && text.contains("37,5 %"));
        let raw = String::from_utf8_lossy(&pdf);
        for token in [
            "10.0.0.1",
            "10.0.0.8",
            "LAB-02",
            "Microsoft Defender Antivirus",
            "Detenido",
            "Acceso denegado",
        ] {
            assert_eq!(
                text.contains(token),
                edition == Edition::Technical,
                "DOCX {token}"
            );
            assert_eq!(
                token.split_whitespace().all(|word| raw.contains(word)
                    || raw.contains(&word.bytes().map(|b| format!("{b:02X}")).collect::<String>())),
                edition == Edition::Technical,
                "PDF {token}"
            );
        }
        if std::env::var_os("NETINVENTORY_WRITE_SAMPLES").is_some() {
            let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../output/reports/0.4.2");
            std::fs::create_dir_all(&dir).unwrap();
            let kind = if edition == Edition::Executive {
                "Ejecutivo"
            } else {
                "Con-anexo-tecnico"
            };
            std::fs::write(dir.join(format!("{kind}.pdf")), pdf).unwrap();
            std::fs::write(dir.join(format!("{kind}.docx")), word).unwrap();
        }
    }
}
