#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod executive;

use netinventory_engine::{
    discovery::interfaces,
    inventory::{Mode, Report, Status, inspect_local},
    job::{Action, Engine, InventoryRequest, Preview, Snapshot, now_ms},
    scope::Interface,
};
use serde::Serialize;
use std::{net::Ipv4Addr, sync::Arc, time::Duration};
use tauri::State;

#[tauri::command]
async fn list_interfaces() -> Result<Vec<Interface>, &'static str> {
    interfaces()
}

#[tauri::command]
async fn preview_scope(
    engine: State<'_, Engine>,
    index: u32,
    ip: Ipv4Addr,
    spec: String,
    mode: Mode,
) -> Result<Preview, &'static str> {
    let nic = interfaces()?
        .into_iter()
        .find(|item| item.index == index && item.ip == ip)
        .ok_or("La interfaz ya no está disponible. Actualiza la lista.")?;
    engine.preview(nic, &spec, mode)
}

#[tauri::command]
async fn start_scan(
    engine: State<'_, Engine>,
    id: u32,
    approved: bool,
) -> Result<Snapshot, &'static str> {
    engine.start(id, approved, &interfaces()?)?;
    engine.snapshot(id)
}

#[tauri::command]
fn get_snapshot(engine: State<'_, Engine>, id: u32) -> Result<Snapshot, &'static str> {
    engine.snapshot(id)
}

#[tauri::command]
fn change_scan(
    engine: State<'_, Engine>,
    id: u32,
    action: Action,
) -> Result<Snapshot, &'static str> {
    engine.control(id, action)?;
    engine.snapshot(id)
}

#[derive(Serialize)]
struct DiagnosticReport {
    at: u64,
    report: Report,
}

#[tauri::command]
async fn check_workstation(
    engine: State<'_, Engine>,
    mode: Mode,
) -> Result<DiagnosticReport, &'static str> {
    if mode == Mode::Quick {
        return Err("Elige Seguridad o Completo.");
    }
    let slot = engine.diagnostic()?;
    timed_read(move || {
        let _slot = slot;
        Ok(inspect_local(mode))
    })
    .await
}

#[tauri::command]
async fn verify_selected(
    engine: State<'_, Engine>,
    request: InventoryRequest,
) -> Result<DiagnosticReport, &'static str> {
    let task = Arc::new(engine.inventory_task(request, netinventory_engine::domain().as_deref())?);
    let worker = Arc::clone(&task);
    let result = timed_read(move || worker.inspect()).await;
    match &result {
        Ok(read) => task.record(read.at, Ok(&read.report)),
        Err(reason) => task.record(
            now_ms(),
            Err(if *reason == TIMEOUT {
                Status::Timeout
            } else {
                Status::Error
            }),
        ),
    }
    result
}

const TIMEOUT: &str =
    "Se superaron los 45 s. Resultado no concluyente. Espera a que termine la lectura.";

async fn timed_read(
    read: impl FnOnce() -> Result<Report, &'static str> + Send + 'static,
) -> Result<DiagnosticReport, &'static str> {
    let (send, recv) = tokio::sync::oneshot::channel();
    std::thread::Builder::new()
        .spawn(move || {
            let _ = send.send(read().map(|report| DiagnosticReport {
                at: now_ms(),
                report,
            }));
        })
        .map_err(|_| "No se pudo iniciar la revisión.")?;
    tokio::time::timeout(Duration::from_secs(45), recv)
        .await
        .map_err(|_| TIMEOUT)?
        .map_err(|_| "La revisión se interrumpió. No hay resultados válidos.")?
}

fn main() {
    tauri::Builder::default()
        .manage(Engine::default())
        .invoke_handler(tauri::generate_handler![
            list_interfaces,
            preview_scope,
            start_scan,
            get_snapshot,
            change_scan,
            executive::export_report,
            verify_selected,
            check_workstation
        ])
        .run(tauri::generate_context!())
        .expect("No se pudo abrir NetInventory");
}
