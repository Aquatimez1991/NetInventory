use crate::{
    discovery::Outcome,
    inventory::{Mode, Report, Status, Transport},
    scope::{self, Interface},
};
use serde::{Deserialize, Serialize};
use std::{
    collections::BTreeMap,
    net::Ipv4Addr,
    sync::{Arc, Mutex, MutexGuard},
    thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

pub const WORKERS: usize = 8;
const INTERVAL: Duration = Duration::from_millis(40);
const EXPIRY: Duration = Duration::from_secs(120);
const STALE: &str = "La revisión caducó o cambió la interfaz. Vuelve a revisar el alcance.";
const BUSY: &str = "Hay una tarea activa. Espera a que termine.";

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

#[derive(Clone, Debug, Serialize)]
pub struct Preview {
    pub id: u32,
    pub interface: Interface,
    pub targets: Vec<Ipv4Addr>,
    pub mode: Mode,
}

#[derive(Clone, Debug, Serialize)]
pub struct Observation {
    pub ip: Ipv4Addr,
    pub at: u64,
    pub result: Outcome,
    pub hint: Option<String>,
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Phase {
    Running,
    Paused,
    Cancelling,
    Cancelled,
    Finished,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Action {
    Pause,
    Resume,
    Cancel,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub id: u32,
    pub sequence: u64,
    pub phase: Phase,
    pub in_flight: usize,
    pub elapsed_ms: u64,
    pub rows: Vec<Observation>,
}

/// Minimal in-memory evidence for export. Excludes the software list, BIOS
/// serial, service inventory, credentials and untrusted diagnostic messages.
#[derive(Clone, Debug)]
pub struct InventoryEvidence {
    pub at: u64,
    pub mode: Mode,
    pub remote: bool,
    pub provider: String,
    pub rule: String,
    pub contradiction: bool,
    pub status: Status,
    pub name: String,
    pub os: String,
    pub antivirus: Status,
    pub registered: Vec<String>,
    pub candidates: Vec<String>,
    pub versions: Vec<String>,
    pub services: Vec<String>,
}

impl InventoryEvidence {
    fn failed(at: u64, mode: Mode, remote: bool, status: Status) -> Self {
        Self {
            at,
            mode,
            remote,
            provider: crate::inventory::provider::meta(remote, Transport::WinRmKerberos)
                .label
                .into(),
            rule: crate::inventory::RULE.into(),
            contradiction: false,
            status,
            name: String::new(),
            os: String::new(),
            antivirus: Status::NotAttempted,
            registered: vec![],
            candidates: vec![],
            versions: vec![],
            services: vec![],
        }
    }
    pub fn from_report(at: u64, report: &Report) -> Self {
        let av = report.sources.iter().find(|s| s.antivirus);
        let mut registered = av
            .filter(|s| matches!(s.status, Status::Success | Status::Partial))
            .map(|s| s.detail.clone())
            .unwrap_or_default();
        registered.retain(|s| !s.trim().is_empty());
        registered.sort();
        registered.dedup();
        Self {
            at,
            mode: report.mode,
            remote: report.remote,
            provider: report.provider.label.into(),
            rule: report.rule.into(),
            contradiction: report.contradiction,
            status: report.inventory,
            name: report.name.clone(),
            os: report.os.clone(),
            antivirus: av.map_or(Status::NotAttempted, |s| s.status),
            registered,
            candidates: report.products.clone(),
            versions: report.versions.clone(),
            services: report.service_states.clone(),
        }
    }
}

#[derive(Clone, Debug)]
pub struct ReportedHost {
    pub observation: Observation,
    pub inventory: Option<InventoryEvidence>,
}

#[derive(Clone, Debug)]
pub struct ReportData {
    pub mode: Mode,
    pub hosts: Vec<ReportedHost>,
    pub started_at: u64,
    pub elapsed_ms: u64,
    pub phase: Phase,
    pub targets: usize,
    pub observed: usize,
    pub no_response: usize,
    pub errors: usize,
}

struct Job {
    started_at: u64,
    preview: Preview,
    started: Instant,
    duration: Option<Duration>,
    phase: Phase,
    issued: usize,
    sequence: u64,
    rows: Vec<Observation>,
    inventory: BTreeMap<Ipv4Addr, InventoryEvidence>,
}

impl Job {
    fn complete_if_drained(&mut self) {
        if self.issued != self.rows.len() {
            return;
        }
        if self.phase == Phase::Cancelling {
            self.phase = Phase::Cancelled;
        } else if self.issued == self.preview.targets.len() {
            self.phase = Phase::Finished;
        } else {
            return;
        }
        self.duration = Some(self.started.elapsed());
    }
}

#[derive(Default)]
struct State {
    counter: u32,
    pending: Option<(Instant, Preview)>,
    job: Option<Job>,
    diagnostic: bool,
    last_dispatch: Option<Instant>,
}
impl State {
    fn busy(&self) -> bool {
        self.diagnostic || self.job.as_ref().is_some_and(|job| job.duration.is_none())
    }
}

#[derive(Clone, Default)]
pub struct Engine(Arc<Mutex<State>>);

/// Owned by the blocking worker even if the UI's deadline expires.
pub struct Diagnostic(Engine);
impl Drop for Diagnostic {
    fn drop(&mut self) {
        self.0.lock().diagnostic = false;
    }
}

pub struct InventoryTask {
    slot: Diagnostic,
    interface: Interface,
    request: InventoryRequest,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct InventoryRequest {
    id: u32,
    ip: Ipv4Addr,
    mode: Mode,
    host: String,
    approved: bool,
    #[serde(default)]
    transport: Transport,
}

impl InventoryTask {
    // Only commit an accepted result. A late worker retains its slot but
    // cannot replace a timeout or a more recent reading.
    pub fn record(&self, at: u64, result: Result<&Report, Status>) {
        let mut state = self.slot.0.lock();
        if let Some(job) = state
            .job
            .as_mut()
            .filter(|j| j.preview.id == self.request.id)
        {
            let remote = self.request.ip != self.interface.ip;
            let evidence = match result {
                Ok(report) => InventoryEvidence::from_report(at, report),
                Err(status) => InventoryEvidence::failed(at, self.request.mode, remote, status),
            };
            job.inventory.insert(self.request.ip, evidence);
        }
    }
    pub fn inspect(&self) -> Result<Report, &'static str> {
        let request = &self.request;
        let current = crate::discovery::interfaces()?;
        if !current.contains(&self.interface) {
            return Err(STALE);
        }
        if request.ip == self.interface.ip {
            return Ok(crate::inventory::inspect_local(request.mode));
        }
        if current.iter().any(|i| i.ip == request.ip)
            || !crate::discovery::direct(&self.interface, request.ip)
        {
            return Err("La IP no tiene ruta directa por la interfaz aprobada.");
        }
        Ok(crate::inventory::inspect_managed(
            request.mode,
            request.ip,
            &request.host,
            request.transport,
        ))
    }
}

impl Engine {
    /// Approve a single observation. Never turn DNS hints into trusted endpoints.
    pub fn inventory_task(
        &self,
        request: InventoryRequest,
        domain: Option<&str>,
    ) -> Result<InventoryTask, &'static str> {
        let mut state = self.lock();
        if state.busy() {
            return Err(BUSY);
        }
        if !request.approved || request.mode == Mode::Quick {
            return Err("Confirma el modo y la autorización de inventario.");
        }
        let job = state
            .job
            .as_mut()
            .filter(|j| {
                j.preview.id == request.id
                    && j.duration.is_some()
                    && j.rows.iter().any(|row| row.ip == request.ip)
            })
            .ok_or(STALE)?;
        let interface = job.preview.interface.clone();
        // Never export a previous successful read after a failed recheck.
        job.inventory.insert(
            request.ip,
            InventoryEvidence::failed(
                now_ms(),
                request.mode,
                request.ip != interface.ip,
                Status::IdentityMismatch,
            ),
        );
        if request.ip == interface.ip {
            if !request.host.is_empty() {
                return Err(STALE);
            }
        } else if !domain.is_some_and(|d| crate::names::approved_name(&request.host, d)) {
            return Err(
                "Indica el nombre DNS completo del equipo en el dominio de esta estación. Se requiere un dominio Windows y Kerberos.",
            );
        }
        state.pending = None;
        state.diagnostic = true;
        Ok(InventoryTask {
            slot: Diagnostic(self.clone()),
            interface,
            request,
        })
    }

    fn lock(&self) -> MutexGuard<'_, State> {
        self.0.lock().expect("engine state poisoned")
    }

    pub fn diagnostic(&self) -> Result<Diagnostic, &'static str> {
        let mut state = self.lock();
        if state.busy() {
            return Err(BUSY);
        }
        state.pending = None;
        state.diagnostic = true;
        Ok(Diagnostic(self.clone()))
    }

    pub fn preview(
        &self,
        interface: Interface,
        spec: &str,
        mode: Mode,
    ) -> Result<Preview, &'static str> {
        let mut state = self.lock();
        state.pending = None;
        if state.busy() {
            return Err(BUSY);
        }
        let targets = scope::plan(spec, &interface)?;
        state.counter = state.counter.checked_add(1).ok_or(STALE)?;
        let preview = Preview {
            id: state.counter,
            interface,
            targets,
            mode,
        };
        state.pending = Some((Instant::now(), preview.clone()));
        Ok(preview)
    }

    pub fn start(
        &self,
        id: u32,
        approved: bool,
        current: &[Interface],
    ) -> Result<(), &'static str> {
        self.run_with_names(
            id,
            approved,
            current,
            crate::discovery::probe,
            crate::names::hint,
        )
    }

    #[cfg(test)]
    fn run<F>(
        &self,
        id: u32,
        approved: bool,
        current: &[Interface],
        probe: F,
    ) -> Result<(), &'static str>
    where
        F: Fn(&Interface, Ipv4Addr) -> Outcome + Send + Sync + 'static,
    {
        self.run_with_names(id, approved, current, probe, |_, _| None)
    }

    fn run_with_names<F>(
        &self,
        id: u32,
        approved: bool,
        current: &[Interface],
        probe: F,
        hint: fn(bool, Ipv4Addr) -> Option<String>,
    ) -> Result<(), &'static str>
    where
        F: Fn(&Interface, Ipv4Addr) -> Outcome + Send + Sync + 'static,
    {
        let mut state = self.lock();
        if state.busy() {
            return Err(BUSY);
        }
        let (reviewed, preview) = state.pending.take().ok_or(STALE)?;
        if !approved
            || preview.id != id
            || reviewed.elapsed() > EXPIRY
            || !current.contains(&preview.interface)
        {
            return Err(STALE);
        }
        let workers = WORKERS.min(preview.targets.len());
        state.job = Some(Job {
            started_at: now_ms(),
            preview,
            started: Instant::now(),
            duration: None,
            phase: Phase::Running,
            issued: 0,
            sequence: 0,
            rows: vec![],
            inventory: BTreeMap::new(),
        });
        let engine = self.clone();
        thread::Builder::new()
            .spawn(move || {
                thread::scope(|scope| {
                    for _ in 0..workers {
                        scope.spawn(|| engine.worker(id, &probe, hint));
                    }
                });
            })
            .map_err(|_| {
                state.job = None;
                "Windows no pudo iniciar el trabajo."
            })?;
        Ok(())
    }

    fn worker(
        &self,
        id: u32,
        probe: &impl Fn(&Interface, Ipv4Addr) -> Outcome,
        hint: fn(bool, Ipv4Addr) -> Option<String>,
    ) {
        loop {
            // Reservations, phase transitions and pacing share a mutex. There
            // is no pre-filled queue to drain when a pause is acknowledged.
            let (nic, ip) = {
                let mut state = self.lock();
                let delay = state
                    .last_dispatch
                    .map(|t| INTERVAL.saturating_sub(t.elapsed()))
                    .unwrap_or_default();
                let Some(job) = state.job.as_mut().filter(|j| j.preview.id == id) else {
                    return;
                };
                if job.issued == job.preview.targets.len()
                    || !matches!(job.phase, Phase::Running | Phase::Paused)
                {
                    return;
                }
                if job.phase == Phase::Paused || !delay.is_zero() {
                    drop(state);
                    thread::sleep(if delay.is_zero() { INTERVAL } else { delay });
                    continue;
                }
                let target = (
                    job.preview.interface.clone(),
                    job.preview.targets[job.issued],
                );
                job.issued += 1;
                state.last_dispatch = Some(Instant::now());
                target
            };
            let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| probe(&nic, ip)))
                .unwrap_or(Outcome::Error {
                    reason: "La consulta se interrumpió.",
                });
            let hint = if matches!(result, Outcome::Observed { .. }) {
                hint(ip == nic.ip, ip)
            } else {
                None
            };
            let mut state = self.lock();
            let Some(job) = state.job.as_mut().filter(|j| j.preview.id == id) else {
                return;
            };
            job.rows.push(Observation {
                ip,
                at: now_ms(),
                result,
                hint,
            });
            job.complete_if_drained();
        }
    }

    pub fn control(&self, id: u32, action: Action) -> Result<(), &'static str> {
        let mut state = self.lock();
        let job = state
            .job
            .as_mut()
            .filter(|j| j.preview.id == id)
            .ok_or(STALE)?;
        job.phase = match (job.phase, action) {
            (Phase::Running, Action::Pause) => Phase::Paused,
            (Phase::Paused, Action::Resume) => Phase::Running,
            (Phase::Running | Phase::Paused, Action::Cancel) => Phase::Cancelling,
            _ => return Err("El trabajo ya cambió de estado."),
        };
        job.complete_if_drained();
        Ok(())
    }

    /// Take a coherent copy of discovery and the last authorized per-IP reads.
    pub fn report(&self, id: u32) -> Result<ReportData, &'static str> {
        let state = self.lock();
        let job = state
            .job
            .as_ref()
            .filter(|j| j.preview.id == id)
            .ok_or(STALE)?;
        if state.diagnostic {
            return Err(BUSY);
        }
        let duration = job
            .duration
            .ok_or("Espera a que el trabajo termine o se cancele.")?;
        let mut data = ReportData {
            mode: job.preview.mode,
            hosts: Vec::with_capacity(job.rows.len()),
            started_at: job.started_at,
            elapsed_ms: duration.as_millis() as u64,
            phase: job.phase,
            targets: job.preview.targets.len(),
            observed: 0,
            no_response: 0,
            errors: 0,
        };
        for row in &job.rows {
            data.hosts.push(ReportedHost {
                observation: row.clone(),
                inventory: job.inventory.get(&row.ip).cloned(),
            });
            match row.result {
                Outcome::Observed { .. } => data.observed += 1,
                Outcome::NoResponse => data.no_response += 1,
                Outcome::Error { .. } => data.errors += 1,
            }
        }
        data.hosts.sort_unstable_by_key(|h| h.observation.ip);
        Ok(data)
    }

    pub fn scope_targets(&self, id: u32) -> Result<(Interface, Vec<Ipv4Addr>), &'static str> {
        let state = self.lock();
        let job = state
            .job
            .as_ref()
            .filter(|j| j.preview.id == id && j.duration.is_some())
            .ok_or(STALE)?;
        Ok((job.preview.interface.clone(), job.preview.targets.clone()))
    }

    pub fn snapshot(&self, id: u32) -> Result<Snapshot, &'static str> {
        let mut state = self.lock();
        let job = state
            .job
            .as_mut()
            .filter(|j| j.preview.id == id)
            .ok_or(STALE)?;
        job.sequence += 1;
        Ok(Snapshot {
            id,
            sequence: job.sequence,
            phase: job.phase,
            in_flight: job.issued - job.rows.len(),
            elapsed_ms: job
                .duration
                .unwrap_or_else(|| job.started.elapsed())
                .as_millis() as u64,
            rows: job.rows.clone(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    fn nic() -> Interface {
        Interface {
            index: 2,
            ip: Ipv4Addr::new(10, 0, 0, 9),
            prefix: 24,
            name: "synthetic".into(),
        }
    }
    fn wait(engine: &Engine, id: u32, condition: impl Fn(&Snapshot) -> bool) -> Snapshot {
        let start = Instant::now();
        loop {
            let view = engine.snapshot(id).unwrap();
            if condition(&view) {
                return view;
            }
            assert!(start.elapsed() < Duration::from_secs(5));
            thread::sleep(Duration::from_millis(5));
        }
    }
    #[test]
    fn review_is_single_use_expiring_and_bound_to_interface() {
        let engine = Engine::default();
        let never = |_: &Interface, _| panic!("unexpected dispatch");
        let first = engine.preview(nic(), "10.0.0.2", Mode::Quick).unwrap();
        assert!(engine.run(first.id, false, &[nic()], never).is_err());
        assert!(engine.run(first.id, true, &[nic()], never).is_err());
        let second = engine.preview(nic(), "10.0.0.2", Mode::Quick).unwrap();
        assert!(engine.run(second.id, true, &[], never).is_err());
        let third = engine.preview(nic(), "10.0.0.2", Mode::Quick).unwrap();
        engine.lock().pending.as_mut().unwrap().0 -= EXPIRY;
        assert!(engine.run(third.id, true, &[nic()], never).is_err());
    }

    #[test]
    fn inventory_requires_approved_completed_row_and_explicit_domain_name() {
        let engine = Engine::default();
        let id = engine
            .preview(nic(), "10.0.0.1,10.0.0.9", Mode::Full)
            .unwrap()
            .id;
        let req = || InventoryRequest {
            id,
            ip: Ipv4Addr::new(10, 0, 0, 1),
            mode: Mode::Security,
            host: "pc.lab.test".into(),
            approved: true,
            transport: Transport::WinRmKerberos,
        };
        let check = |request| engine.inventory_task(request, Some("lab.test"));
        assert!(check(req()).is_err());
        engine
            .run_with_names(
                id,
                true,
                &[nic()],
                |_, _| Outcome::NoResponse,
                |_, _| panic!("no hint expected"),
            )
            .unwrap();
        wait(&engine, id, |v| v.phase == Phase::Finished);
        assert!(
            check(InventoryRequest {
                id: id + 1,
                ..req()
            })
            .is_err()
        );
        assert!(
            check(InventoryRequest {
                ip: Ipv4Addr::new(10, 0, 0, 2),
                ..req()
            })
            .is_err()
        );
        assert!(
            check(InventoryRequest {
                mode: Mode::Quick,
                ..req()
            })
            .is_err()
        );
        assert!(
            check(InventoryRequest {
                approved: false,
                ..req()
            })
            .is_err()
        );
        assert!(
            check(InventoryRequest {
                host: "outside.example".into(),
                ..req()
            })
            .is_err()
        );
        assert!(engine.inventory_task(req(), None).is_err());
        let slot = check(req()).unwrap();
        assert!(check(req()).is_err());
        drop(slot);
        assert!(
            check(InventoryRequest {
                ip: nic().ip,
                host: String::new(),
                ..req()
            })
            .is_ok()
        );
    }

    #[test]
    fn report_retains_only_latest_evidence_and_only_for_its_job() {
        let engine = Engine::default();
        let id = engine.preview(nic(), "10.0.0.1", Mode::Quick).unwrap().id;
        engine
            .run(id, true, &[nic()], |_, _| Outcome::NoResponse)
            .unwrap();
        wait(&engine, id, |v| v.phase == Phase::Finished);
        let request = || InventoryRequest {
            id,
            ip: Ipv4Addr::new(10, 0, 0, 1),
            mode: Mode::Security,
            host: "pc.lab.test".into(),
            approved: true,
            transport: Transport::WinRmKerberos,
        };
        let task = engine.inventory_task(request(), Some("lab.test")).unwrap();
        assert!(engine.report(id).is_err());
        let report = Report {
            mode: Mode::Security,
            remote: true,
            provider: crate::inventory::provider::WINRM_PROVIDER,
            rule: "test",
            installation: "inconclusive",
            inventory: Status::Partial,
            name: "LAB".into(),
            os: "Windows".into(),
            manufacturer: String::new(),
            model: String::new(),
            versions: vec![],
            products: vec![],
            contradiction: false,
            service_states: vec![],
            sources: vec![
                crate::inventory::Source {
                    antivirus: false,
                    name: "Other",
                    group: "software",
                    at: 10,
                    status: Status::Success,
                    detail: vec!["Unrelated".into()],
                },
                crate::inventory::Source {
                    antivirus: true,
                    name: "test",
                    group: "security",
                    at: 10,
                    status: Status::Success,
                    detail: vec!["Lab AV".into(), "Lab AV".into()],
                },
            ],
        };
        task.record(11, Ok(&report));
        drop(task);
        let data = engine.report(id).unwrap();
        let current = data.hosts[0].inventory.as_ref().unwrap();
        assert_eq!(current.registered, ["Lab AV"]);
        assert_eq!(current.at, 11);
        assert_eq!(current.antivirus, Status::Success);
        assert_eq!(data.no_response, 1);
        let second = engine.inventory_task(request(), Some("lab.test")).unwrap();
        second.record(20, Err(Status::Timeout));
        drop(second);
        let changed = engine.report(id).unwrap();
        let failed = changed.hosts[0].inventory.as_ref().unwrap();
        assert_eq!(failed.status, Status::Timeout);
        assert!(failed.registered.is_empty() && failed.name.is_empty());
        assert!(engine.inventory_task(request(), None).is_err());
        assert_eq!(
            engine.report(id).unwrap().hosts[0]
                .inventory
                .as_ref()
                .unwrap()
                .status,
            Status::IdentityMismatch
        );
        let next = engine.preview(nic(), "10.0.0.1", Mode::Quick).unwrap().id;
        engine
            .run(next, true, &[nic()], |_, _| Outcome::NoResponse)
            .unwrap();
        wait(&engine, next, |v| v.phase == Phase::Finished);
        assert!(engine.report(id).is_err());
        assert!(engine.report(next).unwrap().hosts[0].inventory.is_none());
    }

    #[test]
    fn diagnostic_slot_is_held_by_worker() {
        let engine = Engine::default();
        let slot = engine.diagnostic().unwrap();
        assert!(engine.diagnostic().is_err());
        assert!(engine.preview(nic(), "10.0.0.2", Mode::Quick).is_err());
        drop(slot);
        assert!(engine.diagnostic().is_ok());
    }
    #[test]
    fn pause_resume_cancel_and_drain() {
        let engine = Engine::default();
        let id = engine
            .preview(nic(), "10.0.0.0/24", Mode::Quick)
            .unwrap()
            .id;
        let gate = Arc::new(Mutex::new(()));
        let lock = gate.lock().unwrap();
        let access = gate.clone();
        engine
            .run(id, true, &[nic()], move |_, _| {
                drop(access.lock().unwrap());
                Outcome::NoResponse
            })
            .unwrap();
        wait(&engine, id, |v| v.in_flight >= 1);
        engine.control(id, Action::Pause).unwrap();
        let paused = engine.snapshot(id).unwrap();
        thread::sleep(INTERVAL * 3);
        assert_eq!(engine.snapshot(id).unwrap().in_flight, paused.in_flight);
        engine.control(id, Action::Resume).unwrap();
        wait(&engine, id, |v| v.in_flight > paused.in_flight);
        engine.control(id, Action::Cancel).unwrap();
        let cancelling = engine.snapshot(id).unwrap();
        assert_eq!(cancelling.phase, Phase::Cancelling);
        assert!(engine.report(id).is_err());
        assert!(engine.diagnostic().is_err());
        drop(lock);
        let end = wait(&engine, id, |v| v.phase == Phase::Cancelled);
        assert_eq!(end.rows.len(), cancelling.in_flight);
        assert_eq!(engine.report(id).unwrap().no_response, end.rows.len());
        assert_eq!(end.in_flight, 0);
        assert!(end.sequence > cancelling.sequence);
    }
    #[test]
    fn executive_counts_come_only_from_the_current_job() {
        let engine = Engine::default();
        let id = engine
            .preview(nic(), "10.0.0.1-10.0.0.3", Mode::Quick)
            .unwrap()
            .id;
        engine
            .run(id, true, &[nic()], |_, ip| match ip.octets()[3] {
                1 => Outcome::Observed {
                    latency: 3,
                    mac: None,
                },
                2 => Outcome::NoResponse,
                _ => Outcome::Error { reason: "test" },
            })
            .unwrap();
        wait(&engine, id, |v| v.phase == Phase::Finished);
        let data = engine.report(id).unwrap();
        assert_eq!(
            (data.targets, data.observed, data.no_response, data.errors),
            (3, 1, 1, 1)
        );
        assert!(engine.report(id + 1).is_err());
    }

    #[test]
    fn concurrency_and_spacing_are_bounded() {
        let engine = Engine::default();
        let id = engine
            .preview(nic(), "10.0.0.1-10.0.0.12", Mode::Quick)
            .unwrap()
            .id;
        let active = AtomicUsize::new(0);
        let peak = Arc::new(AtomicUsize::new(0));
        let high = peak.clone();
        let start = Instant::now();
        engine
            .run(id, true, &[nic()], move |_, _| {
                high.fetch_max(active.fetch_add(1, Ordering::SeqCst) + 1, Ordering::SeqCst);
                thread::sleep(INTERVAL * 9);
                active.fetch_sub(1, Ordering::SeqCst);
                Outcome::NoResponse
            })
            .unwrap();
        let end = wait(&engine, id, |v| v.phase == Phase::Finished);
        assert_eq!(end.rows.len(), 12);
        assert!(peak.load(Ordering::SeqCst) <= WORKERS);
        assert!(start.elapsed() >= INTERVAL * 11);
    }
}
