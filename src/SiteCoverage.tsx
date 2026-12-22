import { useMemo, useState } from "react";
import { Info } from "lucide-react";
import { avNames, cortexNames, fromScan, type CoverageRow } from "./coverageModel";
import { type Scan, phases, timestamp } from "./model";
import { type SiteSummary, siteOf, summarizeFiles, summarizeScan } from "./siteSummary";

export type SiteSource = "scan" | "files";
const percent = new Intl.NumberFormat("es-PE", { style: "percent", maximumFractionDigits: 1 });
function rate(value: number | null) {
  return value === null ? "N/D" : percent.format(value);
}

function Breakdown({ site }: { site: SiteSummary }) {
  const { registered, notDetected, unknown, verified, population } = site;
  return (
    <>
      <dl className="siteRates">
        <div>
          <dt>Cobertura de revisión</dt>
          <dd>
            <strong>{rate(site.verificationRate)}</strong>{" "}
            {population ? `${verified} de ${population} IP con resultado` : "Sin IP para evaluar"}
          </dd>
        </div>
        <div>
          <dt>Antivirus registrado entre las verificadas</dt>
          <dd>
            <strong>{rate(site.productRate)}</strong>{" "}
            {verified ? (
              <>
                {registered} de {verified} IP con producto
              </>
            ) : (
              "Sin IP verificadas"
            )}
          </dd>
        </div>
      </dl>
      <h3>Resultado de antivirus por IP</h3>
      {population > 0 && (
        <svg
          className="siteBar"
          aria-hidden="true"
          viewBox={`0 0 ${population} 1`}
          preserveAspectRatio="none"
        >
          <rect width={registered} height="1" fill="var(--positive)" />
          <rect x={registered} width={notDetected} height="1" fill="var(--warn)" />
          <rect x={verified} width={unknown} height="1" fill="var(--muted)" />
        </svg>
      )}
      <dl className="siteLegend">
        <div className="positive">
          <dt>Registrado</dt>
          <dd>{registered}</dd>
        </div>
        <div className="caution">
          <dt>No detectado · TI</dt>
          <dd>{notDetected}</dd>
        </div>
        <div className="unverified">
          <dt>Sin verificar</dt>
          <dd>{unknown}</dd>
        </div>
      </dl>
    </>
  );
}

