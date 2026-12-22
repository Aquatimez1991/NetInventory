import { numeric } from "./segment.ts";
import type { CoverageRow } from "./coverageModel.ts";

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

// The only follow-up allowed by segment confirmation is this workstation, when in scope.
export function localReading(preview: Preview): Target | null {
  const { mode, interface: nic, targets } = preview;
  return mode !== "quick" && targets.includes(nic.ip) ? { ip: nic.ip, host: "", mode } : null;
}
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
    contradiction?: boolean;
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
  exportCsv: (id: number) => Promise<boolean>;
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
  observed: "Con respuesta",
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
  | "antivirus"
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
export function inventoryTotals(rows: Row[]) {
  const counts = { complete: 0, partial: 0, failed: 0, pending: 0, unchecked: 0 };
  for (const row of rows) {
    const state = row.diagnostic?.report.inventory;
    if (row.pending) counts.pending++;
    else if (row.issue) counts.failed++;
    else if (state === "success") counts.complete++;
    else if (state === "partial") counts.partial++;
    else if (state && state !== "notAttempted") counts.failed++;
    else counts.unchecked++;
  }
  return counts;
}
export function antivirusReading(row: Row) {
  const av =
    row.pending || row.issue ? undefined : row.diagnostic?.report.sources?.find((s) => s.antivirus);
  const products =
    av && (av.status === "success" || av.status === "partial")
      ? [...new Set(av.detail.map((p) => p.trim()).filter(Boolean))]
      : [];
  return { status: av?.status ?? "notAttempted", products };
}
export function hasEvidence(row: Row) {
  const r = row.diagnostic?.report;
  return !!r && (r.products.length > 0 || r.serviceStates.length > 0);
}
export function matches(row: Row, filter: Filter): boolean {
  switch (filter) {
    case "all":
      return true;
    case "checked":
      return (
        !row.pending &&
        (!!row.issue || (!!row.diagnostic && row.diagnostic.report.inventory !== "notAttempted"))
      );
    case "incomplete":
      return !!row.issue || (!!row.diagnostic && row.diagnostic.report.inventory !== "success");
    case "indications":
      return hasEvidence(row);
    case "unchecked":
      return !row.pending && !matches(row, "checked");
    default:
      return row.result.state === filter;
  }
}
export function fields(row: Row) {
  const r = row.diagnostic?.report;
  const av = antivirusReading(row);
  return {
    antivirus: av.products.length
      ? av.products.join(", ") + (av.status === "partial" ? " · parcial" : "")
      : av.status === "success"
        ? "Sin registros"
        : row.pending
          ? "Consultando…"
          : row.issue || r
            ? "Sin datos"
            : "Sin consultar",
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
    cortex: r
      ? r.contradiction
        ? "Contradictorio"
        : hasEvidence(row)
          ? "Con indicios"
          : "No concluyente"
      : "Sin verificar",
  };
}

// Explicit FQDN references from imported TI batches only. Never derives targets
// from ICMP responses, ARP neighbors or local DNS cache hints.
export function isFqdnCandidate(value: string): boolean {
  const name = value.trim();
  if (!name || name.length > 253 || !name.includes(".")) return false;
  const labels = name.split(".");
  if (
    labels.some(
      (label) =>
        !label ||
        label.length > 63 ||
        label.startsWith("-") ||
        label.endsWith("-") ||
        !/^[A-Za-z0-9-]+$/.test(label),
    )
  )
    return false;
  const host = labels[0];
  return host.toLowerCase() !== "localhost" && /[A-Za-z]/.test(host);
}

export function eligibleBatchTargets(
  scan: Scan | null,
  files: CoverageRow[],
  mode: InventoryMode,
): { targets: Target[]; ambiguous: string[] } {
  if (!scan || !files.length) return { targets: [], ambiguous: [] };
  const scanned = new Set(scan.snapshot.rows.map((row) => row.ip));
  const localIp = scan.preview.interface.ip;
  const namesByIp = new Map<string, Set<string>>();
  for (const record of files) {
    if (!record.ip || record.ip === localIp || !scanned.has(record.ip)) continue;
    if (!isFqdnCandidate(record.device)) continue;
    const normalized = record.device.trim();
    const set = namesByIp.get(record.ip) ?? new Set<string>();
    set.add(normalized.toLowerCase());
    namesByIp.set(record.ip, set);
  }
  const targets: Target[] = [];
  const ambiguous: string[] = [];
  const ordered = [...namesByIp.keys()].sort((a, b) => numeric(a) - numeric(b));
  for (const ip of ordered) {
    const set = namesByIp.get(ip);
    if (!set || set.size !== 1) {
      ambiguous.push(ip);
      continue;
    }
    const host = files.find((r) => r.ip === ip && isFqdnCandidate(r.device))?.device.trim() ?? "";
    if (host) targets.push({ ip, host, mode });
  }
  return { targets, ambiguous };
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
export function visible(
  rows: Row[],
  filter: Filter,
  query: string,
  sort: Sort,
  ascending: boolean,
  references?: ReadonlyMap<string, CoverageRow[]>,
) {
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
        ...(references
          ?.get(row.ip)
          ?.flatMap((entry) => [entry.device, entry.source, ...entry.products]) ?? []),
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
