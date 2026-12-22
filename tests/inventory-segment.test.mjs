import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { readInventory, parseTable } from "../src/assetTable.ts";
import { fileReferences, fromScan } from "../src/coverageModel.ts";
import { localReading, inventoryTotals, visible } from "../src/model.ts";
import { localSpec, parseSegment } from "../src/segment.ts";

const nic = { name: "LAB", index: 1, ip: "10.0.0.5", prefix: 24 };
const targets = Array.from({ length: 254 }, (_, i) => `10.0.0.${i + 1}`);
const preview = { id: 1, interface: nic, targets, mode: "security" };
const file = new File(
  [readFileSync(new URL("./inventory-segment-synthetic.csv", import.meta.url))],
  "synthetic.csv",
);
const batch = await readInventory([file]);

test("segment confirmation schedules this station only when explicitly in scope, never a remote name", () => {
  for (const mode of ["security", "full"]) {
    assert.deepEqual(localReading({ ...preview, mode }), { ip: nic.ip, host: "", mode });
    assert.equal(
      localReading({ ...preview, mode, targets: targets.filter((ip) => ip !== nic.ip) }),
      null,
    );
    assert.equal(localReading({ ...preview, mode, targets: [targets[0]] }), null);
    assert.deepEqual(localReading({ ...preview, mode, targets: [nic.ip] }), {
      ip: nic.ip,
      host: "",
      mode,
    });
  }
  assert.equal(localReading({ ...preview, mode: "quick" }), null);
});

test("explicit .0-254 normalizes to host CIDR on a known /24 only", () => {
  for (const raw of ["10.0.0.0-254", "10.0.0.0-10.0.0.254"]) {
    const segment = parseSegment(raw);
    assert.equal(localSpec(segment, nic), "10.0.0.0/24");
    assert.equal(localSpec(segment, { ...nic, prefix: 16 }), segment.spec);
  }
  assert.equal(localSpec(parseSegment("10.0.0.1-254"), nic), "10.0.0.1-10.0.0.254");
  assert.equal(localSpec(parseSegment("10.0.0.0-123"), nic), "10.0.0.0-10.0.0.123");
});

test("file column is scoped to all matching addresses with mode-specific detail", () => {
  const security = fileReferences(preview, batch);
  const full = fileReferences({ ...preview, mode: "full" }, batch);
  assert.equal(security.size, 4);
  assert.equal(full.size, 4);
  assert.equal(fileReferences({ ...preview, mode: "quick" }, batch).size, 0);
  assert.equal(fileReferences(preview, []).size, 0);
  assert.equal(full.has("10.0.1.8"), false);
  assert.deepEqual(security.get(targets[0])[0].products, ["Antivirus Alfa"]);
  assert.equal(security.get(targets[0])[0].extended, undefined);
  assert.ok(full.get(targets[0])[0].extended.includes("RAM · 8 GB"));
  assert.ok(full.get(targets[1])[0].extended.includes("Programas · Visor de laboratorio"));
  assert.equal(full.get(targets[22])[0].antivirus, "unknown");
});

test("254 IP can all have records without implying 254 direct Windows readings", () => {
  const records = targets.map((ip, i) => ({ ...batch[0], ip, device: `LAB-${i}` }));
  const index = fileReferences(preview, records);
  const rows = targets.map((ip) => ({ ip, result: { state: "noResponse" }, at: 50 }));
  assert.equal(index.size, 254);
  assert.equal(visible(rows, "all", "antivirus alfa", "ip", true, index).length, 254);
  assert.equal(visible(rows, "observed", "", "ip", true, index).length, 0);
  assert.equal(visible(rows, "checked", "", "ip", true, index).length, 0);
  assert.equal(inventoryTotals(rows).unchecked, 254);
  assert.equal(fromScan(rows[0]).antivirus, "unchecked");
  assert.equal(visible(rows, "all", "antivirus alfa", "ip", true).length, 0);
});

test("two records at the same IP remain independent and no IP is inferred", () => {
  const a = batch[0],
    b = { ...a, device: "Otra estación", at: a.at - 10000 };
  const index = fileReferences(preview, [a, b, { ...a, ip: null }]);
  assert.equal(index.size, 1);
  assert.deepEqual(
    index.get(a.ip).map((f) => f.device),
    [a.device, b.device],
  );
});

test("extended inventory requires a source and date and importing rejects mixed batches", async () => {
  assert.throws(() => parseTable("IP,Equipo,RAM\n10.0.0.2,LAB,8 GB"), /Fuente/);
  await assert.rejects(readInventory([file, new File(["{}"], "empty.json")]), /una sola tabla/);
  const json = new File(
    [readFileSync(new URL("./coverage-synthetic.json", import.meta.url))],
    "test.json",
  );
  assert.equal(fileReferences(preview, await readInventory([json])).size, 6);
});

test("exported CSV priority columns round-trip safely and require provenance", () => {
  const csv = [
    "IP,Equipo,SO,Red ICMP,Estado consulta,Modo,Fuente,Antivirus,Productos registrados,Cortex XDR,Producto de seguridad,Versión,Estado del servicio,Fecha,Regla,Evidencia",
    "10.0.0.1,PC-01.lab.test,Windows 11,Respondió (2 ms),Lectura completa,Seguridad,NetInventory · Windows remoto,Con producto,Microsoft Defender Antivirus,Con indicios,Cortex XDR Agent,8.4.0.100,En ejecución,2025-01-04T13:00:00Z,candidates-0.2.0,Prueba",
    "10.0.0.2,PC-02.lab.test,,Sin respuesta,Acceso denegado,Seguridad,NetInventory · Windows remoto,Sin datos suficientes,,No concluyente,,,,2025-01-04T13:00:00Z,candidates-0.2.0,Sin acceso",
  ].join("\n");
  const rows = parseTable(csv);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].queryStatus, "Lectura completa");
  assert.deepEqual(rows[0].products, ["Microsoft Defender Antivirus"]);
  assert.deepEqual(rows[0].securityProducts, ["Cortex XDR Agent"]);
  assert.deepEqual(rows[0].versions, ["8.4.0.100"]);
  assert.deepEqual(rows[0].serviceStates, ["En ejecución"]);
  assert.equal(rows[0].complete, false);
  assert.equal(rows[0].cortex, "unknown");
  assert.equal(rows[1].queryStatus, "Acceso denegado");
  assert.equal(rows[1].antivirus, "unknown");
  assert.throws(
    () => parseTable("IP,Equipo,Versión\n10.0.0.1,LAB,8.4.0"),
    /Fuente/,
  );
});
