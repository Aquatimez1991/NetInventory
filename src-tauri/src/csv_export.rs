//! Formula-safe tabular CSV export built exclusively from the engine's sealed job state.
use crate::write_new;
use netinventory_engine::{
    discovery::Outcome,
    inventory::{Mode, Status},
    job::{Engine, Phase, ReportData, ReportedHost},
};
use time::OffsetDateTime;

const HEADER: [&str; 16] = [
    "IP",
    "Equipo",
    "SO",
    "Red ICMP",
    "Estado consulta",
    "Modo",
    "Fuente",
    "Antivirus",
    "Productos registrados",
    "Cortex XDR",
    "Producto de seguridad",
    "Versión",
    "Estado del servicio",
    "Fecha",
    "Regla",
    "Evidencia",
];

fn status_label(status: Status) -> &'static str {
    match status {
        Status::Success => "Lectura completa",
        Status::Partial => "Lectura parcial",
        Status::AccessDenied => "Acceso denegado",
        Status::AuthFailed => "Fallo de autenticación",
        Status::Timeout => "Tiempo agotado",
        Status::Unreachable => "Inaccesible",
        Status::Unsupported => "No compatible",
        Status::IdentityMismatch => "Identidad sin validar",
        Status::Error => "Error de lectura",
        Status::NotAttempted => "Sin consultar",
    }
}

fn mode_label(mode: Mode) -> &'static str {
    match mode {
        Mode::Quick => "Rápido",
        Mode::Security => "Seguridad",
        Mode::Full => "Completo",
    }
}

fn format_utc_iso(ms: u64) -> Result<String, &'static str> {
    let time = OffsetDateTime::from_unix_timestamp((ms / 1000) as i64)
        .map_err(|_| "El trabajo aún no tiene marcas de tiempo válidas.")?;
    Ok(format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}Z",
        time.year(),
        u8::from(time.month()),
        time.day(),
        time.hour(),
        time.minute(),
        time.second()
    ))
}

/// Keeps every row on one physical line, strips bidi/control characters and
/// neutralizes spreadsheet formula prefixes (`=`, `+`, `-`, `@`, tab, CR).
pub(crate) fn csv_cell(raw: &str) -> String {
    let starts_dangerous_raw = raw.starts_with(['\t', '\r', '\n']);
    let cleaned: String = raw
        .chars()
        .filter_map(|ch| match ch {
            '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}' | '\u{fffe}' | '\u{ffff}' => None,
            '\r' | '\n' | '\t' => Some(' '),
            c if c.is_control() => None,
            c => Some(c),
        })
        .collect();
    let trimmed = cleaned.trim();
    let dangerous = starts_dangerous_raw || trimmed.starts_with(['=', '+', '-', '@']);
    let safe = if dangerous {
        format!("'{trimmed}")
    } else {
        trimmed.to_owned()
    };
    if safe.contains([',', ';', '"']) || safe.len() != trimmed.len() && !dangerous {
        format!("\"{}\"", safe.replace('"', "\"\""))
    } else {
        safe
    }
}

fn row_fields(host: &ReportedHost) -> Result<[String; 16], &'static str> {
    let obs = &host.observation;
    let icmp = match obs.result {
        Outcome::Observed { latency, .. } => format!("Respondió ({latency} ms)"),
        Outcome::NoResponse => "Sin respuesta".into(),
        Outcome::Error { .. } => "Error de red".into(),
    };
    let Some(read) = host.inventory.as_ref() else {
        let device = obs
            .hint
            .as_deref()
            .map(|h| format!("{h} (caché)"))
            .unwrap_or_default();
        return Ok([
            obs.ip.to_string(),
            device,
            String::new(),
            icmp,
            "Sin consultar".into(),
            String::new(),
            "Escaneo".into(),
            "Sin consultar".into(),
            String::new(),
            "Sin verificar".into(),
            String::new(),
            String::new(),
            String::new(),
            format_utc_iso(obs.at)?,
            String::new(),
            "Solo descubrimiento de red. Sin inventario de Windows.".into(),
        ]);
    };
    let av_has_products =
        matches!(read.antivirus, Status::Success | Status::Partial) && !read.registered.is_empty();
    let av_state = if av_has_products {
        if read.antivirus == Status::Partial {
            "Con producto (parcial)"
        } else {
            "Con producto"
        }
    } else if read.antivirus == Status::Success {
        "Sin registros en la fuente"
    } else {
        "Sin datos suficientes"
    };
    let products = if av_has_products {
        read.registered.join(" | ")
    } else {
        String::new()
    };
    let cortex_state = if read.contradiction {
        "Evidencias contradictorias"
    } else if !read.candidates.is_empty() || !read.services.is_empty() {
        "Con indicios"
    } else {
        "No concluyente"
    };
    let source = if read.remote {
        "NetInventory · Windows remoto"
    } else {
        "NetInventory · Windows local"
    };
    let evidence = format!(
        "Inventario {} · Security Center {}{} · Sin dictamen concluyente",
        status_label(read.status),
        status_label(read.antivirus),
        if read.contradiction {
            " · Evidencias contradictorias"
        } else {
            ""
        }
    );
    Ok([
        obs.ip.to_string(),
        read.name.clone(),
        read.os.clone(),
        icmp,
        status_label(read.status).into(),
        mode_label(read.mode).into(),
        source.into(),
        av_state.into(),
        products,
        cortex_state.into(),
        read.candidates.join(" | "),
        read.versions.join(" | "),
        read.services.join(" | "),
        format_utc_iso(read.at)?,
        read.rule.clone(),
        evidence,
    ])
}

