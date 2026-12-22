import { sourceLabels, hasEvidence, antivirusReading, type Row, type Preview } from "./model.ts";
import { privateIp } from "./segment.ts";

export const avNames = {
  registered: "Con producto",
  notDetected: "No detectado · TI",
  empty: "Sin registros",
  unknown: "Sin datos suficientes",
  unchecked: "Sin consultar",
};
export const cortexNames = {
  installed: "Instalado · TI",
  notDetected: "No detectado · TI",
  indications: "Con indicios",
  unknown: "No concluyente",
  unchecked: "Sin consultar",
};
type Av = keyof typeof avNames;
type Cortex = keyof typeof cortexNames;
export interface CoverageRow {
  device: string;
  ip: string | null;
  at: number | null;
  source: string;
  cortex: Cortex;
  antivirus: Av;
  products: string[];
  evidence: string;
  complete: boolean;
  extended?: string[];
  queryStatus?: string;
  securityProducts?: string[];
  versions?: string[];
  serviceStates?: string[];
  contradiction?: boolean;
}

// File entries are untrusted observations, never an identity or a Windows query target.
export function fileReferences(preview: Preview, files: CoverageRow[]) {
  const byAddress = new Map<string, CoverageRow[]>();
  if (preview.mode === "quick" || !files.length) return byAddress;
  const scope = new Set(preview.targets);
  for (const row of files) {
    if (!row.ip || !scope.has(row.ip)) continue;
    const group = byAddress.get(row.ip) ?? [];
    group.push(preview.mode === "full" ? row : { ...row, extended: undefined });
    byAddress.set(row.ip, group);
  }
  return byAddress;
}

export function fromScan(row: Row): CoverageRow {
  const read = row.pending || row.issue ? undefined : row.diagnostic;
  const report = read?.report;
  const { status, products } = antivirusReading(row);
  const waiting = !read && !row.pending && !row.issue;
  const info = report
    ? [
        sourceLabels[report.inventory],
        `Security Center · ${sourceLabels[status]}`,
        ...report.products,
        ...report.versions,
        ...report.serviceStates,
      ].join(" · ")
    : row.pending
      ? "En curso"
      : row.issue || "Sin inventario";
  const queryStatus = row.pending
    ? "Consultando…"
    : row.issue
      ? row.issue
      : report
        ? sourceLabels[report.inventory]
        : "Sin consultar";
  return {
    device: report?.name || (row.hint ? `${row.hint} (caché)` : "—"),
    ip: row.ip,
    at: read?.at ?? null,
    source: report ? (report.remote ? "Windows remoto" : "Windows local") : "Escaneo",
    cortex: waiting ? "unchecked" : report && hasEvidence(row) ? "indications" : "unknown",
    antivirus: waiting
      ? "unchecked"
      : products.length
        ? "registered"
        : status === "success"
          ? "empty"
          : "unknown",
    products,
    evidence: report?.contradiction ? `${info} · Evidencias contradictorias` : info,
    complete: false,
    queryStatus,
    securityProducts: report?.products ?? [],
    versions: report?.versions ?? [],
    serviceStates: report?.serviceStates ?? [],
    contradiction: !!report?.contradiction,
  };
}

export const filters = {
  all: "Todas las fichas",
  missing: "Sin Cortex o sin antivirus · TI",
  noCortex: "Sin Cortex · TI",
  noAv: "Sin antivirus · TI",
  products: "Con antivirus registrado",
  empty: "Sin registros de antivirus",
  indications: "Con indicios de Cortex",
  installed: "Cortex instalado · TI",
  unknown: "Antivirus sin datos suficientes",
  unchecked: "Sin consultar",
};
export type CoverageFilter = keyof typeof filters;
export function scopeMatches(batch: CoverageRow[], targets: string[]) {
  const ips = new Set(targets);
  const rows = batch.filter((r) => r.ip !== null && ips.has(r.ip));
  return { rows, count: new Set(rows.map((r) => r.ip)).size };
}

