import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  List,
  Monitor,
  MonitorOff,
  Search,
  Star,
  TriangleAlert,
  ListFilter,
  Info,
  Check,
} from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import {
  active,
  labels,
  totals,
  visible,
  timestamp,
  type Filter,
  type Row,
  type Scan,
  type Sort,
} from "./model";

function Device({ row }: { row: Row }) {
  const state = row.result.state;
  return (
    <span className={`device ${state}`}>
      {state === "observed" ? <Monitor /> : state === "error" ? <TriangleAlert /> : <MonitorOff />}
      {state === "observed" ? "Observada" : state === "error" ? "Error" : "Sin respuesta"}
    </span>
  );
}
function Evidence({ row, scan }: { row: Row; scan: Scan }) {
  const result = row.result;
  return (
    <dl aria-label={`Evidencia de ${row.ip}`}>
      <div>
        <dt>ICMP</dt>
        <dd>
          {result.state === "observed"
            ? `Respuesta en ${result.latency} ms`
            : result.state === "error"
              ? result.reason
              : "Sin respuesta del destino. Puede haber filtros de red."}
        </dd>
      </div>
      <div>
        <dt>MAC · Vecinos de Windows</dt>
        <dd>{result.state === "observed" ? (result.mac ?? "Sin entrada válida") : "Sin consultar"}</dd>
      </div>
      <div>
        <dt>Interfaz de origen</dt>
        <dd>
          {scan.preview.interface.name} · {scan.preview.interface.ip}
        </dd>
      </div>
      <div>
        <dt>Cortex XDR y servicios</dt>
        <dd>Sin verificar en modo rápido</dd>
      </div>
    </dl>
  );
}

