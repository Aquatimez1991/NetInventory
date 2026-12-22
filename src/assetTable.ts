import { type CoverageRow, validText, readBatch } from "./coverageModel.ts";
import { privateIp } from "./segment.ts";

const extendedFields = new Map([
  ["model", "Modelo"],
  ["cpu", "Procesador"],
  ["ram", "RAM"],
  ["disks", "Discos"],
  ["software", "Programas"],
  ["services", "Servicios"],
  ["patches", "Actualizaciones"],
]);

const headers = new Map([
  ["ip", "ip"],
  ["dirección ip", "ip"],
  ["ip address", "ip"],
  ["ipv4", "ip"],
  ["nombre", "name"],
  ["name", "name"],
  ["equipo", "name"],
  ["hostname", "name"],
  ["estado", "state"],
  ["status", "state"],
  ["fabricante", "vendor"],
  ["manufacturer", "vendor"],
  ["dirección mac", "mac"],
  ["mac address", "mac"],
  ["mac", "mac"],
  ["so", "os"],
  ["sistema operativo", "os"],
  ["os", "os"],
  ["productos registrados", "products"],
  ["antivirus registrados", "products"],
  ["producto de seguridad", "securityProducts"],
  ["security product", "securityProducts"],
  ["versión", "versions"],
  ["version", "versions"],
  ["estado del servicio", "serviceStates"],
  ["estado servicio", "serviceStates"],
  ["service state", "serviceStates"],
  ["estado consulta", "queryStatus"],
  ["estado de consulta", "queryStatus"],
  ["query status", "queryStatus"],
  ["fecha", "at"],
  ["fuente", "source"],
]);
for (const [key, label] of extendedFields) headers.set(label.toLowerCase(), key);

// One physical line per record. Do not evaluate spreadsheet expressions.
function cells(line: string, separator: string, number: number) {
  const invalid = new Error(`Fila ${number} · Comprueba las comillas y el número de columnas.`);
  const values: string[] = [];
  let value = "";
  let quoted = false;
  let closed = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted) {
      if (char !== '"') value += char;
      else if (line[i + 1] === '"') {
        value += char;
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (char === separator) {
      if (values.length >= 63) throw invalid;
      values.push(value.trim());
      value = "";
      closed = false;
    } else if (closed) throw invalid;
    else if (char !== '"') value += char;
    else if (!value) quoted = true;
    else throw invalid;
  }
  if (quoted) throw invalid;
  values.push(value.trim());
  return values;
}

function parseDate(text: string, now: number) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(text)) return null;
  const at = Date.parse(text);
  return at > 0 && at <= now && new Date(at).toISOString() === `${text.slice(0, -1)}.000Z` ? at : null;
}

export function parseTable(text: string, now = Date.now()): CoverageRow[] {
  const lines = text
    .replace(/^\uFEFF/, "")
    .replace(/(?:\r\n?|\n)$/, "")
    .split(/\r\n?|\n/, 1026);
  if (lines.length < 2 || lines.length > 1025)
    throw new Error("La tabla debe incluir encabezados y entre 1 y 1024 filas.");
  const separator = lines[0].includes("\t") ? "\t" : lines[0].includes(";") ? ";" : ",";
  const keys = cells(lines[0], separator, 1).map((v) => headers.get(v.toLowerCase()));
  const known = keys.filter(Boolean);
  if (!keys.includes("ip") || !keys.includes("name") || known.length !== new Set(known).size)
    throw new Error("Incluye IP y Nombre o Equipo. Evita columnas repetidas.");
  const seen = new Set<string>();
  return lines.slice(1).map((line, i) => {
    const row = cells(line, separator, i + 2);
    const error = (reason: string) => new Error(`Fila ${i + 2} · ${reason}`);
    if (row.length !== keys.length)
      throw error("El número de columnas no coincide con los encabezados.");
    const get = (key: string) => row[keys.indexOf(key)] ?? "";
    const ip = get("ip");
    if (!privateIp(ip)) throw error("Se requiere una dirección IPv4 privada.");
    if (seen.has(ip)) throw error("IP repetida. Se admite una observación por IP en la tabla.");
    seen.add(ip);
    for (const key of known) {
      if (key && get(key) && !validText(get(key), key === "products" ? 2048 : 256))
        throw error("El campo contiene caracteres no permitidos o supera el límite.");
    }
    const at = parseDate(get("at"), now);
    if (get("at") && !at)
      throw error("Usa una fecha UTC válida y no futura, como 2025-01-01T12:00:00Z.");
    const products = get("products")
      ? [
          ...new Set(
            get("products")
              .split("|")
              .map((p) => p.trim()),
          ),
        ]
      : [];
    if (
      products.length &&
      (!at ||
        !get("source") ||
        products.length > 64 ||
        products.some(
          (p) =>
            !validText(p) ||
            !/\p{L}/u.test(p) ||
            /^(?:s[ií]|no|n\/a|ninguno|sin (?:datos|antivirus|registros)|no detectado|desconocido)$/i.test(
              p,
            ),
        ))
    )
      throw error(
        "Los productos exigen nombres separados por |, Fuente y Fecha UTC. Deja la celda vacía si faltan datos.",
      );
    const details = [
      ["Estado declarado", get("state")],
      ["Fabricante", get("vendor")],
      ["MAC", get("mac")],
      ["Sistema", get("os")],
    ]
      .filter(([, v]) => v)
      .map(([label, value]) => `${label} · ${value}`);
    const splitPipe = (value: string) =>
      value
        ? [
            ...new Set(
              value
                .split("|")
                .map((item) => item.trim())
                .filter(Boolean),
            ),
          ]
        : [];
    const securityProducts = splitPipe(get("securityProducts"));
    const versions = splitPipe(get("versions"));
    const serviceStates = splitPipe(get("serviceStates"));
    const queryStatus = get("queryStatus");
    if ((securityProducts.length || versions.length || serviceStates.length) && (!at || !get("source")))
      throw error(
        "Los datos de producto de seguridad, versión o servicio requieren Fuente y Fecha UTC.",
      );
    const extended = Array.from(extendedFields, ([key, label]) =>
      get(key) ? `${label} · ${get(key)}` : "",
    ).filter(Boolean);
    if (extended.length && (!at || !get("source")))
      throw error("El inventario ampliado requiere Fuente y Fecha UTC.");
    return {
      device: get("name") || "—",
      ip,
      at,
      source: get("source") || "Tabla importada",
      cortex: "unknown",
      antivirus: products.length ? "registered" : "unknown",
      products,
      evidence: details.join(" · ") || "Sin detalles adicionales en la tabla.",
      extended,
      complete: false,
      queryStatus: queryStatus || "Declarado por archivo",
      securityProducts,
      versions,
      serviceStates,
    };
  });
}

export async function readInventory(files: File[]) {
  const table = files.some((file) => /\.(csv|tsv)$/i.test(file.name));
  if (table && files.length !== 1) throw new Error("Elige una sola tabla o un lote de fichas JSON.");
  return table ? readTable(files[0]) : readBatch(files);
}

export async function readTable(file: File) {
  if (file.size > 8 * 1024 * 1024) throw new Error("La tabla supera 8 MiB.");
  let text: string;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe;
    text = new TextDecoder(utf16 ? "utf-16le" : "utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("Guarda la tabla en UTF-8 o UTF-16 LE con marca de orden de bytes.");
  }
  return parseTable(text);
}
