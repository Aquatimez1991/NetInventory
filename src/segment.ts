import type { Network } from "./model.ts";

export function privateIp(ip: unknown): ip is string {
  if (typeof ip !== "string") return false;
  const parts = ip.split(".");
  if (parts.length !== 4 || !parts.every((n) => /^(0|[1-9]\d{0,2})$/.test(n) && Number(n) <= 255))
    return false;
  const [a, b] = parts.map(Number);
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

export function numeric(ip: string) {
  return ip.split(".").reduce((n, b) => n * 256 + Number(b), 0);
}

// Previews are sorted and deduplicated in Rust. A rescan can contain gaps.
export function targetLabel(targets: string[]) {
  if (targets.length < 2) return targets[0] ?? "";
  const first = targets[0];
  const last = targets[targets.length - 1];
  if (numeric(last) - numeric(first) + 1 !== targets.length)
    return `Selección de ${targets.length} IP no consecutivas`;
  return `${first} – ${last}`;
}

export interface Segment {
  label: string;
  spec: string;
  first: number;
  last: number;
}

// UI bounds only. Never expand the input here. Rust validates the exact preview independently.
export function parseSegment(input: string): Segment | string {
  const label = input.trim();
  const invalid = "Indica una IPv4 privada, una red CIDR o un intervalo de un solo segmento.";
  const tooLarge = "El alcance supera las 1024 IP. Revisa un segmento más pequeño.";
  if (!label || label.length > 64 || /[,\n\r]/.test(label)) return invalid;
  const [start, end, extra] = label.split(/\s*-\s*/);
  if (extra !== undefined) return invalid;
  const [ip, prefix, rest] = start.split("/");
  if (!privateIp(ip) || rest !== undefined) return invalid;
  const first = numeric(ip);
  if (prefix !== undefined) {
    if (end !== undefined || !/^(0|[1-9]\d?)$/.test(prefix) || Number(prefix) > 32) return invalid;
    const size = 2 ** (32 - Number(prefix));
    if (size > 1024) return tooLarge;
    if (first % size) return "El CIDR debe comenzar en la dirección de red.";
    const offset = Number(size > 2);
    return { label, spec: label, first: first + offset, last: first + size - 1 - offset };
  }
  if (end === undefined) return { label, spec: ip, first, last: first };
  const finish = end.includes(".") ? end : ip.slice(0, ip.lastIndexOf(".") + 1) + end;
  if (!privateIp(finish)) return invalid;
  const last = numeric(finish);
  if (last < first) return "El inicio del intervalo supera al final.";
  if (last - first >= 1024) return tooLarge;
  return { label, spec: `${ip}-${finish}`, first, last };
}

export function contains(segment: Segment, ip: string | null) {
  if (!ip) return false;
  const value = numeric(ip);
  return segment.first <= value && value <= segment.last;
}

// Only a known /24 makes the leading .0 unambiguously the network address.
export function localSpec(segment: Segment, nic: Network) {
  if (nic.prefix === 24 && segment.first % 256 === 0 && segment.last - segment.first === 254)
    return `${segment.spec.split("-")[0]}/24`;
  return segment.spec;
}

export function localAdapters(interfaces: Network[], segment: Segment) {
  return interfaces.filter((nic) => {
    const size = 2 ** (32 - nic.prefix);
    const base = Math.floor(numeric(nic.ip) / size) * size;
    return segment.first >= base && segment.last < base + size;
  });
}
