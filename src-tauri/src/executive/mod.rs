//! Both formats use the same sealed network results and latest inventory reads.
mod pdf;
mod word;
use netinventory_engine::{
    discovery::Outcome,
    inventory::{Mode, Status},
    job::{Engine, InventoryEvidence, Phase, ReportData, ReportedHost},
};
use serde::Deserialize;
use std::{fs::OpenOptions, io::Write, path::Path};
use time::OffsetDateTime;

const TITLE: &str = "Informe ejecutivo de red";
const DETAIL_TITLE: &str = "Inventario de seguridad por equipo";
const DETAIL_HEAD: [&str; 4] = [
    "Equipo y sistema",
    "Red e inventario",
    "Antivirus en Windows",
    "Cortex XDR",
];
const DETAIL_NOTE: &str =
    "Última consulta por IP en UTC. Sin inventario se muestra la hora de la prueba de red.";
const DETAIL_GUIDE: &str =
    "Fuente de antivirus · Security Center. Los indicios de Cortex XDR requieren validación.";
const FOOTNOTE: &str =
    "Un equipo puede tener varias IP. El registro de un antivirus no acredita protección activa.";
const INVALID: &str = "El trabajo aún no tiene un resumen coherente.";

#[derive(Clone, Copy, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum Edition {
    Executive,
    Technical,
}

#[derive(Clone, Copy, Debug, PartialEq)]
enum Av {
    Registered,
    Empty,
    Unavailable,
    Unchecked,
}
impl Av {
    fn from_read(read: Option<&InventoryEvidence>) -> Self {
        match read {
            None => Self::Unchecked,
            Some(r)
                if matches!(r.antivirus, Status::Success | Status::Partial)
                    && !r.registered.is_empty() =>
            {
                Self::Registered
            }
            Some(r) if r.antivirus == Status::Success => Self::Empty,
            Some(_) => Self::Unavailable,
        }
    }
}
fn status(s: Status) -> &'static str {
    match s {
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
fn mode(m: Mode) -> &'static str {
    match m {
        Mode::Quick => "Rápido",
        Mode::Security => "Seguridad",
        Mode::Full => "Completo",
    }
}
fn stamp(ms: u64) -> Result<String, &'static str> {
    let time = OffsetDateTime::from_unix_timestamp((ms / 1000) as i64).map_err(|_| INVALID)?;
    Ok(format!(
        "{:02}/{:02}/{} {:02}:{:02}:{:02}",
        time.day(),
        u8::from(time.month()),
        time.year(),
        time.hour(),
        time.minute(),
        time.second()
    ))
}
fn percent(n: usize, total: usize) -> String {
    if total == 0 {
        return "N/D".into();
    }
    let tenths = (1000 * n + total / 2) / total;
    format!("{},{} %", tenths / 10, tenths % 10)
}

struct Bar {
    label: &'static str,
    count: usize,
    total: usize,
    color: [u8; 3],
}
impl Bar {
    fn ratio(&self) -> f32 {
        if self.total == 0 {
            0.
        } else {
            self.count as f32 / self.total as f32
        }
    }
    fn percent(&self) -> String {
        percent(self.count, self.total)
    }
}
struct Chart {
    title: &'static str,
    base: String,
    bars: [Bar; 4],
}

