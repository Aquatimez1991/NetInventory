import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { parseSegment, localAdapters, contains, targetLabel } from "../src/segment.ts";
import { readTable, parseTable } from "../src/assetTable.ts";
import { filterCoverage, fromScan } from "../src/coverageModel.ts";
import { inventoryTotals, fields, visible } from "../src/model.ts";

const site = parseSegment("192.168.8.0/24");
test("confirmed ranges exclude gaps in a manually selected subset", () => {
  assert.equal(targetLabel(["10.0.0.1"]), "10.0.0.1");
  assert.equal(targetLabel(["10.0.0.1", "10.0.0.2"]), "10.0.0.1 – 10.0.0.2");
  assert.match(targetLabel(["10.0.0.1", "10.0.0.3"]), /2 IP no consecutivas/);
});
test("one private /24 contains 254 usable addresses and accepts abbreviated ranges", () => {
  assert.equal(site.last - site.first + 1, 254);
  for (const ip of ["192.168.8.0", "192.168.8.255", "192.168.9.1", null])
    assert.equal(contains(site, ip), false);
  for (const ip of ["192.168.8.1", "192.168.8.254"]) assert.equal(contains(site, ip), true);
  for (const text of ["192.168.8.1-254", "192.168.8.1 - 192.168.8.254"]) {
    const range = parseSegment(text);
    assert.equal(range.spec, "192.168.8.1-192.168.8.254");
    assert.equal(range.first, site.first);
    assert.equal(range.last, site.last);
  }
  for (const [text, size] of [
    ["10.0.0.2", 1],
    ["10.0.0.2/31", 2],
    ["10.0.0.2/32", 1],
    ["172.16.4.0/22", 1022],
    ["10.0.0.1-10.0.4.0", 1024],
  ]) {
    const range = parseSegment(text);
    assert.equal(range.last - range.first + 1, size);
  }
});

test("reject mixed lists, invalid bounds, over-limit and public addresses", () => {
  for (const text of [
    "",
    "192.168.8.1/24",
    "10.0.0.1,10.0.0.2",
    "10.0.0.0/24\n10.0.1.0/24",
    "10.0.0.0/33",
    "10.0.0.0/21",
    "10.0.0.1-10.0.4.1",
    "10.0.0.2-1",
    "10.0.0.1-256",
    "10.0.0.1-",
    "10.0.0.1-2-3",
    "10.0.0.1/32-2",
    "127.0.0.1",
    "172.32.1.0/24",
    "192.0.2.1",
    "10.0.00.3",
    "::1",
  ])
    assert.equal(typeof parseSegment(text), "string", text);
});

test("interface matching requires the entire interval and keeps ambiguities visible", () => {
  const a = { ip: "192.168.8.5", prefix: 24 },
    b = { ip: "192.168.9.5", prefix: 24 },
    c = { ip: "192.168.8.7", prefix: 23 };
  assert.deepEqual(localAdapters([b, a], site), [a]);
  assert.deepEqual(localAdapters([b], site), []);
  assert.deepEqual(localAdapters([a, b, c], site), [a, c]);
  assert.deepEqual(localAdapters([a, b], parseSegment("192.168.8.1-192.168.9.20")), []);
});

const example = readFileSync(new URL("./segment-synthetic.csv", import.meta.url));
test("asset table groups only file evidence by segment and keeps health unknown", async () => {
  const table = await readTable(new Blob([example]));
  assert.equal(table.length, 3);
  const rows = table.filter((r) => contains(site, r.ip));
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0].products, ["Antivirus Alfa", "Antivirus Beta"]);
  assert.equal(rows[1].at, null);
  assert.match(rows[1].evidence, /Marca, laboratorio/);
  assert.equal(filterCoverage(rows, "missing", "").length, 0);
  assert.equal(filterCoverage(rows, "products", "beta").length, 1);
  assert.equal(filterCoverage(rows, "unknown", "").length, 1);
  assert.ok(rows.every((r) => !r.complete && r.cortex === "unknown"));
});

test("handles quoted fields, Spanish Excel delimiters, UTF-16 and empty final cells", async () => {
  const text = '\uFEFFEstado\tNombre\tIP\tFabricante\r\nActivo\t"Área ""B"""\t172.16.0.4\t\r\n';
  const file = new Blob([Buffer.from(text, "utf16le")]);
  assert.equal((await readTable(file))[0].device, 'Área "B"');
  const simple = parseTable("IP;Equipo;Antivirus;Cortex;Comentarios\n10.0.0.1;LAB;No;No;Omitido");
  assert.equal(simple[0].antivirus, "unknown");
  assert.equal(simple[0].cortex, "unknown");
  assert.equal(simple[0].evidence.includes("Omitido"), false);
  assert.equal(parseTable("IP Address,Name\n10.0.0.15,")[0].device, "—");
});

test("invalid or contradictory rows fail the entire table", async () => {
  const base = "IP,Nombre,Productos registrados,Fuente,Fecha\n10.0.0.1,LAB,";
  for (const input of [
    "Nombre,IP\nLAB,192.0.2.1",
    "IP,Equipo,Nombre\n10.0.0.1,X,X",
    "IP,Equipo\n10.0.0.1,X\n10.0.0.1,Y",
    'IP,Equipo\n10.0.0.1,"X',
    "IP,Equipo\n10.0.0.1,X,Z",
    "IP,Equipo\n10.0.0.1,X\u200fY",
    `${base}Producto,,`,
    `${base}No,TI,2025-01-01T00:00:00Z`,
    `${base}Producto,TI,2025-02-30T00:00:00Z`,
    `${base}Producto,TI,2099-01-01T00:00:00Z`,
    `IP,Nombre\n${"10.0.0.1,LAB\n".repeat(1025)}`,
  ])
    assert.throws(() => parseTable(input));
  await assert.rejects(readTable({ size: 8 * 1024 * 1024 + 1 }), /8 MiB/);
  await assert.rejects(readTable(new Blob([new Uint8Array([0xff, 0])])), /UTF-8/);
});

test("network replies do not determine inventory success or supply antivirus evidence", () => {
  const row = { ip: "10.0.0.1", result: { state: "observed", latency: 1, mac: null } };
  const read = (inventory, status) => ({
    ...row,
    diagnostic: {
      at: 32,
      report: {
        inventory,
        products: [],
        serviceStates: [],
        versions: [],
        sources: [{ status, antivirus: true, detail: ["Alfa", "Alfa"] }],
      },
    },
  });
  const rows = [
    row,
    read("success", "success"),
    read("partial", "partial"),
    read("unreachable", "accessDenied"),
    { ...row, issue: "Fallo" },
    { ...row, pending: true },
  ];
  assert.deepEqual(inventoryTotals(rows), {
    complete: 1,
    partial: 1,
    failed: 2,
    pending: 1,
    unchecked: 1,
  });
  assert.equal(visible(rows, "observed", "", "ip", true).length, 6);
  assert.equal(visible(rows, "checked", "", "ip", true).length, 4);
  assert.equal(visible(rows, "all", "alfa", "antivirus", true).length, 2);
  assert.equal(fields(rows[1]).antivirus, "Alfa");
  assert.equal(fields(rows[2]).antivirus, "Alfa · parcial");
  assert.equal(fields(rows[3]).antivirus, "Sin datos");
  assert.equal(fromScan(rows[3]).antivirus, "unknown");
});
