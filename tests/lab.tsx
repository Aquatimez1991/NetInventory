import { createRoot } from "react-dom/client";
import { App } from "../src/App";
import type { Gateway, Network, Row, Snapshot } from "../src/model";

// Imported only from tests/lab.html under Vite. No production IPC.
const nic: Network = { name: "Ethernet de laboratorio", index: 1, ip: "10.0.0.5", prefix: 16 };
const rows: Row[] = Array.from({ length: 1024 }, (_, i) => ({
  ip: `10.0.${Math.floor((i + 1) / 256)}.${(i + 1) % 256}`,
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
const api: Gateway = {
  list: async () => [nic],
  preview: async (_, spec) => {
    if (spec !== "10.0.0.1-10.0.4.0") throw "Para esta prueba usa 10.0.0.1-10.0.4.0.";
    return { interface: nic, targets: rows.map((r) => r.ip), id: snapshot.id + 1 };
  },
  start: async (id, approved) => {
    if (!approved) throw "Falta confirmación.";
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
      rows: rows.slice(0, offset),
    };
    if (offset >= rows.length) snapshot = { ...snapshot, phase: "finished", inFlight: 0 };
    return snapshot;
  },
  exportReport: async () => {
    throw "El laboratorio de interfaz no escribe archivos. Usa los ejemplos sintéticos generados por las pruebas Rust.";
  },
  inspect: async () => ({
    at: 1797710400000,
    report: {
      rule: "sintética",
      inventory: "partial",
      installation: "inconclusive",
      sources: [
        { name: "Windows · WMI", status: "success", detail: ["Windows de laboratorio"] },
        { name: "HKLM · 64 bits", status: "accessDenied", detail: [] },
        { name: "Antivirus · Security Center", status: "unsupported", detail: [] },
      ],
    },
  }),
};
const root = document.getElementById("root");
if (root) createRoot(root).render(<App api={api} />);