struct Detail {
    av: Av,
    cells: [Vec<String>; 4],
}
fn plain(s: &str) -> String {
    s.chars().filter(|ch|!ch.is_control() && !matches!(*ch,'\u{202a}'..='\u{202e}'|'\u{2066}'..='\u{2069}'|'\u{fffe}'|'\u{ffff}')).collect()
}
impl Detail {
    fn from_host(h: &ReportedHost) -> Result<Self, &'static str> {
        let obs = &h.observation;
        let read = h.inventory.as_ref();
        let mut identity = vec![obs.ip.to_string()];
        if let Some(name) = read.map(|r| r.name.as_str()).filter(|n| !n.is_empty()) {
            identity.push(plain(name));
        } else if let Some(hint) = &obs.hint {
            identity.push(format!("Referencia · {}", plain(hint)));
        }
        if let Some(os) = read.map(|r| r.os.as_str()).filter(|s| !s.is_empty()) {
            identity.push(plain(os));
        }
        let network = match obs.result {
            Outcome::Observed { latency, .. } => format!("ICMP · {latency} ms"),
            Outcome::NoResponse => "Sin respuesta ICMP".into(),
            Outcome::Error { .. } => "Error de red".into(),
        };
        let mut access = vec![network];
        let mut av = Vec::new();
        let mut cortex = Vec::new();
        if let Some(r) = read {
            access.push(mode(r.mode).into());
            access.push(status(r.status).into());
            access.push(stamp(r.at)?);
            match Av::from_read(read) {
                Av::Registered => {
                    av.push(
                        if r.antivirus == Status::Partial {
                            "Registrado · lectura parcial"
                        } else {
                            "Registrado"
                        }
                        .into(),
                    );
                    av.extend(r.registered.iter().map(|name| plain(name)));
                }
                Av::Empty => av.push("Sin registros en la fuente".into()),
                Av::Unavailable => {
                    av.push("Sin datos suficientes".into());
                    if r.antivirus != Status::NotAttempted {
                        av.push(status(r.antivirus).into());
                    }
                }
                Av::Unchecked => unreachable!(),
            }
            cortex.push("No concluyente".into());
            cortex.extend(r.candidates.iter().map(|v| plain(v)));
            if !r.versions.is_empty() {
                cortex.push(format!("Versión · {}", plain(&r.versions.join(", "))));
            }
            if !r.services.is_empty() {
                cortex.push(format!("Servicio · {}", plain(&r.services.join(", "))));
            }
        } else {
            access.push("Sin inventario".into());
            access.push(stamp(obs.at)?);
            av.push("Sin consultar".into());
            cortex.push("Sin verificar".into());
        }
        Ok(Self {
            av: Av::from_read(read),
            cells: [identity, access, av, cortex],
        })
    }
}

