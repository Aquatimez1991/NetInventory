import { fromScan, type CoverageRow } from "./coverageModel.ts";
import type { Scan } from "./model.ts";
import { numeric, privateIp } from "./segment.ts";

export function siteOf(ip: string | null) {
  if (!privateIp(ip) || ip.endsWith(".0") || ip.endsWith(".255")) return null;
  return `${ip.slice(0, ip.lastIndexOf("."))}.0/24`;
}

type Result = "registered" | "notDetected" | "unknown";
function verdict(row: CoverageRow): Result {
  if (row.antivirus === "registered" && row.products.length) return "registered";
  if (row.antivirus === "notDetected" && row.complete && !row.products.length) return "notDetected";
  return "unknown";
}

function group(cidr: string) {
  return {
    cidr,
    selected: 0,
    examined: 0,
    replied: 0,
    silent: 0,
    errors: 0,
    records: 0,
    firstAt: 0,
    lastAt: 0,
    undated: 0,
    complete: 0,
    partial: 0,
    accessDenied: 0,
    authFailed: 0,
    timeout: 0,
    unreachable: 0,
    unsupported: 0,
    identityMismatch: 0,
    queryErrors: 0,
    unchecked: 0,
    byIp: new Map<string, Result | "duplicate">(),
  };
}
type Group = ReturnType<typeof group>;

function addRecord(site: Group, ip: string, row: CoverageRow) {
  site.records++;
  site.byIp.set(ip, site.byIp.has(ip) ? "duplicate" : verdict(row));
  if (!row.at) {
    site.undated++;
  } else {
    site.firstAt = site.firstAt ? Math.min(site.firstAt, row.at) : row.at;
    site.lastAt = Math.max(site.lastAt, row.at);
  }
}

function summarize({ byIp, ...site }: Group) {
  let registered = 0,
    notDetected = 0,
    duplicates = 0;
  for (const value of byIp.values()) {
    if (value === "registered") registered++;
    if (value === "notDetected") notDetected++;
    if (value === "duplicate") duplicates++;
  }
  const population = byIp.size;
  const verified = registered + notDetected;
  return {
    ...site,
    registered,
    notDetected,
    duplicates,
    population,
    verified,
    unknown: population - verified,
    verificationRate: population ? verified / population : null,
    productRate: verified ? registered / verified : null,
  };
}
export type SiteSummary = ReturnType<typeof summarize>;

function groups() {
  const map = new Map<string, Group>();
  function siteFor(ip: string | null) {
    const cidr = siteOf(ip);
    if (!cidr) return null;
    const previous = map.get(cidr);
    if (previous) return previous;
    const site = group(cidr);
    map.set(cidr, site);
    return site;
  }
  function summaries() {
    return Array.from(map.values(), summarize).sort(
      (a, b) => numeric(a.cidr.split("/")[0]) - numeric(b.cidr.split("/")[0]),
    );
  }
  return { siteFor, summaries };
}

// Both sources use the same units but never confer identity or evidence on each other.
export function summarizeFiles(files: CoverageRow[]) {
  const { siteFor, summaries } = groups();
  let excluded = 0;
  for (const record of files) {
    const site = siteFor(record.ip);
    if (!site || !record.ip) {
      excluded++;
      continue;
    }
    addRecord(site, record.ip, record);
  }
  return { sites: summaries(), excluded };
}

export function summarizeScan(scan: Scan | null) {
  const { siteFor, summaries } = groups();
  let excluded = 0;
  if (scan) {
    const selected = new Set(scan.preview.targets);
    for (const ip of selected) {
      const site = siteFor(ip);
      if (!site) {
        excluded++;
        continue;
      }
      site.selected++;
    }
    for (const row of scan.snapshot.rows) {
      if (!selected.delete(row.ip)) continue;
      const site = siteFor(row.ip);
      if (!site) continue;
      site.examined++;
      if (row.result.state === "observed") site.replied++;
      else if (row.result.state === "noResponse") site.silent++;
      else site.errors++;
      if (!row.pending) {
        if (row.issue) {
          site.queryErrors++;
        } else if (!row.diagnostic) {
          site.unchecked++;
        } else {
          switch (row.diagnostic.report.inventory) {
            case "success":
              site.complete++;
              break;
            case "partial":
              site.partial++;
              break;
            case "accessDenied":
              site.accessDenied++;
              break;
            case "authFailed":
              site.authFailed++;
              break;
            case "timeout":
              site.timeout++;
              break;
            case "unreachable":
              site.unreachable++;
              break;
            case "unsupported":
              site.unsupported++;
              break;
            case "identityMismatch":
              site.identityMismatch++;
              break;
            case "notAttempted":
              site.unchecked++;
              break;
            default:
              site.queryErrors++;
              break;
          }
        }
      }
      const status = row.pending || row.issue ? undefined : row.diagnostic?.report.inventory;
      if (row.result.state !== "observed" && status !== "success" && status !== "partial") continue;
      addRecord(site, row.ip, fromScan(row));
    }
  }
  return { sites: summaries(), excluded };
}