export function matchesCoverage(row: CoverageRow, filter: CoverageFilter) {
  switch (filter) {
    case "all":
      return true;
    case "missing":
      return row.cortex === "notDetected" || row.antivirus === "notDetected";
    case "noCortex":
      return row.cortex === "notDetected";
    case "noAv":
      return row.antivirus === "notDetected";
    case "products":
      return row.antivirus === "registered";
    case "empty":
      return row.antivirus === "empty";
    case "indications":
      return row.cortex === "indications";
    case "installed":
      return row.cortex === "installed";
    case "unknown":
      return row.antivirus === "unknown";
    case "unchecked":
      return row.antivirus === "unchecked";
  }
}
export function filterCoverage(rows: CoverageRow[], filter: CoverageFilter, query: string) {
  const q = query.toLowerCase().trim();
  return rows.filter(
    (r) =>
      matchesCoverage(r, filter) &&
      (!q ||
        [
          r.device,
          r.ip,
          r.source,
          r.queryStatus,
          ...r.products,
          ...(r.securityProducts ?? []),
          ...(r.versions ?? []),
          ...(r.serviceStates ?? []),
        ].some((value) => value?.toLowerCase().includes(q))),
  );
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function validText(value: unknown, max = 256): value is string {
  return (
    typeof value === "string" &&
    !!value.trim() &&
    value.length <= max &&
    !/[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029]/u.test(value)
  );
}

function parseRow(value: unknown, now: number): CoverageRow | null {
  if (!object(value) || Object.keys(value).length !== 9) return null;
  const { device, ip, at, source, cortex, antivirus, products, evidence, complete } = value;
  if (
    !validText(device) ||
    (ip !== null && !privateIp(ip)) ||
    typeof at !== "number" ||
    !Number.isSafeInteger(at) ||
    at < 1 ||
    at > now ||
    !validText(source) ||
    !validText(evidence, 512) ||
    typeof complete !== "boolean" ||
    !Array.isArray(products) ||
    products.length > 64 ||
    !products.every((p: unknown) => validText(p)) ||
    !(
      cortex === "installed" ||
      cortex === "notDetected" ||
      cortex === "indications" ||
      cortex === "unknown"
    ) ||
    !(
      antivirus === "registered" ||
      antivirus === "notDetected" ||
      antivirus === "empty" ||
      antivirus === "unknown"
    ) ||
    (antivirus === "registered") !== products.length > 0 ||
    (!complete && (cortex === "installed" || cortex === "notDetected" || antivirus === "notDetected"))
  )
    return null;
  return {
    device: device.trim(),
    ip,
    at,
    source: source.trim(),
    cortex,
    antivirus,
    complete,
    products: [...new Set(products.map((p: string) => p.trim()))],
    evidence: evidence.trim(),
  };
}

// No import becomes a scan, target, command, historical identity or verified local reading.
export async function readBatch(files: Pick<File, "size" | "text">[], now = Date.now()) {
  if (
    !files.length ||
    files.length > 1024 ||
    files.reduce((sum, f) => sum + f.size, 0) > 8 * 1024 * 1024
  )
    throw new Error("Selecciona hasta 1024 fichas y 8 MiB por lote.");
  const batch: CoverageRow[] = [];
  const seen = new Set<string>();
  for (const [i, file] of files.entries()) {
    let data: unknown;
    const fileLabel = `Archivo ${i + 1}`;
    try {
      data = JSON.parse(await file.text());
    } catch {
      throw new Error(`${fileLabel} · No se pudo leer el JSON.`);
    }
    if (
      !object(data) ||
      Object.keys(data).length !== 2 ||
      data.format !== "netinventory.coverage/1" ||
      !Array.isArray(data.records) ||
      !data.records.length
    )
      throw new Error(`${fileLabel} · Se requiere una ficha de cobertura v1 con registros.`);
    if (data.records.length + batch.length > 1024) throw new Error("El lote supera las 1024 fichas.");
    for (const [j, value] of data.records.entries()) {
      const item = `${fileLabel}, fila ${j + 1}`;
      const row = parseRow(value, now);
      if (!row)
        throw new Error(
          `${item} · Campos inválidos, fecha futura o dictamen sin verificación completa.`,
        );
      const key = JSON.stringify([row.device.toLowerCase(), row.ip, row.source.toLowerCase(), row.at]);
      if (seen.has(key)) throw new Error(`${item} · Ficha repetida o contradictoria.`);
      seen.add(key);
      batch.push(row);
    }
  }
  return batch;
}
