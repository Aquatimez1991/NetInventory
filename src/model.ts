export interface Network {
  index: number;
  ip: string;
  prefix: number;
  name: string;
}
export const modes = { quick: "Rápido", security: "Seguridad", full: "Completo" };
export type Mode = keyof typeof modes;
export type InventoryMode = Exclude<Mode, "quick">;
export type Target = { ip: string; host: string; mode: InventoryMode };
export interface Preview {
  mode: Mode;
  id: number;
  interface: Network;
  targets: string[];
}
export type Result =
  | { state: "observed"; latency: number; mac: string | null }
  | { state: "noResponse" }
  | { state: "error"; reason: string };
export type Row = {
  ip: string;
  at: number;
  result: Result;
  hint?: string | null;
  diagnostic?: Diagnostic;
  issue?: string;
  pending?: boolean;
};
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
  identityMismatch: "Identidad sin validar",
  notAttempted: "Sin consultar",
};
type Status = keyof typeof sourceLabels;
export const sections = {
  general: "General",
  security: "Seguridad",
  hardware: "Hardware",
  software: "Software",
  services: "Servicios",
  patches: "Actualizaciones",
  evidence: "Evidencia",
};
export type Section = keyof typeof sections;
export type Diagnostic = {
  at: number;
  report: {
    mode: InventoryMode;
    remote: boolean;
    name: string;
    os: string;
    manufacturer: string;
    model: string;
    products: string[];
    versions: string[];
    serviceStates: string[];
    rule: string;
    installation: "inconclusive";
    inventory: Status;
    sources: {
      group: Section;
      at: number;
      name: string;
      status: Status;
      detail: string[];
      antivirus?: boolean;
    }[];
  };
};
export type Edition = "executive" | "technical";
export interface Gateway {
  saveCard: (at: number) => Promise<boolean>;
  exportReport: (id: number, format: "pdf" | "docx", edition: Edition) => Promise<boolean>;
  list: () => Promise<Network[]>;
  preview: (nic: Network, spec: string, mode: Mode) => Promise<Preview>;
  start: (id: number, approved: boolean) => Promise<Snapshot>;
  update: (id: number, action: Action) => Promise<Snapshot>;
  snapshot: (id: number) => Promise<Snapshot>;
  inspect: (mode: InventoryMode, ip: string | null) => Promise<Diagnostic>;
  verify: (id: number, target: Target) => Promise<Diagnostic>;
}
export const labels = {
  all: "Todas",
  observed: "Observadas",
  noResponse: "Sin respuesta",
  error: "Errores de red",
  checked: "Con consulta",
  incomplete: "Lectura incompleta",
  indications: "Indicios de Cortex",
  unchecked: "Sin consultar",
};
export const phases = {
  running: "Explorando",
  paused: "En pausa",
  cancelling: "Cancelando",
  cancelled: "Cancelado",
  finished: "Finalizado",
};
export type Filter = keyof typeof labels;
export type Sort =
  | "ip"
  | "latency"
  | "at"
  | "name"
  | "os"
  | "manufacturer"
  | "verification"
  | "service"
  | "version"
  | "cortex";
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
export function hasEvidence(row: Row) {
  const r = row.diagnostic?.report;
  return !!r && (r.products.length > 0 || r.serviceStates.length > 0);
}
export function matches(row: Row, filter: Filter) {
  switch (filter) {
    case "all":
      return true;
    case "checked":
      return !!row.diagnostic;
    case "incomplete":
      return !!row.issue || (!!row.diagnostic && row.diagnostic.report.inventory !== "success");
    case "indications":
      return hasEvidence(row);
    case "unchecked":
      return !row.diagnostic && !row.pending && !row.issue;
    default:
      return row.result.state === filter;
  }
}
export function fields(row: Row) {
  const r = row.diagnostic?.report;
  return {
    name: r?.name || row.hint || "",
    os: r?.os || "",
    manufacturer: r?.manufacturer || "",
    version: r?.versions.join(", ") || "",
    service: r?.serviceStates.join(", ") || "",
    verification: row.pending
      ? "Consultando…"
      : row.issue
        ? "Revisar acceso"
        : r
          ? sourceLabels[r.inventory]
          : "Sin consultar",
    cortex: r ? (hasEvidence(row) ? "Con indicios" : "No concluyente") : "Sin verificar",
  };
}
export function applyRead(
  scan: Scan | null,
  id: number,
  ip: string,
  update: Pick<Row, "diagnostic" | "issue" | "pending">,
): Scan | null {
  if (!scan || id !== scan.preview.id || active(scan.snapshot)) return scan;
  return {
    ...scan,
    snapshot: {
      ...scan.snapshot,
      rows: scan.snapshot.rows.map((row) =>
        row.ip === ip
          ? { ...row, diagnostic: undefined, issue: undefined, pending: false, ...update }
          : row,
      ),
    },
  };
}
export function visible(rows: Row[], filter: Filter, query: string, sort: Sort, ascending: boolean) {
  const q = query.trim().toLowerCase();
  return rows
    .filter((row) => {
      if (!matches(row, filter)) return false;
      if (!q) return true;
      const r = row.diagnostic?.report;
      return [
        row.ip,
        row.hint,
        row.result.state === "observed" ? row.result.mac : null,
        ...Object.values(fields(row)),
        r?.model,
        ...(r?.products ?? []),
      ].some((v) => v?.toLowerCase().includes(q));
    })
    .sort((a, b) => {
      let diff = numeric(a.ip) - numeric(b.ip);
      if (sort === "at") diff = (a.diagnostic?.at ?? a.at) - (b.diagnostic?.at ?? b.at);
      if (sort !== "ip" && sort !== "latency" && sort !== "at") {
        const left = fields(a)[sort],
          right = fields(b)[sort];
        if (!left || !right) return Number(!left) - Number(!right);
        diff = left.localeCompare(right, "es", { numeric: true });
      }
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
