//! One aggregate-only model for both local export formats.
mod pdf;
mod word;
use netinventory_engine::job::{Engine, Phase, ReportData};
use serde::Deserialize;
use std::{fs::OpenOptions, io::Write, path::Path};
use time::OffsetDateTime;

const TITLE: &str = "Informe ejecutivo de red";
const SUMMARY: &str = "Resultados del escaneo";
const LIMITS: &str = "Qué se pudo verificar";
const ACTION: &str = "Siguiente paso";
const NOTE: &str =
    "Cada dirección IPv4 se cuenta una vez. Un equipo puede tener varias direcciones.";
const CORTEX: &str = "Este informe de red no certifica la instalación de Cortex XDR.";
const CAUTION: &str =
    "La falta de respuesta puede deberse a filtros de red o a problemas de conexión.";
const HEADERS: [&str; 3] = ["Resultado", "Cantidad", "Interpretación"];
const INVALID: &str = "El trabajo aún no tiene un resumen coherente.";

struct Document {
    label: &'static str,
    state: &'static str,
    date: String,
    duration: String,
    lead: String,
    scope: String,
    rows: [(&'static str, usize, &'static str); 4],
    action: &'static str,
    footer: String,
}

impl Document {
    fn from_job(d: ReportData) -> Result<Self, &'static str> {
        let checked = d.observed + d.no_response + d.errors;
        let pending = d.targets.checked_sub(checked).ok_or(INVALID)?;
        let state = match d.phase {
            Phase::Cancelled => "Cancelado",
            Phase::Finished if pending == 0 => "Finalizado",
            _ => return Err(INVALID),
        };
        if d.targets == 0 || d.targets > 1024 {
            return Err(INVALID);
        }
        let time = OffsetDateTime::from_unix_timestamp((d.started_at / 1000) as i64)
            .map_err(|_| INVALID)?;
        let date = format!(
            "{:02}/{:02}/{} {:02}:{:02}:{:02} UTC",
            time.day(),
            u8::from(time.month()),
            time.year(),
            time.hour(),
            time.minute(),
            time.second()
        );
        let secs = d.elapsed_ms / 1000;
        let duration = if secs == 0 {
            "Menos de 1 s".to_string()
        } else if secs < 60 {
            format!("{secs} s")
        } else {
            format!("{} min {:02} s", secs / 60, secs % 60)
        };
        let lead = if checked == 0 {
            "No se examinó ninguna dirección. La tasa de respuesta no está disponible.".into()
        } else {
            let pct = (d.observed * 1000 + checked / 2) / checked;
            format!(
                "Respuesta ICMP en {} de {} {} ({},{} %).",
                d.observed,
                checked,
                if checked == 1 {
                    "dirección examinada"
                } else {
                    "direcciones examinadas"
                },
                pct / 10,
                pct % 10
            )
        };
        let action = if pending > 0 {
            "Revisar el alcance autorizado antes de consultar las direcciones sin examinar."
        } else if d.errors > 0 {
            "Revisar los errores de consulta y la interfaz elegida antes de repetir el escaneo."
        } else if d.no_response > 0 {
            "Contrastar las direcciones sin respuesta con el inventario autorizado de la red."
        } else {
            "Contrastar las direcciones observadas con el inventario autorizado de equipos."
        };
        let scope = match (pending, d.errors) {
            (0, 0) => "Se examinó todo el alcance autorizado sin errores de consulta.".into(),
            (0, 1) => {
                "Se examinó todo el alcance autorizado. Una consulta terminó con error.".into()
            }
            (0, n) => {
                format!("Se examinó todo el alcance autorizado. Hubo {n} errores de consulta.")
            }
            (1, _) if d.targets == 1 => "La única dirección autorizada quedó sin examinar.".into(),
            (1, _) => format!(
                "Quedó sin examinar una de las {} direcciones autorizadas.",
                d.targets
            ),
            (n, _) => format!(
                "Quedaron sin examinar {n} de las {} direcciones autorizadas.",
                d.targets
            ),
        };
        Ok(Self {
            label: "RESUMEN EJECUTIVO",
            state,
            date,
            duration,
            lead,
            scope,
            action,
            rows: [
                (
                    "Observadas",
                    d.observed,
                    "La dirección respondió a la solicitud ICMP.",
                ),
                (
                    "Sin respuesta",
                    d.no_response,
                    "No se recibió respuesta del destino.",
                ),
                (
                    "Con error",
                    d.errors,
                    "La comprobación no pudo completarse.",
                ),
                ("Sin examinar", pending, "La consulta no llegó a iniciarse."),
            ],
            footer: format!(
                "NetInventory {} · Respuestas ICMP · Resumen sin identificadores",
                env!("CARGO_PKG_VERSION")
            ),
        })
    }
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    Pdf,
    Docx,
}
impl Format {
    fn extension(self) -> &'static str {
        match self {
            Self::Pdf => "pdf",
            Self::Docx => "docx",
        }
    }
    fn bytes(self, doc: &Document) -> Result<Vec<u8>, &'static str> {
        match self {
            Self::Pdf => pdf::render(doc),
            Self::Docx => word::render(doc).map_err(|_| "No se pudo generar el documento de Word."),
        }
    }
}

