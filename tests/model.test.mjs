import assert from "node:assert/strict";
import test from "node:test";
import {
  accept,
  applyRead,
  eligibleBatchTargets,
  fields,
  isFqdnCandidate,
  subnet,
  active,
  duration,
  totals,
  visible,
} from "../src/model.ts";

const rows = Array.from({ length: 1024 }, (_, n) => ({
  ip: `10.0.${Math.floor(n / 256)}.${n % 256}`,
  at: n,
  result: n % 2 ? { state: "observed", latency: n, mac: "02:00:00:00:00:FF" } : { state: "noResponse" },
}));
test("1024 synthetic observations preserve counts and numeric IP order", () => {
  assert.deepEqual(totals(rows), { all: 1024, observed: 512, noResponse: 512, error: 0 });
  assert.equal(visible(rows, "all", "", "ip", true)[10].ip, "10.0.0.10");
  assert.equal(visible(rows, "observed", "ff", "latency", false)[0].result.latency, 1023);
  assert.equal(visible(rows, "noResponse", "10.0.1.", "ip", true).length, 128);
  assert.equal(visible(rows, "all", "ff", "ip", true).length, 512);
  assert.equal(visible(rows, "error", "", "ip", true).length, 0);
  assert.equal(rows[0].ip, "10.0.0.0");
});
test("stale snapshots from old requests never replace results", () => {
  const current = { preview: { id: 2 }, snapshot: { sequence: 4, rows } };
  for (const candidate of [
    { id: 1, sequence: 10 },
    { id: 2, sequence: 4 },
    { id: 2, sequence: 2 },
  ])
    assert.equal(accept(current, candidate), current);
  const next = { id: 2, sequence: 5, rows: rows.slice(0, 2) };
  assert.equal(accept(current, next).snapshot, next);
  assert.equal(accept(null, next), null);
});
test("cancellation remains busy until workers exit", () => {
  assert.equal(active({ phase: "cancelling" }), true);
  assert.equal(active({ phase: "cancelled" }), false);
  assert.equal(active({ phase: "paused" }), true);
  assert.equal(active({ phase: "finished" }), false);
  assert.equal(active(), false);
  assert.equal(duration(125999), "02:05");
});

test("explicit subnet shortcut preserves non-octet masks", () => {
  assert.equal(subnet({ ip: "192.168.23.122", prefix: 22 }), "192.168.20.0/22");
  assert.equal(subnet({ ip: "172.16.1.3", prefix: 31 }), "172.16.1.2/31");
  assert.equal(subnet({ ip: "10.0.0.5", prefix: 32 }), "10.0.0.5/32");
});
test("row lookup retains discovery and replaces previous readings after failure", () => {
  const scan = { preview: { id: 1 }, snapshot: { phase: "finished", rows: rows.slice(0, 3) } };
  const sample = {
    at: 100,
    report: {
      inventory: "partial",
      os: "Windows Lab",
      name: "PC-3",
      manufacturer: "Lab",
      products: ["Traps"],
      versions: ["Demo"],
      serviceStates: ["Detenido"],
    },
  };
  const loaded = applyRead(scan, 1, rows[0].ip, { diagnostic: sample });
  assert.equal(loaded.snapshot.rows[0].result.state, "noResponse");
  assert.equal(loaded.snapshot.rows[1], rows[1]);
  assert.equal(fields(loaded.snapshot.rows[0]).cortex, "Con indicios");
  for (const query of ["PC-3", "lab", "traps", "Detenido", "Demo", "parcial"]) {
    assert.equal(visible(loaded.snapshot.rows, "indications", query, "name", true).length, 1);
  }
  assert.equal(visible(loaded.snapshot.rows, "incomplete", "", "verification", true).length, 1);
  assert.equal(visible(loaded.snapshot.rows, "unchecked", "", "os", false).length, 2);
  const failed = applyRead(loaded, 1, rows[0].ip, { issue: "denegado" });
  assert.equal(failed.snapshot.rows[0].diagnostic, undefined);
  assert.equal(fields(failed.snapshot.rows[0]).cortex, "Sin verificar");
  assert.equal(applyRead(loaded, 2, rows[0].ip, { pending: true }), loaded);
  const running = { ...scan, snapshot: { ...scan.snapshot, phase: "running" } };
  assert.equal(applyRead(running, 1, rows[0].ip, { diagnostic: sample }), running);
});
test("DNS hints can be searched but never imply inventory", () => {
  const hints = [
    { ...rows[1], hint: "LAB-10" },
    { ...rows[3], hint: "LAB-2" },
  ];
  assert.equal(visible(hints, "unchecked", "lab", "name", true)[0].hint, "LAB-2");
  assert.equal(visible(hints, "checked", "", "name", false).length, 0);
  assert.equal(fields(hints[0]).verification, "Sin consultar");
});
test("authorized batch targets come only from unambiguous FQDN file entries, never hints or ICMP", () => {
  assert.equal(isFqdnCandidate("pc-01.lab.test"), true);
  for (const bad of ["pc-01", "localhost.lab.test", "12.lab.test", "10.0.0.2", "—", "a..b"]) {
    assert.equal(isFqdnCandidate(bad), false, bad);
  }
  const scan = {
    preview: { interface: { ip: "10.0.0.5" } },
    snapshot: {
      rows: [
        { ip: "10.0.0.1", hint: "hint-only.lab.test", result: { state: "observed", latency: 1, mac: null } },
        { ip: "10.0.0.2", result: { state: "noResponse" } },
        { ip: "10.0.0.3", result: { state: "observed", latency: 1, mac: null } },
        { ip: "10.0.0.5", result: { state: "observed", latency: 0, mac: null } },
        { ip: "10.0.0.6", result: { state: "observed", latency: 1, mac: null } },
      ],
    },
  };
  const files = [
    { ip: "10.0.0.2", device: "pc-02.lab.test" },
    { ip: "10.0.0.3", device: "pc-03a.lab.test" },
    { ip: "10.0.0.3", device: "pc-03b.lab.test" },
    { ip: "10.0.0.5", device: "local.lab.test" },
    { ip: "10.0.0.6", device: "SHORTNAME" },
    { ip: "10.0.0.9", device: "out-of-scan.lab.test" },
  ];
  const result = eligibleBatchTargets(scan, files, "security");
  assert.deepEqual(result.targets, [{ ip: "10.0.0.2", host: "pc-02.lab.test", mode: "security" }]);
  assert.deepEqual(result.ambiguous, ["10.0.0.3"]);
});
test("contradictory diagnostic evidence is surfaced without claiming absence", () => {
  const row = {
    ip: "10.0.0.1",
    at: 1,
    result: { state: "observed", latency: 1, mac: null },
    diagnostic: {
      at: 2,
      report: {
        mode: "security",
        remote: false,
        rule: "candidates-0.2.0",
        installation: "inconclusive",
        inventory: "success",
        contradiction: true,
        name: "LAB-1",
        os: "Windows 11",
        manufacturer: "Lab",
        model: "VM",
        products: ["Cortex XDR Agent"],
        versions: ["8.4"],
        serviceStates: [],
        sources: [],
      },
    },
  };
  assert.equal(fields(row).cortex, "Contradictorio");
});