const pageSize = 100;
const filters: Filter[] = ["all", "observed", "noResponse", "error"];
const empty: Row[] = [];
export function Results({ scan }: { scan: Scan | null }) {
  const rows = scan?.snapshot.rows ?? empty;
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("ip");
  const [ascending, setAscending] = useState(true);
  const [page, setPage] = useState(0);
  const [detail, setDetail] = useState("");
  const [favorites, setFavorites] = useState(new Set<string>());
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [copied, setCopied] = useState("");
  const [copyError, setCopyError] = useState(false);
  const subset = useMemo(
    () => (onlyFavorites ? rows.filter((r) => favorites.has(r.ip)) : rows),
    [onlyFavorites, rows, favorites],
  );
  const counts = useMemo(() => totals(subset), [subset]);
  const list = useMemo(
    () => visible(subset, filter, query, sort, ascending),
    [subset, filter, query, sort, ascending],
  );
  const pages = Math.ceil(list.length / pageSize);
  const current = Math.max(0, Math.min(page, pages - 1));
  function reset() {
    setPage(0);
    setDetail("");
  }
  function changeList(stars: boolean) {
    setOnlyFavorites(stars);
    setFilter("all");
    setQuery("");
    reset();
  }
  function star(ip: string) {
    const next = new Set(favorites);
    if (next.has(ip)) next.delete(ip);
    else next.add(ip);
    setFavorites(next);
  }
  async function copy(ip: string) {
    setCopyError(false);
    try {
      await navigator.clipboard.writeText(ip);
      setCopied(ip);
      window.setTimeout(() => setCopied((prev) => (prev === ip ? "" : prev)), 1800);
    } catch {
      setCopyError(true);
    }
  }
  function column(key: Sort, title: string) {
    return (
      <th scope="col" aria-sort={sort === key ? (ascending ? "ascending" : "descending") : "none"}>
        <button
          type="button"
          onClick={() => {
            setAscending(sort !== key || !ascending);
            setSort(key);
            reset();
          }}
        >
          {title}
          {sort === key ? ascending ? <ArrowUp /> : <ArrowDown /> : null}
        </button>
      </th>
    );
  }
  const isEmpty = !list.length;
  return (
    <section className="results" aria-label="Resultados">
      <div className="bar">
        <div className="sheets">
          <button type="button" aria-pressed={!onlyFavorites} onClick={() => changeList(false)}>
            <List />
            Resultados ({rows.length})
          </button>
          <button
            type="button"
            aria-pressed={onlyFavorites}
            onClick={() => changeList(true)}
            title="Solo del escaneo actual"
          >
            <Star />
            Favoritos ({favorites.size})
          </button>
        </div>
        <div className="tools">
          <div className="control">
            <ListFilter />
            <select
              aria-label="Filtrar por estado"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value as Filter);
                reset();
              }}
            >
              {filters.map((key) => (
                <option key={key} value={key}>
                  {key === "all" ? "Todos los estados" : labels[key]} ({counts[key]})
                </option>
              ))}
            </select>
          </div>
          <div className="control">
            <Search />
            <input
              aria-label="Buscar por IP o MAC"
              type="search"
              value={query}
              placeholder="Buscar por IP o MAC"
              onChange={(e) => {
                setQuery(e.target.value);
                reset();
              }}
            />
          </div>
        </div>
      </div>
      {copyError && (
        <div role="alert" className="alert">
          No se pudo copiar. Selecciona la dirección IP y usa Ctrl+C.
        </div>
      )}
      <div className="gridScroll" key={`${current}-${filter}-${sort}-${ascending}-${onlyFavorites}`}>
        <table aria-label="Observaciones del escaneo rápido">
          <thead>
            <tr>
              <th scope="col">Estado</th>
              {column("ip", "Dirección IP")}
              <th scope="col">Dirección MAC</th>
              {column("latency", "Latencia")}
              <th scope="col">Cortex XDR</th>
              {column("at", "Última consulta")}
              <th scope="col" className="actions">
                <span className="sr">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {list.slice(current * pageSize, (current + 1) * pageSize).map((row) => {
              const open = detail === row.ip;
              const favorite = favorites.has(row.ip);
              return (
                <Fragment key={row.ip}>
                  <tr className={open ? "selected" : ""}>
                    <td>
                      <button
                        type="button"
                        className="expand"
                        aria-expanded={open}
                        aria-label={`${open ? "Ocultar" : "Ver"} evidencia de ${row.ip}, ${row.result.state === "observed" ? "observada" : row.result.state === "error" ? "error" : "sin respuesta"}`}
                        onClick={() => setDetail(open ? "" : row.ip)}
                      >
                        {open ? <ChevronDown /> : <ChevronRight />}
                        <Device row={row} />
                      </button>
                    </td>
                    <td className="mono">{row.ip}</td>
                    <td className="mono">
                      {row.result.state === "observed" ? (row.result.mac ?? "—") : "—"}
                    </td>
                    <td>{row.result.state === "observed" ? `${row.result.latency} ms` : "—"}</td>
                    <td className="unverified">Sin verificar</td>
                    <td>{timestamp(row.at)}</td>
                    <td className="actions">
                      <button
                        className="icon"
                        type="button"
                        title={favorite ? "Quitar de favoritos" : "Añadir a favoritos"}
                        aria-pressed={favorite}
                        aria-label={`Favorito ${row.ip}`}
                        onClick={() => star(row.ip)}
                      >
                        <Star fill={favorite ? "currentColor" : "none"} />
                      </button>
                      <button
                        className="icon"
                        type="button"
                        title="Copiar IP"
                        aria-label={`Copiar IP ${row.ip}`}
                        onClick={() => void copy(row.ip)}
                      >
                        {copied === row.ip ? <Check /> : <Copy />}
                      </button>
                    </td>
                  </tr>
                  {open && scan && (
                    <tr className="evidence">
                      <td colSpan={7}>
                        <Evidence row={row} scan={scan} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {isEmpty && (
          <div className="empty">
            <Info />
            <span>
              {onlyFavorites && !favorites.size
                ? "Usa la estrella de una fila para guardarla aquí durante este escaneo."
                : !scan
                  ? "Selecciona una interfaz e indica el rango IPv4. Al pulsar Escanear podrás revisar y confirmar el alcance."
                  : !rows.length
                    ? active(scan.snapshot)
                      ? "Esperando respuestas…"
                      : "El escaneo terminó sin observaciones."
                    : "Sin coincidencias. Prueba con otro estado o borra la búsqueda."}
            </span>
          </div>
        )}
      </div>
      <span className="sr" role="log">
        {copied ? `Dirección copiada ${copied}` : ""}
      </span>
      {scan && (
        <div className="paging">
          <span className="origin">
            {scan.preview.interface.name} · {scan.preview.interface.ip}/{scan.preview.interface.prefix} ·
            ICMP · {scan.preview.targets.length} IP confirmadas
          </span>
          {pages > 1 && (
            <>
              <span>
                {current * pageSize + 1}–{Math.min((current + 1) * pageSize, list.length)} de{" "}
                {list.length}
              </span>
              <button
                className="icon"
                type="button"
                aria-label="Página anterior"
                disabled={current === 0}
                onClick={() => {
                  setPage(current - 1);
                  setDetail("");
                }}
              >
                <ChevronLeft />
              </button>
              <button
                type="button"
                className="icon"
                aria-label="Página siguiente"
                disabled={current + 1 >= pages}
                onClick={() => {
                  setPage(current + 1);
                  setDetail("");
                }}
              >
                <ChevronRight />
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