pub(crate) fn render_csv(data: &ReportData) -> Result<Vec<u8>, &'static str> {
    let checked = data.observed + data.no_response + data.errors;
    let pending = data
        .targets
        .checked_sub(checked)
        .ok_or("El trabajo aún no tiene un resumen coherente.")?;
    if !matches!(data.phase, Phase::Cancelled | Phase::Finished)
        || (data.phase == Phase::Finished && pending != 0)
        || data.hosts.len() != checked
    {
        return Err("Espera a que el trabajo termine o se cancele.");
    }
    let mut out = String::from("\u{feff}");
    out.push_str(&HEADER.map(csv_cell).join(","));
    out.push_str("\r\n");
    for host in &data.hosts {
        let fields = row_fields(host)?;
        let line = fields
            .iter()
            .map(|value| csv_cell(value))
            .collect::<Vec<_>>()
            .join(",");
        out.push_str(&line);
        out.push_str("\r\n");
    }
    Ok(out.into_bytes())
}

#[tauri::command]
pub async fn export_coverage_csv(
    engine: tauri::State<'_, Engine>,
    id: u32,
) -> Result<bool, &'static str> {
    let bytes = render_csv(&engine.report(id)?)?;
    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = rfd::FileDialog::new()
            .set_title("Exportar cobertura tabular en CSV")
            .add_filter("Tabla CSV UTF-8", &["csv"])
            .set_file_name(format!("NetInventory-cobertura-{id}.csv"))
            .save_file()
        else {
            return Ok(false);
        };
        write_new(&path, "csv", &bytes)?;
        Ok(true)
    })
    .await
    .map_err(|_| "La exportación CSV se interrumpió.")?
}

#[cfg(test)]
mod tests {
    use super::*;
    use netinventory_engine::job::{InventoryEvidence, Observation};
    use std::net::Ipv4Addr;

