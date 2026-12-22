import { useMemo, useState, useEffect, Fragment } from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Info,
  Search,
  X,
  ArrowUp,
  ArrowDown,
  FileDown,
} from "lucide-react";
import { active, failure, type Scan, timestamp } from "./model";
import { readInventory } from "./assetTable";
import { InventoryFileButton } from "./InventoryFileButton";
import { SiteCoverage, type SiteSource } from "./SiteCoverage";
import { parseSegment, contains, type Segment } from "./segment";
import {
  avNames,
  cortexNames,
  filters,
  filterCoverage,
  fromScan,
  matchesCoverage,
  scopeMatches,
  type CoverageFilter,
  type CoverageRow,
} from "./coverageModel";
import "./coverage.css";

const pageSize = 256;
const columns = {
  device: "Equipo",
  ip: "IP",
  queryStatus: "Consulta",
  antivirus: "Antivirus",
  products: "Productos registrados",
  cortex: "Cortex XDR",
  securityProducts: "Producto de seguridad",
  versions: "Versión",
  serviceStates: "Servicio",
  source: "Fuente",
  at: "Fecha",
};
type Sort = keyof typeof columns;
const collator = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
function value(row: CoverageRow, key: Sort) {
  switch (key) {
    case "at":
      return row.at ? timestamp(row.at) : "—";
    case "antivirus":
      return avNames[row.antivirus];
    case "cortex":
      return row.contradiction ? "Contradictorio" : cortexNames[row.cortex];
    case "products":
      return row.products.join(", ") || "—";
    case "securityProducts":
      return row.securityProducts?.join(", ") || "—";
    case "versions":
      return row.versions?.join(", ") || "—";
    case "serviceStates":
      return row.serviceStates?.join(", ") || "—";
    case "queryStatus":
      return row.queryStatus || (row.complete ? "Declarado completo · TI" : "Declarado por archivo");
    default:
      return row[key] || "—";
  }
}
function tone(row: CoverageRow, key: Sort) {
  if (key === "cortex" && row.contradiction) return "caution";
  if (key !== "cortex" && key !== "antivirus") return "";
  const state = row[key];
  return state === "notDetected"
    ? "caution"
    : state === "registered" || state === "installed"
      ? "positive"
      : "unverified";
}
export function Coverage({
  scan,
  request,
  files,
  setFiles,
  exportCsv,
}: {
  scan: Scan | null;
  request: Segment | null;
  files: CoverageRow[];
  setFiles: (files: CoverageRow[]) => void;
  exportCsv?: (id: number) => Promise<boolean>;
}) {
  const [external, setExternal] = useState(false);
  const [siteSource, setSiteSource] = useState<SiteSource | null>(null);
  const [siteNames, setSiteNames] = useState<Record<string, string>>({});
  const [scope, setScope] = useState<number | null>(null);
  const [range, setRange] = useState("");
  const segment = useMemo(() => (range.trim() ? parseSegment(range) : null), [range]);
  const invalid = typeof segment === "string";
  const [loading, setLoading] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<CoverageFilter>("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [detail, setDetail] = useState<CoverageRow | null>(null);
  const [sort, setSort] = useState<Sort>("ip");
  const [ascending, setAscending] = useState(true);
  const current = useMemo(() => scan?.snapshot.rows.map(fromScan) ?? [], [scan?.snapshot.rows]);
  const scoped = useMemo(
    () => scopeMatches(files, scan?.preview.targets ?? []),
    [files, scan?.preview.targets],
  );
  const limited = external && scope !== null && scope === scan?.preview.id;
  const rows = useMemo(() => {
    if (!external) return current;
    if (limited) return scoped.rows;
    if (!segment) return files;
    if (typeof segment === "string") return [];
    return files.filter((r) => contains(segment, r.ip));
  }, [external, limited, current, scoped.rows, files, segment]);
  const unique = new Set(rows.flatMap((r) => (r.ip ? [r.ip] : []))).size;
  const withProduct = rows.filter((r) => r.antivirus === "registered").length;
  const shown = useMemo(
    () =>
      filterCoverage(rows, filter, query).sort((a, b) => {
        const result =
          sort === "at" ? (a.at ?? 0) - (b.at ?? 0) : collator.compare(value(a, sort), value(b, sort));
        return ascending ? result : -result;
      }),
    [rows, filter, query, sort, ascending],
  );
  const first = Math.min(page, Math.max(0, Math.ceil(shown.length / pageSize) - 1)) * pageSize;
  const options = (Object.keys(filters) as CoverageFilter[]).filter((key) =>
    external ? key !== "unchecked" : !["missing", "noCortex", "noAv", "installed"].includes(key),
  );
  function move(index = 0) {
    setDetail(null);
    setPage(index);
  }
  function switchTo(imports: boolean) {
    setSiteSource(null);
    setExternal(imports);
    setScope(null);
    setFilter("all");
    setQuery("");
    setError("");
    setNotice("");
    move();
  }
  async function saveCsv() {
    if (!scan || !exportCsv || active(scan.snapshot) || exportingCsv) return;
    setExportingCsv(true);
    setError("");
    setNotice("");
    try {
      const ok = await exportCsv(scan.preview.id);
      setNotice(ok ? "CSV guardado." : "Exportación cancelada.");
    } catch (err) {
      setError(failure(err));
    } finally {
      setExportingCsv(false);
    }
  }
  useEffect(() => {
    if (!request) return;
    setSiteSource(null);
    setExternal(true);
    setScope(null);
    setRange(request.label);
    setFilter("all");
    setQuery("");
    setError("");
    setDetail(null);
    setPage(0);
  }, [request]);
  async function load(batch: File[]) {
    if (!batch.length || loading) return;
    setLoading(true);
    setError("");
    try {
      const parsed = await readInventory(batch);
      setFiles(parsed);
      if (siteSource) setSiteSource("files");
      else switchTo(true);
    } catch (err) {
      setError(
        (err instanceof Error ? err.message : "Error de importación.") +
          " Se conservan los datos previos.",
      );
    } finally {
      setLoading(false);
    }
  }
  const header = (
    <>
      <div className="coverageHeading">
        <div>
          <h1>Cobertura de Cortex y antivirus</h1>
          <p>
            Revisa un segmento sin iniciar conexiones. Admite fichas JSON y tablas CSV o TSV con IP y
            Nombre.
          </p>
        </div>
        <div className="coverageActions">
          {!external && !siteSource && exportCsv && (
            <button
              type="button"
              disabled={!scan || active(scan.snapshot) || exportingCsv || loading}
              title={
                scan && !active(scan.snapshot)
                  ? "Exportar tabla del escaneo en CSV UTF-8 con protección de fórmulas"
                  : "Disponible tras finalizar o cancelar el escaneo"
              }
              onClick={() => void saveCsv()}
            >
              <FileDown /> {exportingCsv ? "Exportando…" : "Exportar CSV…"}
            </button>
          )}
          <InventoryFileButton
            primary
            disabled={loading}
            label={loading ? "Leyendo…" : files.length ? "Reemplazar lote…" : "Importar datos…"}
            pick={load}
          />
        </div>
      </div>
      <div className="bar">
        <div className="sheets">
          <button type="button" aria-pressed={!siteSource && !external} onClick={() => switchTo(false)}>
            Escaneo ({current.length})
          </button>
          <button type="button" aria-pressed={!siteSource && external} onClick={() => switchTo(true)}>
            Importadas ({files.length})
          </button>
          <button
            type="button"
            aria-pressed={!!siteSource}
            onClick={() =>
              setSiteSource(siteSource ?? (files.length && (external || !scan) ? "files" : "scan"))
            }
          >
            Por sede
          </button>
        </div>
        {!siteSource && (
          <div className="tools">
            <select
              aria-label="Filtrar cobertura"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value as CoverageFilter);
                move();
              }}
            >
              {options.map((k) => (
                <option key={k} value={k}>
                  {filters[k]} ({rows.filter((r) => matchesCoverage(r, k)).length})
                </option>
              ))}
            </select>
            <div className="control">
              <Search />
              <input
                aria-label="Buscar equipo, IP, fuente, versión, servicio o antivirus"
                placeholder="Equipo, IP, fuente, versión o antivirus"
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  move();
                }}
              />
            </div>
          </div>
        )}
      </div>
      {error && (
        <div role="alert" className="alert">
          {error}
        </div>
      )}
      {notice && (
        <output className="coverageNotice">{notice}</output>
      )}
    </>
  );
  if (siteSource) {
    return (
      <section className="coverage" aria-label="Cobertura de seguridad">
        {header}
        <SiteCoverage
          scan={scan}
          files={files}
          source={siteSource}
          setSource={setSiteSource}
          names={siteNames}
          rename={(cidr, name) => setSiteNames({ ...siteNames, [cidr]: name })}
        />
      </section>
    );
  }
  return (
    <section className="coverage" aria-label="Cobertura de seguridad">
      {header}
      <div className="coverageNote">
        <Info />
        <span>
          {external
            ? "Datos declarados por el archivo. Revisa la fecha y la fuente. Una IP por sí sola no identifica al equipo. El informe de red queda separado."
            : "Security Center vacío no confirma ausencia. Los indicios de Cortex necesitan validación. Los dictámenes de TI se consultan en Importadas."}
        </span>
        {external && !!files.length && (
          <button
            type="button"
            className="link"
            disabled={loading}
            onClick={() => {
              setFiles([]);
              setRange("");
              switchTo(false);
            }}
          >
            <X />
            Quitar lote
          </button>
        )}
      </div>
      {external && (
        <div className="offlineScope">
          <label className="rangeInput">
            <span>Segmento</span>
            <input
              aria-label="Segmento de las fichas importadas"
              type="search"
              maxLength={256}
              spellCheck={false}
              placeholder="Todo el lote · IP, CIDR o intervalo"
              autoComplete="off"
              value={limited ? "Alcance confirmado" : range}
              disabled={limited}
              aria-invalid={invalid && !limited}
              onChange={(e) => {
                setRange(e.target.value);
                move();
              }}
            />
          </label>
          {scan && files.length > 0 && (
            <label className="scopeMatch">
              <input
                type="checkbox"
                checked={limited}
                onChange={(e) => {
                  setScope(e.target.checked ? scan.preview.id : null);
                  move();
                }}
              />
              Solo IP del alcance actual
            </label>
          )}
          <output>
            {invalid && !limited
              ? segment
              : limited && scan
                ? `${scoped.count} de ${scan.preview.targets.length} IP coinciden`
                : segment && typeof segment !== "string"
                  ? `${unique} de ${segment.last - segment.first + 1} IP con ficha`
                  : `${unique} IP distintas`}
            {rows.length > 0 && ` · Fichas con antivirus registrado ${withProduct}/${rows.length}`}
          </output>
        </div>
      )}
      <div
        className="coverageScroll"
        key={[first, filter, sort, ascending, external, limited, range].join("-")}
      >
        <table aria-label="Evidencia de protección por equipo">
          <thead>
            <tr>
              {(Object.keys(columns) as Sort[]).map((k) => (
                <th
                  key={k}
                  scope="col"
                  aria-sort={sort === k ? (ascending ? "ascending" : "descending") : "none"}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setAscending(sort !== k || !ascending);
                      setSort(k);
                      move();
                    }}
                  >
                    {columns[k]}
                    {sort === k && (ascending ? <ArrowUp /> : <ArrowDown />)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.slice(first, first + pageSize).map((r) => {
              const open = detail === r;
              return (
                <Fragment key={JSON.stringify([r.device, r.ip, r.source, r.at])}>
                  <tr className={open ? "selected" : ""}>
                    <td>
                      <button
                        type="button"
                        className="expand"
                        aria-expanded={open}
                        aria-label={`Evidencia de ${r.device} ${r.ip ?? ""}`}
                        onClick={() => setDetail(open ? null : r)}
                      >
                        {open ? <ChevronDown /> : <ChevronRight />}
                        <span>{r.device}</span>
                      </button>
                    </td>
                    <td className="mono">{r.ip || "—"}</td>
                    <td>{value(r, "queryStatus")}</td>
                    <td className={tone(r, "antivirus")}>{value(r, "antivirus")}</td>
                    <td className="coverageProducts">{value(r, "products")}</td>
                    <td className={tone(r, "cortex")}>{value(r, "cortex")}</td>
                    <td className="coverageProducts">{value(r, "securityProducts")}</td>
                    <td>{value(r, "versions")}</td>
                    <td>{value(r, "serviceStates")}</td>
                    <td>{value(r, "source")}</td>
                    <td>{value(r, "at")}</td>
                  </tr>
                  {open && (
                    <tr className="coverageDetail">
                      <td colSpan={11}>
                        <strong>
                          {r.device} · {r.source}
                        </strong>
                        <p>{r.evidence}</p>
                        {r.extended?.map((line) => (
                          <p key={line}>{line}</p>
                        ))}
                        {external && (
                          <p>
                            {r.complete
                              ? "Verificación completa declarada por la fuente."
                              : "Sin dictamen completo."}{" "}
                            Origen del archivo sin autenticar.
                          </p>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {!shown.length && (
          <div className="empty">
            <Info />
            <span>
              {rows.length
                ? "Sin coincidencias. Revisa el filtro o la búsqueda."
                : external && invalid && !limited
                  ? "Corrige el segmento para ver los registros."
                  : limited
                    ? "Ninguna ficha coincide con las IP del alcance actual."
                    : external
                      ? files.length
                        ? "Ninguna IP del lote coincide con este segmento. Revisa el rango o limpia el campo."
                        : "Importa fichas JSON v1 o una tabla de equipos. Una tabla de nombres e IP por sí sola no aporta evidencia de antivirus."
                      : "Aún no hay IP examinadas. Puedes abrir un lote de TI o guardar fichas desde Este equipo."}
            </span>
          </div>
        )}
      </div>
      <div className="paging">
        <output className="origin">
          {shown.length} de {rows.length} {external ? "fichas importadas" : "IP examinadas"} ·{" "}
          {external ? "Solo en memoria" : "Última lectura por IP"}
        </output>
        {shown.length > pageSize && (
          <>
            {first + 1}–{Math.min(first + pageSize, shown.length)}
            <button
              type="button"
              className="icon"
              aria-label="Página anterior"
              disabled={!first}
              onClick={() => move(first / pageSize - 1)}
            >
              <ChevronLeft />
            </button>
            <button
              type="button"
              className="icon"
              aria-label="Página siguiente"
              disabled={first + pageSize >= shown.length}
              onClick={() => move(first / pageSize + 1)}
            >
              <ChevronRight />
            </button>
          </>
        )}
      </div>
    </section>
  );
}
