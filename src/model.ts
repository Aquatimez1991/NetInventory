export interface Network {
  index: number;
  ip: string;
  prefix: number;
  name: string;
}
export interface Preview {
  id: number;
  interface: Network;
  targets: string[];
}
export type Result =
  | { state: "observed"; latency: number; mac: string | null }
  | { state: "noResponse" }
  | { state: "error"; reason: string };
export type Row = { ip: string; at: number; result: Result };
export interface Snapshot {
  id: number;
  sequence: number;
  phase: "running" | "paused" | "cancelling" | "cancelled" | "finished";
  inFlight: number;
  elapsedMs: number;
  rows: Row[];
}
export type Scan = { preview: Preview; snapshot: Snapshot };
export type Action = "pause" | "resume" | "cancel";
export const sourceLabels = {
  success: "Lectura completa",
  partial: "Lectura parcial",
  accessDenied: "Acceso denegado",
  authFailed: "Fallo de autenticación",
  timeout: "Tiempo agotado",
  unreachable: "Inaccesible",
  unsupported: "No compatible",
  error: "Error de lectura",
};
type Status = keyof typeof sourceLabels;
export type Diagnostic = {
  at: number;
  report: {
    rule: string;
    installation: "inconclusive";
    inventory: Status;
    sources: { name: string; status: Status; detail: string[] }[];
  };
};
export interface Gateway {
  exportReport: (id: number, format: "pdf" | "docx") => Promise<boolean>;
  list: () => Promise<Network[]>;
  preview: (nic: Network, spec: string) => Promise<Preview>;
  start: (id: number, approved: boolean) => Promise<Snapshot>;
  update: (id: number, action: Action) => Promise<Snapshot>;
  snapshot: (id: number) => Promise<Snapshot>;
  inspect: () => Promise<Diagnostic>;
}
export const labels = {
  all: "Todas",
  observed: "Observadas",
  noResponse: "Sin respuesta",
  error: "Errores",
};
export const phases = {
  running: "Explorando",
  paused: "En pausa",
  cancelling: "Cancelando",
  cancelled: "Cancelado",
  finished: "Finalizado",
};
export type Filter = keyof typeof labels;
export type Sort = "ip" | "latency" | "at";
export function accept(current: Scan | null, next: Snapshot): Scan | null {
  if (!current || next.id !== current.preview.id || next.sequence <= current.snapshot.sequence)
    return current;
  return { ...current, snapshot: next };
}
export function active(s?: Snapshot) {
  return !!s && s.phase !== "finished" && s.phase !== "cancelled";
}
export function totals(rows: Row[]) {
  const counts = { all: rows.length, observed: 0, noResponse: 0, error: 0 };
  for (const row of rows) counts[row.result.state]++;
  return counts;
}
function numeric(ip: string) {
  return ip.split(".").reduce((n, b) => n * 256 + Number(b), 0);
}
export function visible(rows: Row[], filter: Filter, query: string, sort: Sort, ascending: boolean) {
  const q = query.trim().toLowerCase();
  return rows
    .filter(
      ({ ip, result }) =>
        (filter === "all" || result.state === filter) &&
        (ip.includes(q) || (result.state === "observed" && result.mac?.toLowerCase().includes(q))),
    )
    .sort((a, b) => {
      let diff = numeric(a.ip) - numeric(b.ip);
      if (sort === "at") diff = a.at - b.at;
      if (sort === "latency") {
        const left = a.result.state === "observed" ? a.result.latency : null;
        const right = b.result.state === "observed" ? b.result.latency : null;
        if (left === null || right === null) return Number(left === null) - Number(right === null);
        diff = left - right;
      }
      return ascending ? diff : -diff;
    });
}
export function duration(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return [Math.floor(seconds / 60), seconds % 60].map((part) => String(part).padStart(2, "0")).join(":");
}
export function timestamp(ms: number) {
  return new Date(ms).toLocaleString("es-PE", {
    dateStyle: "short",
    timeStyle: "medium",
    hour12: false,
  });
}
export function failure(error: unknown) {
  return typeof error === "string" && !error.startsWith("invalid args")
    ? error
    : "No se pudo completar la operación. Vuelve a intentarlo.";
}

// Convenience only. Rust independently validates every address at preview time.
export function subnet(nic: Network) {
  const mask = nic.prefix === 0 ? 0 : 0xffffffff << (32 - nic.prefix);
  const base = numeric(nic.ip) & mask;
  return `${[24, 16, 8, 0].map((shift) => (base >>> shift) & 255).join(".")}/${nic.prefix}`;
}