export function SiteCoverage({
  scan,
  files,
  source,
  setSource,
  names,
  rename,
}: {
  scan: Scan | null;
  files: CoverageRow[];
  source: SiteSource;
  setSource: (source: SiteSource) => void;
  names: Record<string, string>;
  rename: (cidr: string, name: string) => void;
}) {
  const [selected, select] = useState("");
  const [includeFiles, setIncludeFiles] = useState(true);
  const imported = source === "files";
  const { sites, excluded } = useMemo(
    () => (imported ? summarizeFiles(files) : summarizeScan(scan)),
    [imported, files, scan],
  );
  const site = sites.find((s) => s.cidr === selected) ?? sites[0];
  const siteRows = useMemo(() => {
    if (!site) return [];
    const entries: { origin: string; row: CoverageRow }[] = [];
    if (!imported && scan) {
      for (const row of scan.snapshot.rows) {
        if (siteOf(row.ip) === site.cidr) {
          entries.push({ origin: "Directa", row: fromScan(row) });
        }
      }
    }
    if (imported || includeFiles) {
      for (const row of files) {
        if (siteOf(row.ip) === site.cidr) {
          entries.push({ origin: "Archivo · TI", row });
        }
      }
    }
    return entries.sort((a, b) => (a.row.ip ?? "").localeCompare(b.row.ip ?? "", "es", { numeric: true }));
  }, [site, imported, includeFiles, scan, files]);
  return (
    <div className="siteView">
      <div className="siteControls">
        <label>
          Fuente
          <select
            aria-label="Fuente"
            value={source}
            onChange={(e) => {
              select(site?.cidr ?? "");
              setSource(e.target.value as SiteSource);
            }}
          >
            <option value="scan">Escaneo actual</option>
            <option value="files">Lote importado</option>
          </select>
        </label>
        <label>
          Segmento de la sede
          <select
            aria-label="Segmento de la sede"
            value={site?.cidr ?? ""}
            disabled={!site}
            onChange={(e) => select(e.target.value)}
          >
            {!site && <option value="">Sin segmentos</option>}
            {sites.map(({ cidr }) => (
              <option key={cidr} value={cidr}>
                {cidr}
                {names[cidr]?.trim() && ` · ${names[cidr].trim()}`}
              </option>
            ))}
          </select>
        </label>
        <label>
          Nombre de sede · solo esta sesión
          <input
            disabled={!site}
            value={site ? (names[site.cidr] ?? "") : ""}
            autoComplete="off"
            placeholder="Opcional"
            maxLength={60}
            onChange={(e) => site && rename(site.cidr, e.target.value)}
          />
        </label>
      </div>
      <p>
        Cada /24 tiene 254 IP posibles. El resumen usa todos los datos de la fuente elegida, sin filtros
        de tabla.
      </p>
      {excluded > 0 && (
        <p className="caution">
          Registros sin IP válida para una sede /24 en esta fuente · {excluded} fuera del resumen
        </p>
      )}
      {site ? (
        <section className="siteDashboard" aria-label="Resumen de antivirus de la sede">
          <h2>
            {names[site.cidr]?.trim() || "Sede"} · {site.cidr}
          </h2>
          {imported ? (
            <p>
              {site.records} {site.records === 1 ? "ficha" : "fichas"} · {site.population} de 254 IP con
              ficha · Datos del archivo
            </p>
          ) : (
            scan && (
              <p>
                {phases[scan.snapshot.phase]} · IP examinadas {site.examined} de {site.selected} ·{" "}
                {site.replied} con respuesta · {site.silent} sin respuesta · {site.errors} con error ·{" "}
                {site.selected - site.examined} sin examinar
              </p>
            )
          )}
          <Breakdown site={site} />
          {!imported && (
            <section className="siteQueryBreakdown" aria-label="Estado de consultas administrativas">
              <h3>Consultas administrativas del segmento</h3>
              <dl>
                <div>
                  <dt>Completas</dt>
                  <dd>{site.complete}</dd>
                </div>
                <div>
                  <dt>Parciales</dt>
                  <dd>{site.partial}</dd>
                </div>
                <div>
                  <dt>Acceso denegado</dt>
                  <dd>{site.accessDenied}</dd>
                </div>
                <div>
                  <dt>Fallo de autenticación</dt>
                  <dd>{site.authFailed}</dd>
                </div>
                <div>
                  <dt>Tiempo agotado</dt>
                  <dd>{site.timeout}</dd>
                </div>
                <div>
                  <dt>Inaccesible</dt>
                  <dd>{site.unreachable}</dd>
                </div>
                <div>
                  <dt>No compatible</dt>
                  <dd>{site.unsupported}</dd>
                </div>
                <div>
                  <dt>Identidad sin validar</dt>
                  <dd>{site.identityMismatch}</dd>
                </div>
                <div>
                  <dt>Otros errores</dt>
                  <dd>{site.queryErrors}</dd>
                </div>
                <div>
                  <dt>Sin consultar</dt>
                  <dd>{site.unchecked}</dd>
                </div>
              </dl>
            </section>
          )}
          {site.duplicates > 0 && (
            <p className="caution">
              IP con varias fichas · {site.duplicates}. Cada una cuenta una sola vez como «Sin
              verificar».
            </p>
          )}
          <div className="siteAbout">
            <p>
              {imported
                ? "La base incluye las IP distintas con ficha. El archivo declara los resultados y su origen no está autenticado."
                : "La base incluye las IP con respuesta o con una lectura de inventario completa o parcial. Una respuesta de red por sí sola deja el antivirus sin verificar."}
            </p>
            <p>
              «No detectado» requiere una verificación completa declarada por TI. Un producto registrado
              no acredita protección activa.
            </p>
            {site.firstAt > 0 && (
              <p>
                Fechas de inventario · {timestamp(site.firstAt)}
                {site.lastAt > site.firstAt && ` – ${timestamp(site.lastAt)}`}
                {site.undated > 0 && ` · ${site.undated} sin fecha de inventario`}
              </p>
            )}
            {site.records > 0 && !site.firstAt && <p>Sin fechas de inventario disponibles.</p>}
          </div>
          <div className="siteRecords">
            <div className="siteRecordsHeader">
              <h3>Registros consolidados de {site.cidr} ({siteRows.length})</h3>
              {!imported && files.length > 0 && (
                <label className="scopeMatch">
                  <input
                    type="checkbox"
                    checked={includeFiles}
                    onChange={(e) => setIncludeFiles(e.target.checked)}
                  />
                  Mostrar fichas importadas por separado
                </label>
              )}
            </div>
            <p>
              Las lecturas directas y las fichas importadas se muestran como filas separadas sin
              fusionar identidades.
            </p>
            <div className="coverageScroll">
              <table aria-label={`Registros consolidados de ${site.cidr}`}>
                <thead>
                  <tr>
                    <th scope="col">Origen</th>
                    <th scope="col">Equipo</th>
                    <th scope="col">IP</th>
                    <th scope="col">Consulta</th>
                    <th scope="col">Antivirus</th>
                    <th scope="col">Productos registrados</th>
                    <th scope="col">Cortex XDR</th>
                    <th scope="col">Producto de seguridad</th>
                    <th scope="col">Versión</th>
                    <th scope="col">Servicio</th>
                    <th scope="col">Fuente</th>
                    <th scope="col">Fecha</th>
                  </tr>
                </thead>
                <tbody>
                  {siteRows.map(({ origin, row }) => (
                    <tr
                      key={JSON.stringify([
                        origin,
                        row.device,
                        row.ip,
                        row.source,
                        row.at,
                      ])}
                    >
                      <td>{origin}</td>
                      <td>{row.device}</td>
                      <td className="mono">{row.ip ?? "—"}</td>
                      <td>
                        {row.queryStatus ||
                          (row.complete ? "Declarado completo · TI" : "Declarado por archivo")}
                      </td>
                      <td>{avNames[row.antivirus]}</td>
                      <td className="coverageProducts">{row.products.join(", ") || "—"}</td>
                      <td>{row.contradiction ? "Contradictorio" : cortexNames[row.cortex]}</td>
                      <td className="coverageProducts">
                        {row.securityProducts?.join(", ") || "—"}
                      </td>
                      <td>{row.versions?.join(", ") || "—"}</td>
                      <td>{row.serviceStates?.join(", ") || "—"}</td>
                      <td>{row.source}</td>
                      <td>{row.at ? timestamp(row.at) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : (
        <div className="empty">
          <Info />
          {imported
            ? "Importa fichas o una tabla con direcciones de host para ver la sede."
            : "Aún no hay segmentos del escaneo. Si tienes fichas, elige «Lote importado»."}
        </div>
      )}
    </div>
  );
}
