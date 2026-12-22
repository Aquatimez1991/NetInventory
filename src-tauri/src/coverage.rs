//! A file is made from the last completed local reading, never from arbitrary IPC content.
use crate::{DiagnosticReport, write_new};
use netinventory_engine::{inventory::Status, job::InventoryEvidence};
use serde_json::json;
use std::{net::Ipv4Addr, sync::Mutex};

const STALE: &str = "Revisa este equipo antes de guardar una ficha con nombre válido.";

#[derive(Default)]
pub struct LocalCard(Mutex<Option<(u64, Vec<u8>)>>);

impl LocalCard {
    pub fn clear(&self) -> Result<(), &'static str> {
        *self.0.lock().map_err(|_| STALE)? = None;
        Ok(())
    }

    pub fn replace(
        &self,
        reading: &DiagnosticReport,
        ip: Option<Ipv4Addr>,
    ) -> Result<(), &'static str> {
        let data = InventoryEvidence::from_report(reading.at, &reading.report);
        *self.0.lock().map_err(|_| STALE)? = encode(&data, ip).map(|bytes| (data.at, bytes));
        Ok(())
    }

    fn get(&self, at: u64) -> Result<Vec<u8>, &'static str> {
        self.0
            .lock()
            .map_err(|_| STALE)?
            .as_ref()
            .filter(|(id, _)| *id == at)
            .map(|(_, bytes)| bytes.clone())
            .ok_or(STALE)
    }
}

fn encode(data: &InventoryEvidence, ip: Option<Ipv4Addr>) -> Option<Vec<u8>> {
    if data.name.trim().is_empty() || data.registered.len() > 64 {
        return None;
    }
    let av = match data.antivirus {
        Status::Success if data.registered.is_empty() => "empty",
        Status::Success | Status::Partial if !data.registered.is_empty() => "registered",
        _ => "unknown",
    };
    let cortex = if data.candidates.is_empty() && data.services.is_empty() {
        "unknown"
    } else {
        "indications"
    };
    // Only a separate, corroborated IT inventory can report a complete verdict.
    let record = json!({
        "device": data.name,
        "ip": ip,
        "at": data.at,
        "source": "NetInventory · Windows local",
        "cortex": cortex,
        "antivirus": av,
        "products": data.registered,
        "evidence": format!("Inventario {} · Security Center {} · {}{}",
            label(data.status),
            label(data.antivirus),
            if data.contradiction { "evidencias contradictorias · " } else { "" },
            "Cortex sin dictamen"),
        "complete": false,
    });
    serde_json::to_vec_pretty(&json!({"format":"netinventory.coverage/1","records":[record]})).ok()
}

fn label(status: Status) -> &'static str {
    match status {
        Status::Success => "leído",
        Status::Partial => "parcial",
        Status::AccessDenied => "sin acceso",
        Status::AuthFailed => "sin autenticar",
        Status::Timeout => "fuera de tiempo",
        Status::Unreachable => "inaccesible",
        Status::Unsupported => "no compatible",
        Status::Error => "con error",
        Status::IdentityMismatch => "sin identidad validada",
        Status::NotAttempted => "sin consultar",
    }
}

#[tauri::command]
pub async fn save_local_card(
    card: tauri::State<'_, LocalCard>,
    at: u64,
) -> Result<bool, &'static str> {
    let bytes = card.get(at)?;
    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = rfd::FileDialog::new()
            .set_title("Guardar ficha de cobertura de este equipo")
            .add_filter("Ficha de cobertura", &["json"])
            .set_file_name(format!("NetInventory-{at}.coverage.json"))
            .save_file()
        else {
            return Ok(false);
        };
        write_new(&path, "json", &bytes)?;
        Ok(true)
    })
    .await
    .map_err(|_| "Se interrumpió el guardado de la ficha.")?
}

#[cfg(test)]
mod tests {
    use super::*;
    use netinventory_engine::inventory::Mode;
    use serde_json::Value;
    fn fixture() -> InventoryEvidence {
        InventoryEvidence {
            name: "LAB-01".into(),
            at: 1797710400000,
            mode: Mode::Security,
            remote: false,
            rule: "candidates-0.2.0".into(),
            contradiction: false,
            status: Status::Partial,
            os: "excluded".into(),
            antivirus: Status::Partial,
            registered: vec!["Lab AV".into()],
            candidates: vec!["excluded".into()],
            versions: vec!["excluded".into()],
            services: vec![],
        }
    }
    #[test]
    fn card_is_minimal_and_tied_to_latest_reading() {
        let data = fixture();
        let bytes = encode(&data, Some(Ipv4Addr::new(10, 0, 0, 9))).unwrap();
        let doc: Value = serde_json::from_slice(&bytes).unwrap();
        assert!(!doc.to_string().contains("excluded"));
        let row = &doc["records"][0];
        assert_eq!(row["ip"], "10.0.0.9");
        assert_eq!(row["antivirus"], "registered");
        assert_eq!(row["products"][0], "Lab AV");
        assert_eq!(row["cortex"], "indications");
        assert_eq!(row["complete"], false);
        let card = LocalCard(Mutex::new(Some((data.at, bytes))));
        assert!(card.get(data.at + 1).is_err());
        assert!(card.get(data.at).is_ok());
        card.clear().unwrap();
        assert!(card.get(data.at).is_err());
    }
    #[test]
    fn no_verdict_for_empty_inaccessible_or_unattributed_sources() {
        let mut data = fixture();
        data.candidates.clear();
        data.registered.clear();
        for (status, expected) in [
            (Status::Success, "empty"),
            (Status::Unsupported, "unknown"),
            (Status::Partial, "unknown"),
            (Status::AccessDenied, "unknown"),
        ] {
            data.antivirus = status;
            let doc: Value = serde_json::from_slice(&encode(&data, None).unwrap()).unwrap();
            assert!(doc["records"][0]["ip"].is_null());
            assert_eq!(doc["records"][0]["antivirus"], expected);
            assert_eq!(doc["records"][0]["cortex"], "unknown");
        }
        data.name.clear();
        assert!(encode(&data, None).is_none());
    }
}
