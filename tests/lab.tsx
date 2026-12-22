import { createRoot } from "react-dom/client";
import { App } from "../src/App";
import type { Gateway, Network, Row, Snapshot, Diagnostic, InventoryMode, Preview } from "../src/model";

// Imported only from tests/lab.html under Vite. No production IPC.
const nic: Network = { name: "Ethernet de laboratorio", index: 1, ip: "10.0.0.5", prefix: 16 };
const rows: Row[] = Array.from({ length: 1024 }, (_, i) => ({
  ip: `10.0.${Math.floor((i + 1) / 256)}.${(i + 1) % 256}`,
  hint: i % 4 === 0 ? `PC-LAB-${i + 1}` : null,
  at: 1797710400000 + i * 100,
  result:
    i % 11 === 3
      ? { state: "error", reason: "Error sintético" }
      : i % 5 === 1
        ? { state: "noResponse" }
        : {
            state: "observed",
            latency: i % 13,
            mac:
              i % 7 === 2
                ? null
                : `02:00:00:00:${Math.floor(i / 256)
                    .toString(16)
                    .padStart(2, "0")}:${(i % 256).toString(16).padStart(2, "0")}`.toUpperCase(),
          },
}));
let snapshot: Snapshot = { id: 0, sequence: 0, phase: "running", inFlight: 0, elapsedMs: 0, rows: [] };
let pending: Preview;
let targets: Row[] = [];
function fixture(mode: InventoryMode, remote: boolean): Diagnostic {
  const at = 1797710400000;
  const report: Diagnostic["report"] = {
    mode,
    remote,
    rule: "sintética",
    name: remote ? "PC-LAB-1" : "PC-LAB-5",
    os: "Windows 11 Pro",
    manufacturer: "Laboratorio",
    model: "VM sintética",
    products: ["Cortex XDR Agent · Ejemplo"],
    versions: ["Demo"],
    serviceStates: ["Detenido"],
    inventory: "partial",
    installation: "inconclusive",
    sources: [
      {
        group: "general",
        at,
        name: "Equipo · Windows",
        status: "success",
        detail:
          mode === "full"
            ? ["Estación sintética · LAB · VM", "Memoria física · 8.0 GiB"]
            : ["Estación sintética · LAB · VM"],
      },
      {
        group: "general",
        at,
        name: "Sistema operativo",
        status: "success",
        detail: ["Windows 11 Pro · Ejemplo de laboratorio"],
      },
      {
        group: "security",
        at,
        antivirus: true,
        name: "Antivirus · Security Center",
        status: remote ? "unsupported" : "success",
        detail: remote ? [] : ["Antivirus de laboratorio"],
      },
      {
        group: "security",
        at,
        name: "Servicios candidatos",
        status: "success",
        detail: ["Traps · Ejemplo · Detenido"],
      },
    ],
  };
  if (mode === "full")
    report.sources.push(
      {
        group: "hardware",
        at,
        name: "Procesador",
        status: "success",
        detail: ["CPU sintética · 4 núcleos"],
      },
      {
        group: "hardware",
        at,
        name: "Discos locales",
        status: "success",
        detail: ["C · 200 GiB en total · 90 GiB libres"],
      },
      {
        group: "software",
        at,
        name: "Programas Win32",
        status: "success",
        detail: Array.from({ length: 25 }, (_, i) => `Programa de ejemplo ${i}`),
      },
      {
        group: "services",
        at,
        name: "Servicios de Windows",
        status: "success",
        detail: ["Servicio de laboratorio · Detenido"],
      },
      {
        group: "patches",
        at,
        name: "Actualizaciones registradas · QFE",
        status: "success",
        detail: ["KB-LAB · Ejemplo"],
      },
    );
  return { at, report };
}
const api: Gateway = {
  saveCard: async () => {
    throw "Laboratorio · solicitud de ficha sin escritura.";
  },
  list: async () => [nic, { name: "Adaptador de prueba", index: 2, ip: "172.16.0.3", prefix: 24 }],
  preview: async (_, spec, mode) => {
    const ips =
      spec === "10.0.0.0/24" || spec === "10.0.0.1-10.0.0.254"
        ? rows.slice(0, 254).map((r) => r.ip)
        : spec === "10.0.0.1-10.0.4.0"
          ? rows.map((r) => r.ip)
          : spec === "10.0.0.1-10.0.0.10"
            ? rows.slice(0, 10).map((r) => r.ip)
            : spec.split(",");
    if (ips.some((ip) => !rows.some((r) => r.ip === ip)))
      throw "Para esta prueba usa 10.0.0.1-10.0.4.0 o una IP de ese intervalo.";
    pending = { interface: nic, mode, targets: ips, id: snapshot.id + 1 };
    return pending;
  },
  start: async (id, approved) => {
    if (!approved) throw "Falta confirmación.";
    targets = rows.filter((row) => pending.targets.includes(row.ip));
    if (targets.length === 254) {
      targets = targets.map((row, i) => ({
        ...row,
        hint: i < 23 ? `LAB-${i + 1}` : null,
        result: i < 23 ? { state: "observed", latency: i % 8, mac: null } : { state: "noResponse" },
      }));
    }
    snapshot = { id, sequence: 1, phase: "running", inFlight: 4, elapsedMs: 0, rows: [] };
    return snapshot;
  },
  update: async (_, action) => {
    snapshot = {
      ...snapshot,
      sequence: snapshot.sequence + 1,
      phase: action === "pause" ? "paused" : action === "resume" ? "running" : "cancelled",
      inFlight: 0,
    };
    return snapshot;
  },
  snapshot: async () => {
    const offset = snapshot.rows.length + (snapshot.phase === "running" ? 16 : 0);
    snapshot = {
      ...snapshot,
      sequence: snapshot.sequence + 1,
      elapsedMs: snapshot.elapsedMs + 300,
      rows: targets.slice(0, offset),
    };
    if (offset >= targets.length) snapshot = { ...snapshot, phase: "finished", inFlight: 0 };
    return snapshot;
  },
  exportReport: async (id, format, edition) => {
    if (id !== snapshot.id) throw "Escaneo incorrecto";
    throw `Prueba sin escritura · ${edition === "technical" ? "Con anexo técnico" : "Ejecutivo"} · ${format.toUpperCase()}`;
  },
  exportCsv: async (id) => {
    if (id !== snapshot.id) throw "Escaneo incorrecto";
    throw "Prueba sin escritura · CSV tabular";
  },
  inspect: async (mode) => fixture(mode, false),
  verify: async (id, target) => {
    if (snapshot.id !== id || !snapshot.rows.some((r) => r.ip === target.ip)) throw "Fila no válida.";
    if (target.ip !== nic.ip && target.host !== "pc.lab.test")
      throw "Para las pruebas sintéticas usa pc.lab.test.";
    return fixture(target.mode, target.ip !== nic.ip);
  },
};
const root = document.getElementById("root");
if (root) createRoot(root).render(<App api={api} />);