struct Document {
    label: &'static str,
    metadata: String,
    timing: String,
    lead: String,
    kpis: [(&'static str, String); 3],
    charts: [Chart; 2],
    finding: String,
    action: &'static str,
    footer: String,
    details: Vec<Detail>,
}

impl Document {
    fn from_job(d: ReportData, edition: Edition) -> Result<Self, &'static str> {
        let checked = d.observed + d.no_response + d.errors;
        let pending = d.targets.checked_sub(checked).ok_or(INVALID)?;
        let state = match d.phase {
            Phase::Cancelled => "Cancelado",
            Phase::Finished if pending == 0 => "Finalizado",
            _ => return Err(INVALID),
        };
        if d.targets == 0 || d.targets > 1024 || d.hosts.len() != checked {
            return Err(INVALID);
        }
        let mut counts = [0; 4];
        let mut signals = 0;
        let mut partial = 0;
        let mut details = vec![];
        for host in &d.hosts {
            let read = host.inventory.as_ref();
            counts[Av::from_read(read) as usize] += 1;
            if let Some(r) = read {
                signals += usize::from(!r.candidates.is_empty() || !r.services.is_empty());
                partial += usize::from(r.status != Status::Success);
            }
            if edition == Edition::Technical {
                details.push(Detail::from_host(host)?);
            }
        }
        let [registered, empty, unavailable, unchecked] = counts;
        let consulted = checked - unchecked;
        let network = Chart {
            title: "Respuesta de red",
            base: format!(
                "Base de cálculo · {} IP {}",
                d.targets,
                if d.targets == 1 {
                    "seleccionada"
                } else {
                    "seleccionadas"
                }
            ),
            bars: [
                ("Con respuesta ICMP", d.observed, [0, 117, 105]),
                ("Sin respuesta ICMP", d.no_response, [85, 111, 142]),
                ("Error de red", d.errors, [184, 84, 37]),
                ("Sin examinar", pending, [137, 149, 162]),
            ]
            .map(|(label, count, color)| Bar {
                label,
                count,
                total: d.targets,
                color,
            }),
        };
        let security = Chart {
            title: "Antivirus registrados en Windows",
            base: format!(
                "Security Center · {checked} IP {}",
                if checked == 1 {
                    "examinada"
                } else {
                    "examinadas"
                }
            ),
            bars: [
                ("Con antivirus registrado", registered, [0, 117, 105]),
                ("Sin registros en la fuente", empty, [183, 113, 20]),
                ("Sin datos suficientes", unavailable, [184, 84, 37]),
                ("Sin consulta de inventario", unchecked, [85, 111, 142]),
            ]
            .map(|(label, count, color)| Bar {
                label,
                count,
                total: checked,
                color,
            }),
        };
        let secs = d.elapsed_ms / 1000;
        let duration = if secs == 0 {
            "Menos de 1 s".into()
        } else {
            format!("{} min {:02} s", secs / 60, secs % 60)
        };
        let lead = if checked == 0 {
            "El escaneo terminó sin examinar direcciones.".into()
        } else if consulted == 0 {
            "Falta consultar el inventario para evaluar los registros de antivirus.".into()
        } else if registered == 0 && unavailable == consulted {
            "Ninguna consulta aportó datos suficientes de Security Center.".into()
        } else if consulted == 1 {
            if registered == 1 {
                "Windows registró al menos un antivirus en la IP consultada."
            } else {
                "Security Center no devolvió registros para la IP consultada."
            }
            .into()
        } else {
            format!(
                "Windows registró antivirus en {registered} de {consulted} direcciones consultadas."
            )
        };
        let finding = if consulted == 0 {
            "Sin lecturas de inventario, se desconoce el estado de los antivirus y de Cortex XDR."
                .into()
        } else {
            format!(
                "Inventarios parciales o fallidos · {partial} de {consulted}. Indicios de Cortex XDR · {signals} de {consulted}."
            )
        };
        let action = if checked == 0 {
            "Revisar el alcance autorizado antes de iniciar un nuevo escaneo."
        } else if unavailable > 0 {
            "Revisar primero las consultas sin datos y sus permisos de lectura con TI."
        } else if empty > 0 {
            "Verificar con TI las IP sin registros antes de concluir que falta un antivirus."
        } else if unchecked > 0 {
            "Consultar las IP pendientes en Seguridad o Completo antes de evaluar la cobertura."
        } else if pending > 0 {
            "Revisar las IP sin examinar antes de cerrar el inventario."
        } else if partial > 0 {
            "Revisar las fuentes incompletas antes de cerrar el inventario."
        } else {
            "Contrastar los registros de Windows con el inventario de seguridad de TI."
        };
        let technical = edition == Edition::Technical;
        Ok(Self {
            label: if technical {
                "RESUMEN EJECUTIVO CON ANEXO TÉCNICO"
            } else {
                "RESUMEN EJECUTIVO"
            },
            metadata: format!(
                "Inicio {} UTC   ·   Modo {}   ·   {}",
                stamp(d.started_at)?,
                mode(d.mode),
                state
            ),
            timing: format!("Duración del descubrimiento · {duration}"),
            lead,
            kpis: [
                ("IP examinadas", format!("{checked} de {}", d.targets)),
                ("Tasa de respuesta ICMP", percent(d.observed, checked)),
                (
                    "Consultas de inventario",
                    format!("{consulted} de {checked}"),
                ),
            ],
            charts: [network, security],
            finding,
            action,
            footer: format!(
                "NetInventory {}   ·   {}",
                env!("CARGO_PKG_VERSION"),
                if technical {
                    "Uso interno   ·   Contiene identificadores"
                } else {
                    "Resumen sin identificadores"
                }
            ),
            details,
        })
    }
}
const CAUTION: &str = "Una fuente vacía no demuestra ausencia de antivirus. Cortex XDR sigue sin verificación concluyente.";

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
    edition: Edition,
) -> Result<bool, &'static str> {
    let doc = Document::from_job(engine.report(id)?, edition)?;
    tauri::async_runtime::spawn_blocking(move || {
        let ext = format.extension();
        let kind = match format {
            Format::Pdf => "Documento PDF",
            Format::Docx => "Documento de Word",
        };
        let Some(path) = rfd::FileDialog::new()
            .set_title(if edition == Edition::Executive {
                "Guardar informe ejecutivo"
            } else {
                "Guardar informe con anexo técnico"
            })
            .add_filter(kind, &[ext])
            .set_file_name(format!(
                "NetInventory-{}-{id}.{ext}",
                if edition == Edition::Executive {
                    "ejecutivo"
                } else {
                    "tecnico"
                }
            ))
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
mod tests;
