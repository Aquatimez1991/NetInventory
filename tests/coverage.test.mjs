import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fromScan, readBatch, filterCoverage, scopeMatches } from "../src/coverageModel.ts";
import { matches } from "../src/model.ts";

const { format, records } = JSON.parse(
  readFileSync(new URL("./coverage-synthetic.json", import.meta.url)),
);
const pack = (...rows) => new Blob([JSON.stringify({ format, records: rows })]);
const now = 1797711400000;
test("segment comparison only counts distinct matching addresses and never attributes unmatched names", async () => {
  const batch = await readBatch([pack(...records, { ...records[0], device: "NEW NAME" })], now);
  const subset = scopeMatches(batch, ["10.0.0.1", "10.0.0.6"]);
  assert.equal(subset.count, 1);
  assert.deepEqual(
    subset.rows.map((r) => r.device),
    ["LAB-01", "NEW NAME"],
  );
  assert.equal(batch.length, 8);
  assert.equal(scopeMatches(batch, []).count, 0);
});
const sample = {
  ip: "10.0.0.7",
  at: 10,
  hint: "LAB",
  result: { state: "observed", latency: 1, mac: null },
};
function scan(status, detail) {
  return {
    ...sample,
    diagnostic: {
      at: 20,
      report: {
        name: "LAB",
        remote: false,
        inventory: "partial",
        products: [],
        versions: [],
        serviceStates: [],
        sources: [
          { name: "Antivirus · Security Center", status: "success", detail: ["not an antivirus"] },
          { antivirus: true, status, detail },
        ],
      },
    },
  };
}
test("only typed AV sources supply products and positive and negative evidence stay independent", () => {
  const row = scan("partial", ["AV Beta", "AV Alpha", "AV Beta", " "]);
  const coverage = fromScan(row);
  assert.equal(coverage.antivirus, "registered");
  assert.equal(coverage.cortex, "unknown");
  assert.deepEqual(coverage.products, ["AV Beta", "AV Alpha"]);
  assert.equal(filterCoverage([coverage], "products", "beta").length, 1);
  assert.equal(fromScan(scan("success", [])).antivirus, "empty");
  row.diagnostic.report.serviceStates.push("Detenido");
  assert.equal(fromScan(row).cortex, "indications");
  for (const status of [
    "partial",
    "unsupported",
    "identityMismatch",
    "timeout",
    "accessDenied",
    "notAttempted",
  ]) {
    assert.equal(fromScan(scan(status, [])).antivirus, "unknown");
  }
  assert.equal(fromScan(scan("accessDenied", ["fault"])).products.length, 0);
});
test("unqueried, failed and pending inventory never produce absence or outdated products", () => {
  const previous = scan("success", ["AV Beta"]);
  const failed = { ...previous, issue: "denegado" };
  const batch = [sample, failed, { ...previous, pending: true }, scan("success", [])].map(fromScan);
  assert.equal(filterCoverage(batch, "missing", "").length, 0);
  assert.equal(filterCoverage(batch, "unchecked", "").length, 1);
  assert.equal(filterCoverage(batch, "unknown", "").length, 2);
  assert.equal(filterCoverage(batch, "products", "").length, 0);
  assert.equal(matches({ ...sample, issue: "denegado" }, "unchecked"), false);
  assert.ok(batch.slice(0, 3).every((r) => r.at === null));
});
test("combined IT filters count each observation once and search products or sources across files", async () => {
  const rows = await readBatch([pack(...records.slice(0, 3)), pack(...records.slice(3))], now);
  assert.equal(filterCoverage(rows, "missing", "").length, 3);
  assert.equal(filterCoverage(rows, "noCortex", "").length, 2);
  assert.equal(filterCoverage(rows, "noAv", "").length, 2);
  assert.equal(filterCoverage(rows, "noCortex", "GAMMA")[0].device, "LAB-02");
  assert.equal(filterCoverage(rows, "unknown", "laboratorio").length, 2);
  assert.equal(filterCoverage(rows, "empty", "").length, 1);
  assert.equal(filterCoverage(rows, "installed", "").length, 2);
});
test("invalid or contradictory batch rejected without exposing file data", async () => {
  for (const patch of [
    { complete: false },
    { at: now + 1 },
    { source: " " },
    { extra: true },
    { products: ["AV"] },
    { ip: "192.168.1.256" },
    { ip: "8.8.8.8" },
    { cortex: "bogus" },
    { evidence: "bad\u202evalue" },
    { antivirus: "registered" },
  ]) {
    await assert.rejects(
      readBatch([pack(records[0]), pack({ ...records[2], ...patch })], now),
      /Archivo 2, fila 1/,
    );
  }
  await assert.rejects(readBatch([pack(records[1], records[1])], now), /repetida/);
  await assert.rejects(readBatch([new Blob(["private"])], now), /leer el JSON/);
  await assert.rejects(readBatch([new Blob(["{}"])], now), /v1/);
});
test("up to 1024 observations, bounded bytes, no merging based on IP", async () => {
  const list = Array.from({ length: 1024 }, (_, n) => ({ ...records[0], device: `LAB-${n}` }));
  const all = await readBatch([pack(...list)], now);
  assert.equal(all.length, 1024);
  await assert.rejects(readBatch([pack(...list, records[4])], now), /1024/);
  await assert.rejects(readBatch([{ size: 8 * 1024 * 1024 + 1 }], now), /MiB/);
});
test("priority fields from scans are searchable directly without expanding cards", () => {
  const row = {
    ...sample,
    diagnostic: {
      at: 25,
      report: {
        name: "LAB-07",
        remote: true,
        inventory: "accessDenied",
        contradiction: true,
        products: ["Cortex XDR Agent"],
        versions: ["8.4.0.100"],
        serviceStates: ["Detenido"],
        sources: [{ antivirus: true, status: "accessDenied", detail: [] }],
      },
    },
  };
  const coverage = fromScan(row);
  assert.equal(coverage.queryStatus, "Acceso denegado");
  assert.deepEqual(coverage.securityProducts, ["Cortex XDR Agent"]);
  assert.deepEqual(coverage.versions, ["8.4.0.100"]);
  assert.deepEqual(coverage.serviceStates, ["Detenido"]);
  assert.equal(coverage.contradiction, true);
  assert.equal(coverage.antivirus, "unknown");
  for (const term of ["acceso denegado", "8.4.0.100", "detenido", "cortex xdr"]) {
    assert.equal(filterCoverage([coverage], "all", term).length, 1, term);
  }
});
