import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readInventory } from "../src/assetTable.ts";
import { siteOf, summarizeFiles, summarizeScan } from "../src/siteSummary.ts";

const fixture = (name) => new File([readFileSync(new URL(name, import.meta.url))], name);
const addresses = Array.from({ length: 254 }, (_, i) => `10.0.0.${i + 1}`);
function snapshot(rows, targets = addresses) {
  return { preview: { targets }, snapshot: { rows } };
}
function reading(i, state = "observed", detail = [], status = "success") {
  return {
    ip: addresses[i],
    result: { state },
    diagnostic: {
      at: 123,
      report: {
        inventory: "partial",
        products: [],
        versions: [],
        serviceStates: [],
        sources: [{ antivirus: true, status, detail }],
      },
    },
  };
}

test("one private /24 contains exactly 254 usable addresses", () => {
  assert.ok(addresses.every((ip) => siteOf(ip) === "10.0.0.0/24"));
  for (const ip of [
    null,
    "",
    "10.0.0.0",
    "10.0.0.255",
    "192.168.2.256",
    "192.168.10.01",
    "172.32.0.1",
  ]) {
    assert.equal(siteOf(ip), null);
  }
  assert.deepEqual(summarizeScan(null), { sites: [], excluded: 0 });
  assert.deepEqual(summarizeFiles([]), { sites: [], excluded: 0 });
});

test("a full /24 with 23 responses leaves 23 unverified, 231 silent and no product rate", () => {
  const rows = addresses.map((ip, i) => ({ ip, result: { state: i < 23 ? "observed" : "noResponse" } }));
  const [site] = summarizeScan(snapshot(rows)).sites;
  assert.equal(site.selected, 254);
  assert.equal(site.examined, 254);
  assert.equal(site.replied, 23);
  assert.equal(site.silent, 231);
  assert.equal(site.population, 23);
  assert.equal(site.unknown, 23);
  assert.equal(site.notDetected, 0);
  assert.equal(site.verificationRate, 0);
  assert.equal(site.productRate, null);
});

test("an interrupted review with only errors and silence has no denominators", () => {
  const rows = [
    { ip: addresses[0], result: { state: "error" } },
    { ip: addresses[1], result: { state: "noResponse" } },
  ];
  const [site] = summarizeScan(
    snapshot([...rows, rows[0], reading(2)], addresses.slice(0, 2).concat(addresses[3])),
  ).sites;
  assert.equal(site.selected, 3);
  assert.equal(site.examined, 2);
  assert.equal(site.errors, 1);
  assert.equal(site.silent, 1);
  assert.equal(site.verificationRate, null);
  assert.equal(site.productRate, null);
});

test("only available inventory corroborates silent hosts, stale results and empty reads prove no absence", () => {
  const rows = [
    reading(0, "noResponse", ["AV", "Otro"], "partial"),
    reading(1),
    { ...reading(2, "observed", ["Anterior"]), pending: true },
    { ...reading(3, "observed", ["Anterior"]), issue: "denegado" },
    reading(4, "observed", ["Error"], "accessDenied"),
    { ...reading(5, "noResponse", ["Anterior"]), issue: "denegado" },
  ];
  const [site] = summarizeScan(snapshot(rows)).sites;
  assert.equal(site.replied, 4);
  assert.equal(site.population, 5);
  assert.equal(site.notDetected, 0);
  assert.equal(site.registered, 1);
  assert.equal(site.unknown, 4);
  assert.equal(site.verificationRate, 1 / 5);
  assert.equal(site.productRate, 1);
});

test("separate dated evidence from a JSON batch drives two distinct rates without disclosing devices", async () => {
  const files = await readInventory([fixture("coverage-synthetic.json")]);
  const {
    sites: [site],
    excluded,
  } = summarizeFiles(files);
  assert.equal(excluded, 1);
  assert.equal(site.population, 6);
  assert.equal(site.registered, 2);
  assert.equal(site.notDetected, 2);
  assert.equal(site.unknown, 2);
  assert.equal(site.verificationRate, 4 / 6);
  assert.equal(site.productRate, 2 / 4);
  assert.equal(site.firstAt, files[0].at);
  assert.equal(site.lastAt, files[6].at);
  assert.doesNotMatch(JSON.stringify(site), /LAB-|Antivirus|10\.0\.0\.1|byIp/);
});

test("a CSV with two sites keeps the sites and the scan independent", async () => {
  const files = await readInventory([fixture("segment-synthetic.csv")]);
  const { sites } = summarizeFiles(files.slice().reverse());
  assert.deepEqual(
    sites.map((s) => [s.cidr, s.population, s.registered, s.unknown]),
    [
      ["192.168.8.0/24", 2, 1, 1],
      ["192.168.9.0/24", 1, 0, 1],
    ],
  );
  const ip = files[0].ip;
  const [site] = summarizeScan(snapshot([{ ip, result: { state: "observed" } }], [ip])).sites;
  assert.equal(site.registered, 0);
  assert.equal(site.unknown, 1);
});

test("reused IPs are counted once without deciding conflicts, negative results require complete evidence", () => {
  const present = { ip: addresses[0], antivirus: "registered", products: ["AV"] };
  const absent = { ip: addresses[0], antivirus: "notDetected", products: [], complete: true };
  const files = [
    present,
    absent,
    present,
    { ...absent, ip: addresses[1], complete: false },
    { ...present, ip: addresses[2], products: [] },
  ];
  const [site] = summarizeFiles(files).sites;
  assert.deepEqual(summarizeFiles(files.slice().reverse()).sites[0], site);
  assert.equal(site.records, 5);
  assert.equal(site.duplicates, 1);
  assert.equal(site.population, 3);
  assert.equal(site.unknown, 3);
  assert.equal(site.verified, 0);
  assert.equal(site.productRate, null);
});

test("site summary separates authentication, permission, timeout and unchecked counts", () => {
  const mk = (i, inventory) => ({
    ip: addresses[i],
    result: { state: "observed" },
    diagnostic: {
      at: 100,
      report: {
        inventory,
        products: [],
        versions: [],
        serviceStates: [],
        sources: [{ antivirus: true, status: inventory, detail: [] }],
      },
    },
  });
  const rows = [
    mk(0, "success"),
    mk(1, "partial"),
    mk(2, "accessDenied"),
    mk(3, "authFailed"),
    mk(4, "timeout"),
    mk(5, "unreachable"),
    mk(6, "unsupported"),
    mk(7, "identityMismatch"),
    { ip: addresses[8], result: { state: "observed" }, issue: "Error local" },
    { ip: addresses[9], result: { state: "noResponse" } },
  ];
  const [site] = summarizeScan(snapshot(rows)).sites;
  assert.equal(site.complete, 1);
  assert.equal(site.partial, 1);
  assert.equal(site.accessDenied, 1);
  assert.equal(site.authFailed, 1);
  assert.equal(site.timeout, 1);
  assert.equal(site.unreachable, 1);
  assert.equal(site.unsupported, 1);
  assert.equal(site.identityMismatch, 1);
  assert.equal(site.queryErrors, 1);
  assert.equal(site.unchecked, 1);
  assert.equal(site.registered, 0);
  assert.equal(site.notDetected, 0);
});