    fn sample_data() -> ReportData {
        let base_obs = |ip: u8, result: Outcome| Observation {
            ip: Ipv4Addr::new(10, 0, 0, ip),
            at: 1797710400000,
            hint: (ip == 3).then(|| "HINT-03".into()),
            result,
        };
        let hosts = vec![
            ReportedHost {
                observation: base_obs(
                    1,
                    Outcome::Observed {
                        latency: 2,
                        mac: None,
                    },
                ),
                inventory: Some(InventoryEvidence {
                    at: 1797710460000,
                    mode: Mode::Security,
                    remote: true,
                    rule: "candidates-0.2.0".into(),
                    contradiction: false,
                    status: Status::Success,
                    name: "=CMD|' /C calc'!A0".into(),
                    os: "Windows 11 Pro".into(),
                    antivirus: Status::Success,
                    registered: vec!["@AV, \"Alfa\"".into(), "+Otro".into()],
                    candidates: vec!["Cortex XDR Agent".into()],
                    versions: vec!["8.4.0.100".into()],
                    services: vec!["En ejecución".into()],
                }),
            },
            ReportedHost {
                observation: base_obs(2, Outcome::NoResponse),
                inventory: Some(InventoryEvidence {
                    at: 1797710520000,
                    mode: Mode::Security,
                    remote: true,
                    rule: "candidates-0.2.0".into(),
                    contradiction: false,
                    status: Status::AccessDenied,
                    name: String::new(),
                    os: String::new(),
                    antivirus: Status::NotAttempted,
                    registered: vec![],
                    candidates: vec![],
                    versions: vec![],
                    services: vec![],
                }),
            },
            ReportedHost {
                observation: base_obs(
                    3,
                    Outcome::Observed {
                        latency: 5,
                        mac: None,
                    },
                ),
                inventory: None,
            },
            ReportedHost {
                observation: base_obs(
                    4,
                    Outcome::Observed {
                        latency: 1,
                        mac: None,
                    },
                ),
                inventory: Some(InventoryEvidence {
                    at: 1797710580000,
                    mode: Mode::Security,
                    remote: false,
                    rule: "candidates-0.2.0".into(),
                    contradiction: true,
                    status: Status::Success,
                    name: "LAB-04".into(),
                    os: "Windows 11 Pro".into(),
                    antivirus: Status::Success,
                    registered: vec![],
                    candidates: vec!["Cortex XDR Agent".into()],
                    versions: vec!["8.4".into()],
                    services: vec![],
                }),
            },
        ];
        ReportData {
            mode: Mode::Security,
            hosts,
            started_at: 1797710400000,
            elapsed_ms: 5000,
            phase: Phase::Finished,
            targets: 4,
            observed: 3,
            no_response: 1,
            errors: 0,
        }
    }

    #[test]
    fn formula_injection_and_bidi_characters_are_neutralized() {
        assert_eq!(csv_cell("=SUM(1,2)"), "\"'=SUM(1,2)\"");
        assert_eq!(csv_cell("  +1"), "'+1");
        assert_eq!(csv_cell("-2"), "'-2");
        assert_eq!(csv_cell("@cmd"), "'@cmd");
        assert_eq!(csv_cell("\t=1"), "'=1");
        assert_eq!(csv_cell("a\nb\u{202e}c"), "a bc");
        assert_eq!(csv_cell("ACME; \"AV\""), "\"ACME; \"\"AV\"\"\"");
    }

    #[test]
    fn csv_preserves_priority_fields_and_never_reports_failures_as_absent() {
        let bytes = render_csv(&sample_data()).unwrap();
        let text = String::from_utf8(bytes).unwrap();
        assert!(text.starts_with('\u{feff}'));
        let lines: Vec<&str> = text.trim_start_matches('\u{feff}').lines().collect();
        assert_eq!(lines.len(), 5);
        assert!(lines[0].starts_with("IP,Equipo,SO,Red ICMP,Estado consulta,Modo,Fuente,Antivirus,Productos registrados,Cortex XDR,Producto de seguridad,Versión,Estado del servicio,Fecha,Regla,Evidencia"));
        assert!(lines[1].contains("'=CMD|' /C calc'!A0"));
        assert!(lines[1].contains("Cortex XDR Agent,8.4.0.100,En ejecución"));
        assert!(lines[1].contains("NetInventory · Windows remoto"));
        assert!(lines[1].contains("\"'@AV, \"\"Alfa\"\" | +Otro\""));
        assert!(lines[2].contains("Acceso denegado"));
        assert!(lines[2].contains("Sin datos suficientes"));
        assert!(!lines[2].contains("No detectado"));
        assert!(lines[3].contains("HINT-03 (caché)"));
        assert!(lines[3].contains("Sin consultar"));
        assert!(lines[4].contains("Evidencias contradictorias"));
        assert!(lines[4].contains("Sin registros en la fuente"));
        assert!(!lines[4].contains("No detectado"));
    }

    #[test]
    fn csv_rejects_running_job_and_scales_to_1024_rows() {
        let mut running = sample_data();
        running.phase = Phase::Running;
        assert!(render_csv(&running).is_err());

        let mut large = sample_data();
        large.hosts = large.hosts.iter().cloned().cycle().take(1024).collect();
        for (i, host) in large.hosts.iter_mut().enumerate() {
            host.observation.ip = Ipv4Addr::from(0x0a000001 + i as u32);
        }
        large.targets = 1024;
        large.observed = 768;
        large.no_response = 256;
        large.errors = 0;
        let text = String::from_utf8(render_csv(&large).unwrap()).unwrap();
        assert_eq!(text.lines().count(), 1025);
    }
}
