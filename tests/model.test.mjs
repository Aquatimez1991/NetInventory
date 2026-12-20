import assert from "node:assert/strict";
import test from "node:test";
import { accept, subnet, active, duration, totals, visible } from "../src/model.ts";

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
