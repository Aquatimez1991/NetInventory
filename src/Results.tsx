import {
  Columns3,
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
import { Fragment, useEffect, useRef, useMemo, useState } from "react";
import {
  active,
  eligibleBatchTargets,
  fields,
  inventoryTotals,
  matches,
  modes,
  labels,
  totals,
  visible,
  timestamp,
  type Filter,
  type Row,
  type Scan,
  type Sort,
} from "./model";
import { InventoryDetail } from "./Inventory";
import { fileReferences, avNames, cortexNames, type CoverageRow } from "./coverageModel";
import { targetLabel } from "./segment";

function Device({ row }: { row: Row }) {
  const state = row.result.state;
  return (
    <span className={`device ${state}`}>
      {state === "observed" ? <Monitor /> : state === "error" ? <TriangleAlert /> : <MonitorOff />}
      {state === "observed" ? "Respondió" : state === "error" ? "Error" : "Sin respuesta"}
    </span>
  );
}
function Evidence({ row, scan, references }: { row: Row; scan: Scan; references?: CoverageRow[] }) {
  const result = row.result;
  return (
    <div className="rowDetail">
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
          <dt>{scan.preview.interface.ip === row.ip ? "Nombre local" : "Nombre · Caché DNS"}</dt>
          <dd>{row.hint || "Sin nombre disponible"}</dd>
        </div>
      </dl>
      {references && (
        <section className="fileEvidence" aria-label="Fichas de archivo por dirección">
          <strong>Archivo · Coincidencia de IP, identidad sin verificar</strong>
          {references.map((record) => (
            <div key={JSON.stringify([record.ip, record.device, record.at, record.source])}>
              <p>
                <strong>{record.device}</strong> · {record.source} ·{" "}
                {record.at ? timestamp(record.at) : "Sin fecha"}
              </p>
              <p>
                Antivirus · {record.products.join(", ") || avNames[record.antivirus]} · Cortex XDR ·{" "}
                {cortexNames[record.cortex]}
              </p>
              <p>{record.evidence}</p>
              {record.extended?.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          ))}
        </section>
      )}
      {row.diagnostic ? (
        <InventoryDetail diagnostic={row.diagnostic} />
      ) : (
        <p className="rowMessage">
          {row.pending
            ? "Consultando Windows…"
            : (row.issue ??
              "Sin lectura directa de Windows. Usa Consultar para solicitarla con tu sesión.")}
        </p>
      )}
    </div>
  );
}

const columns = {
  name: "Nombre",
  antivirus: "Antivirus",
  os: "Sistema operativo",
  mac: "MAC",
  manufacturer: "Fabricante",
  cortex: "Cortex XDR",
  version: "Versión",
  service: "Servicios",
  verification: "Verificación",
  latency: "Latencia",
  at: "Última consulta",
};
type Column = keyof typeof columns;
const pageSize = 256;
const filters: Filter[] = [
  "all",
  "observed",
  "noResponse",
  "error",
  "checked",
  "incomplete",
  "indications",
  "unchecked",
];
const empty: Row[] = [];
export function Results({
  scan,
  files,
  disabled,
  verify,
  openBatch,
  lastRead,
  reviewSelected,
}: {
  scan: Scan | null;
  files: CoverageRow[];
  disabled: boolean;
  verify: (ip: string) => void;
  openBatch?: () => void;
  lastRead: { ip: string; token: number } | null;
  reviewSelected: (ips: string[]) => void;
}) {
  const [picker, setPicker] = useState(false);
  const [hidden, hide] = useState(
    () => new Set<Column>(scan && scan.preview.mode !== "quick" ? [] : ["version", "service", "at"]),
  );
  function toggleColumn(key: Column) {
    const next = new Set(hidden);
    if (next.has(key)) next.delete(key);
    else {
      next.add(key);
      if (key === sort) {
        setSort("ip");
        setAscending(true);
        reset();
      }
    }
    hide(next);
  }
  const [selection, setSelection] = useState(new Set<string>());
  function toggle(ips: string[], checked: boolean) {
    const next = new Set(selection);
    for (const ip of ips)
      if (checked) next.add(ip);
      else next.delete(ip);
    setSelection(next);
  }
  const rows = scan?.snapshot.rows ?? empty;
  const preview = scan?.preview;
  const references = useMemo(
    () => (preview ? fileReferences(preview, files) : new Map<string, CoverageRow[]>()),
    [preview, files],
  );
  const withFile = references.size > 0;
  const matched = rows.filter((row) => references.has(row.ip)).length;
  const batchCount = useMemo(
    () => (scan && !active(scan.snapshot) ? eligibleBatchTargets(scan, files, "security").targets.length : 0),
    [scan, files],
  );
  const inventory = useMemo(() => inventoryTotals(rows), [rows]);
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
    () => visible(subset, filter, query, sort, ascending, references),
    [subset, filter, query, sort, ascending, references],
  );
  const pages = Math.ceil(list.length / pageSize);
  const current = Math.max(0, Math.min(page, pages - 1));
  const pageRows = list.slice(current * pageSize, (current + 1) * pageSize);
  const handled = useRef<typeof lastRead>(null);
  useEffect(() => {
    if (!lastRead || lastRead === handled.current) return;
    handled.current = lastRead;
    const row = rows.find((r) => r.ip === lastRead.ip);
    if (!row) return;
    const index = list.findIndex((r) => r.ip === lastRead.ip);
    if (index >= 0) setPage(Math.floor(index / pageSize));
    else {
      const fullIndex = visible(rows, "all", "", sort, ascending).findIndex((r) => r.ip === lastRead.ip);
      setPage(Math.floor(fullIndex / pageSize));
      setFilter("all");
      setQuery("");
      setOnlyFavorites(false);
    }
    setDetail(lastRead.ip);
    const frame = requestAnimationFrame(() =>
      document
        .getElementById(`inventory-${lastRead.ip}`)
        ?.scrollIntoView({ block: "nearest", inline: "start" }),
    );
    return () => cancelAnimationFrame(frame);
  }, [lastRead, rows, sort, ascending, list]);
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
          <button
            type="button"
            aria-pressed={!onlyFavorites && filter !== "observed"}
            onClick={() => changeList(false)}
          >
            <List />
            Todas ({rows.length})
          </button>
          <button
            type="button"
            aria-pressed={!onlyFavorites && filter === "observed"}
            onClick={() => {
              changeList(false);
              setFilter("observed");
            }}
          >
            <Monitor /> Con respuesta ({rows.filter((r) => r.result.state === "observed").length})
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
          <button
            className="icon columnsBtn"
            title="Elegir columnas"
            aria-label="Elegir columnas"
            aria-expanded={picker}
            type="button"
            onClick={() => setPicker((v) => !v)}
          >
            <Columns3 />
          </button>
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
                  {key === "all" ? "Todos los estados" : labels[key]} (
                  {key in counts
                    ? counts[key as keyof typeof counts]
                    : subset.filter((r) => matches(r, key)).length}
                  )
                </option>
              ))}
            </select>
          </div>
          <div className="control">
            <Search />
            <input
              aria-label="IP, MAC, nombre, SO, antivirus o estado"
              type="search"
              value={query}
              placeholder="IP, nombre, MAC o antivirus"
              onChange={(e) => {
                setQuery(e.target.value);
                reset();
              }}
            />
          </div>
        </div>
      </div>
      {picker && (
        <fieldset className="columns" aria-label="Columnas visibles">
          {(Object.keys(columns) as Column[]).map((key) => (
            <label key={key}>
              <input type="checkbox" checked={!hidden.has(key)} onChange={() => toggleColumn(key)} />
              {columns[key]}
            </label>
          ))}
          <button type="button" className="link" onClick={() => hide(new Set())}>
            Mostrar todas
          </button>
          <button type="button" className="link" onClick={() => setPicker(false)}>
            Listo
          </button>
        </fieldset>
      )}
      {selection.size > 0 && (
        <div className="selection">
          <span>{selection.size} IP seleccionadas</span>
          <button type="button" onClick={() => reviewSelected([...selection])} disabled={disabled}>
            Reescanear selección
          </button>
          <button
            type="button"
            disabled={disabled}
            className="link"
            onClick={() => setSelection(new Set())}
          >
            Quitar selección
          </button>
        </div>
      )}
      {batchCount > 0 && openBatch && (
        <div className="selection">
          <span>{batchCount} equipos con FQDN en el lote importado</span>
          <button type="button" disabled={disabled} onClick={openBatch}>
            Consultar lote autorizado…
          </button>
        </div>
      )}
      {copyError && (
        <div role="alert" className="alert">
          No se pudo copiar. Selecciona la dirección IP y usa Ctrl+C.
        </div>
      )}
      <div className="gridScroll" key={`${current}-${filter}-${sort}-${ascending}-${onlyFavorites}`}>
        <table aria-label="Observaciones de red e inventario">
          <thead>
            <tr>
              <th scope="col" className="checkCell">
                <input
                  type="checkbox"
                  aria-label="Seleccionar página"
                  disabled={disabled || !pageRows.length}
                  checked={!!pageRows.length && pageRows.every((r) => selection.has(r.ip))}
                  onChange={(e) =>
                    toggle(
                      pageRows.map((r) => r.ip),
                      e.target.checked,
                    )
                  }
                />
              </th>
              <th scope="col">Red · ICMP</th>
              {column("ip", "IP")}
              {withFile && <th scope="col">Ficha · Archivo</th>}
              <th scope="col">Windows</th>
              {!hidden.has("name") && column("name", "Nombre")}
              {!hidden.has("antivirus") &&
                column("antivirus", withFile ? "Antivirus · Directo" : "Antivirus")}
              {!hidden.has("os") && column("os", "SO")}
              {!hidden.has("mac") && <th scope="col">MAC</th>}
              {!hidden.has("manufacturer") && column("manufacturer", "Fabricante")}
              {!hidden.has("cortex") && column("cortex", "Cortex XDR")}
              {!hidden.has("version") && column("version", "Versión")}
              {!hidden.has("service") && column("service", "Servicios")}
              {!hidden.has("verification") && column("verification", "Verificación")}
              {!hidden.has("latency") && column("latency", "Latencia")}
              {!hidden.has("at") && column("at", "Última consulta")}
              <th scope="col" className="actions">
                <span className="sr">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row) => {
              const values = fields(row);
              const records = references.get(row.ip);
              const summary =
                records &&
                (records.length === 1
                  ? [records[0].device, ...records[0].products].join(" · ")
                  : `${records.length} fichas`);
              const open = detail === row.ip;
              const favorite = favorites.has(row.ip);
              return (
                <Fragment key={row.ip}>
                  <tr
                    id={`inventory-${row.ip}`}
                    className={open || selection.has(row.ip) ? "selected" : ""}
                  >
                    <td className="checkCell">
                      <input
                        type="checkbox"
                        aria-label={`Seleccionar ${row.ip}`}
                        disabled={disabled}
                        checked={selection.has(row.ip)}
                        onChange={(e) => toggle([row.ip], e.target.checked)}
                      />
                    </td>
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
                    {withFile && (
                      <td className="fileCell">
                        {records ? (
                          <button
                            type="button"
                            className="link"
                            title={summary}
                            aria-expanded={open}
                            aria-label={`Ficha de archivo de ${row.ip}, ${summary}`}
                            onClick={() => setDetail(open ? "" : row.ip)}
                          >
                            <span>{summary}</span>
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                    )}
                    <td>
                      <button
                        type="button"
                        className="link"
                        disabled={disabled}
                        aria-label={`Consultar inventario de ${row.ip}`}
                        onClick={() => verify(row.ip)}
                      >
                        {row.pending
                          ? "Leyendo…"
                          : row.diagnostic
                            ? `${modes[row.diagnostic.report.mode]}…`
                            : "Consultar…"}
                      </button>
                    </td>
                    {!hidden.has("name") && (
                      <td className="clip" title={values.name || "Nombre sin confirmar"}>
                        {values.name ||
                          (row.result.state === "observed" ? (
                            <span className="unverified">{row.ip}</span>
                          ) : (
                            "—"
                          ))}
                      </td>
                    )}
                    {!hidden.has("antivirus") && (
                      <td className="clip" title={values.antivirus}>
                        {values.antivirus}
                      </td>
                    )}
                    {!hidden.has("os") && (
                      <td className="clip" title={values.os}>
                        {values.os || "—"}
                      </td>
                    )}
                    {!hidden.has("mac") && (
                      <td className="mono">
                        {row.result.state === "observed" ? (row.result.mac ?? "—") : "—"}
                      </td>
                    )}
                    {!hidden.has("manufacturer") && (
                      <td className="clip" title={values.manufacturer}>
                        {values.manufacturer || "—"}
                      </td>
                    )}
                    {!hidden.has("cortex") && (
                      <td
                        className={row.diagnostic ? "caution" : "unverified"}
                        title={
                          row.diagnostic?.report.contradiction
                            ? "Evidencias contradictorias entre fuentes. Requiere revisión manual."
                            : row.diagnostic
                              ? "Indicios por nombre. Instalación no concluyente."
                              : "Sin datos de inventario."
                        }
                      >
                        {values.cortex}
                      </td>
                    )}
                    {!hidden.has("version") && (
                      <td className="clip" title={values.version}>
                        {values.version || "—"}
                      </td>
                    )}
                    {!hidden.has("service") && (
                      <td className="clip" title={values.service}>
                        {values.service || "—"}
                      </td>
                    )}
                    {!hidden.has("verification") && (
                      <td
                        className={
                          row.diagnostic?.report.inventory === "success"
                            ? "positive"
                            : row.diagnostic || row.issue
                              ? "caution"
                              : "unverified"
                        }
                      >
                        {values.verification}
                      </td>
                    )}
                    {!hidden.has("latency") && (
                      <td>{row.result.state === "observed" ? `${row.result.latency} ms` : "—"}</td>
                    )}
                    {!hidden.has("at") && <td>{timestamp(row.diagnostic?.at ?? row.at)}</td>}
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
                      <td colSpan={5 + Number(withFile) + Object.keys(columns).length - hidden.size}>
                        <Evidence row={row} scan={scan} references={records} />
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
                  ? "Escribe un segmento privado conectado. Escanear abre la vista previa para confirmar las IP y la interfaz."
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
            <strong>{targetLabel(scan.preview.targets)}</strong> · {scan.preview.interface.name} ·{" "}
            {modes[scan.preview.mode]} · Windows
            {" · "}Completas {inventory.complete} · Parciales {inventory.partial} · Fallidas{" "}
            {inventory.failed} · Sin consultar {inventory.unchecked}
            {inventory.pending > 0 && ` · ${inventory.pending} en curso`}
            {scan.preview.mode !== "quick" &&
              (files.length
                ? ` · Archivo · ${matched} de ${rows.length} IP examinadas con ficha`
                : " · Sin fichas de archivo")}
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