fn save_new(path: &Path, format: Format, bytes: &[u8]) -> Result<(), &'static str> {
    if !path
        .extension()
        .and_then(|s| s.to_str())
        .is_some_and(|s| s.eq_ignore_ascii_case(format.extension()))
    {
        return Err("La extensión no coincide con el formato elegido.");
    }
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(path)
        .map_err(|e| {
            if e.kind() == std::io::ErrorKind::AlreadyExists {
                "El archivo ya existe. Elige un nombre nuevo."
            } else {
                "No se pudo crear el archivo en la ubicación elegida."
            }
        })?;
    file.write_all(bytes)
        .and_then(|_| file.sync_all())
        .map_err(|_| "No se completó la escritura. Descarta el archivo incompleto.")
}

#[tauri::command]
pub async fn export_report(
    engine: tauri::State<'_, Engine>,
    id: u32,
    format: Format,
) -> Result<bool, &'static str> {
    let doc = Document::from_job(engine.report(id)?)?;
    tauri::async_runtime::spawn_blocking(move || {
        let ext = format.extension();
        let kind = match format {
            Format::Pdf => "Documento PDF",
            Format::Docx => "Documento de Word",
        };
        let Some(path) = rfd::FileDialog::new()
            .set_title("Guardar informe ejecutivo")
            .add_filter(kind, &[ext])
            .set_file_name(format!("NetInventory-informe-{id}.{ext}"))
            .save_file()
        else {
            return Ok(false);
        };
        save_new(&path, format, &format.bytes(&doc)?)?;
        Ok(true)
    })
    .await
    .map_err(|_| "La exportación se interrumpió.")?
}

#[cfg(test)]
mod tests {
    use super::*;
    fn fixture() -> ReportData {
        ReportData {
            started_at: 1797710400000,
            elapsed_ms: 19400,
            phase: Phase::Finished,
            targets: 1024,
            observed: 744,
            no_response: 187,
            errors: 93,
        }
    }
    #[test]
    fn denominators_and_terminal_states() {
        let doc = Document::from_job(fixture()).unwrap();
        assert!(doc.lead.contains("72,7 %"));
        assert_eq!(doc.rows.iter().map(|r| r.1).sum::<usize>(), 1024);
        let mut data = fixture();
        data.phase = Phase::Running;
        assert!(Document::from_job(data.clone()).is_err());
        data.phase = Phase::Cancelled;
        data.observed = 0;
        data.no_response = 0;
        data.errors = 0;
        let doc = Document::from_job(data.clone()).unwrap();
        assert!(!doc.lead.contains('%'));
        assert_eq!(doc.rows[3].1, 1024);
        data.observed = 1;
        let doc = Document::from_job(data).unwrap();
        assert!(doc.lead.contains("100,0 %"));
        assert_eq!(doc.rows[3].1, 1023);
    }
    #[test]
    fn files_are_new_and_format_bound() {
        let tmp =
            std::env::temp_dir().join(format!("netinventory-{}-test.pdf", std::process::id()));
        assert!(save_new(&tmp, Format::Docx, b"bad").is_err());
        save_new(&tmp, Format::Pdf, b"first").unwrap();
        assert!(save_new(&tmp, Format::Pdf, b"second").is_err());
        assert_eq!(std::fs::read(&tmp).unwrap(), b"first");
        std::fs::remove_file(tmp).unwrap();
    }
    #[test]
    fn render_both_formats_from_same_summary() {
        let mut doc = Document::from_job(fixture()).unwrap();
        doc.label = "EJEMPLO CON DATOS SINTÉTICOS";
        let pdf = Format::Pdf.bytes(&doc).unwrap();
        let word = Format::Docx.bytes(&doc).unwrap();
        assert!(pdf.starts_with(b"%PDF-"));
        assert!(word.starts_with(b"PK"));
        let mut zip = zip::ZipArchive::new(std::io::Cursor::new(&word)).unwrap();
        let xml = std::io::read_to_string(zip.by_name("word/document.xml").unwrap()).unwrap();
        assert!(xml.contains(&doc.lead));
        assert_eq!(xml.matches("<w:tr>").count(), 5);
        assert!(!xml.contains("10.0.0."));
        if std::env::var_os("NETINVENTORY_WRITE_SAMPLES").is_some() {
            let out = Path::new(env!("CARGO_MANIFEST_DIR")).join("../output/reports");
            std::fs::create_dir_all(&out).unwrap();
            std::fs::write(out.join("Ejemplo-ejecutivo.pdf"), pdf).unwrap();
            std::fs::write(out.join("Ejemplo-ejecutivo.docx"), word).unwrap();
        }
    }
}
