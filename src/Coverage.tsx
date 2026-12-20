import { useMemo, useRef, useState, Fragment } from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  FileUp,
  Info,
  Search,
  X,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { type Scan, timestamp } from "./model";
import {
  avNames,
  cortexNames,
  filters,
  filterCoverage,
  fromScan,
  matchesCoverage,
  scopeMatches,
  readBatch,
  type CoverageFilter,
  type CoverageRow,
} from "./coverageModel";
import "./coverage.css";

const pageSize = 100;
const columns = {
  device: "Equipo",
  ip: "IP",
  cortex: "Cortex XDR",
  antivirus: "Antivirus",
  products: "Productos registrados",
  at: "Fecha de inventario",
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
      return cortexNames[row.cortex];
    case "products":
      return row.products.join(", ") || "—";
    default:
      return row[key] || "—";
  }
}
function tone(row: CoverageRow, key: Sort) {
  if (key !== "cortex" && key !== "antivirus") return "";
  const state = row[key];
  return state === "notDetected"
    ? "caution"
    : state === "registered" || state === "installed"
      ? "positive"
      : "unverified";
}
export function Coverage({ scan }: { scan: Scan | null }) {
  const [files, setFiles] = useState<CoverageRow[]>([]);
  const [external, setExternal] = useState(false);
  const [scope, setScope] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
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
  const rows = external ? (limited ? scoped.rows : files) : current;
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
    setExternal(imports);
    setScope(null);
    setFilter("all");
    setQuery("");
    setError("");
    move();
  }
  async function load(batch: File[]) {
    if (!batch.length || loading) return;
    setLoading(true);
    setError("");
    try {
      const parsed = await readBatch(batch);
      setFiles(parsed);
      switchTo(true);
    } catch (err) {
      setError(
        (err instanceof Error ? err.message : "Error de importación.") +
          " Se conservan los datos previos.",
      );
    } finally {
      setLoading(false);
    }
  }
  return (
    <section className="coverage" aria-label="Cobertura de seguridad">
      <div className="coverageHeading">
        <div>
          <h1>Cobertura de Cortex y antivirus</h1>
          <p>Consulta la evidencia por equipo sin iniciar conexiones.</p>
        </div>
        <input
          type="file"
          hidden
          ref={fileInput}
          multiple
          accept=".json,application/json"
          aria-label="Fichas JSON de cobertura"
          onChange={(e) => {
            const batch = Array.from(e.target.files ?? []);
            e.target.value = "";
            void load(batch);
          }}
        />
        <button
          type="button"
          className="primary"
          disabled={loading}
          onClick={() => fileInput.current?.click()}
        >
          <FileUp /> {loading ? "Leyendo…" : files.length ? "Reemplazar lote…" : "Importar fichas…"}
        </button>
      </div>
      <div className="bar">
        <div className="sheets">
          <button type="button" aria-pressed={!external} onClick={() => switchTo(false)}>
            Escaneo ({current.length})
          </button>
          <button type="button" aria-pressed={external} onClick={() => switchTo(true)}>
            Importadas ({files.length})
          </button>
        </div>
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
              aria-label="Buscar equipo, IP, fuente o antivirus"
              placeholder="Equipo, IP, fuente o antivirus"
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                move();
              }}
            />
          </div>
        </div>
      </div>
      {error && (
        <div role="alert" className="alert">
          {error}
        </div>
      )}
      <div className="coverageNote">
        <Info />
        <span>
          {external
            ? "Los resultados de TI son declaraciones del archivo, sin verificación independiente. Revisa la fuente y la fecha. El lote queda separado del informe de red."
            : "Security Center vacío no confirma ausencia. Los indicios de Cortex necesitan validación. Los dictámenes de TI se consultan en Importadas."}
        </span>
        {external && !!files.length && (
          <button
            type="button"
            className="link"
            disabled={loading}
            onClick={() => {
              setFiles([]);
              switchTo(false);
            }}
          >
            <X />
            Quitar lote
          </button>
        )}
      </div>
      {external && files.length > 0 && scan && (
        <label className="scopeMatch">
          <input
            type="checkbox"
            checked={limited}
            onChange={(e) => {
              setScope(e.target.checked ? scan.preview.id : null);
              move();
            }}
          />
          Solo IP del alcance actual · {scoped.count} de {scan.preview.targets.length} IP coinciden. La
          coincidencia de IP no confirma la identidad del equipo.
        </label>
      )}
      <div
        className="coverageScroll"
        key={[first, filter, sort, ascending, external, limited].join("-")}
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
                    <td className={tone(r, "cortex")}>{value(r, "cortex")}</td>
                    <td className={tone(r, "antivirus")}>{value(r, "antivirus")}</td>
                    <td className="coverageProducts">{value(r, "products")}</td>
                    <td>{value(r, "at")}</td>
                  </tr>
                  {open && (
                    <tr className="coverageDetail">
                      <td colSpan={6}>
                        <strong>
                          {r.device} · {r.source}
                        </strong>
                        <p>{r.evidence}</p>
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
                : limited
                  ? "Ninguna ficha coincide con las IP del alcance actual."
                  : external
                    ? "Importa fichas JSON v1 de TI o de Este equipo. Puedes elegir varios archivos a la vez."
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
