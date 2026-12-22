import {
  CircleHelp,
  FileText,
  FileDown,
  Shield,
  Moon,
  Sun,
  Monitor,
  Radar,
  ShieldCheck,
  Network,
  RefreshCw,
  ScanLine,
  Pause,
  Play,
  Square,
  X,
  TriangleAlert,
  Timer,
  Activity,
} from "lucide-react";
import { type ReactNode, useState, useEffect, useRef, useCallback } from "react";
import {
  accept,
  active,
  duration,
  eligibleBatchTargets,
  failure,
  isFqdnCandidate,
  phases,
  applyRead,
  localReading,
  modes,
  type Mode,
  type InventoryMode,
  type Target,
  subnet,
  type Gateway,
  type Edition,
  type Network as Adapter,
  type Preview,
  type Action,
  type Scan,
  type Diagnostic,
} from "./model";
import { Results } from "./Results";
import { Coverage } from "./Coverage";
import { fileReferences, type CoverageRow } from "./coverageModel";
import { readInventory } from "./assetTable";
import { InventoryFileButton } from "./InventoryFileButton";
import { localAdapters, localSpec, parseSegment, type Segment, targetLabel } from "./segment";
import { ModePicker, InventoryDetail, modeHelp, scanHelp, TargetFields } from "./Inventory";
import "./style.css";

export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      aria-labelledby="dialog-title"
    >
      <header>
        <h2 id="dialog-title">{title}</h2>
        <button type="button" className="icon" aria-label="Cerrar" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
function ExportDialog({ scan, api, close }: { scan: Scan; api: Gateway; close: () => void }) {
  const [format, setFormat] = useState<"pdf" | "docx" | "csv">("pdf");
  const [edition, setEdition] = useState<Edition>("executive");
  const isCsv = format === "csv";
  const technical = !isCsv && edition === "technical";
  const rows = scan.snapshot.rows;
  const attempts = rows.filter((row) => row.diagnostic || row.issue).length;
  const [writing, setWriting] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  async function save() {
    if (writing) return;
    setWriting(true);
    setError("");
    setNotice("");
    try {
      const saved = isCsv
        ? await api.exportCsv(scan.preview.id)
        : await api.exportReport(scan.preview.id, format, edition);
      setNotice(saved ? "Informe guardado." : "Guardado cancelado.");
    } catch (err) {
      setError(failure(err));
    } finally {
      setWriting(false);
    }
  }
  return (
    <Modal
      title="Exportar informe"
      close={() => {
        if (!writing) close();
      }}
    >
      <p>
        <strong>{phases[scan.snapshot.phase]}</strong> · {scan.snapshot.rows.length} de{" "}
        {scan.preview.targets.length} IP examinadas.
      </p>
      <fieldset
        className="reportChoice"
        disabled={writing || isCsv}
        onChange={() => {
          setNotice("");
          setError("");
        }}
      >
        <legend>Contenido</legend>
        <label>
          <input
            type="radio"
            name="edition"
            checked={!technical}
            onChange={() => setEdition("executive")}
          />
          <span>
            <strong>Ejecutivo</strong>Panel de red y antivirus, indicios de Cortex XDR y acción
            recomendada. Sin IP ni nombres.
          </span>
        </label>
        <label>
          <input
            type="radio"
            name="edition"
            disabled={!rows.length}
            checked={technical}
            onChange={() => setEdition("technical")}
          />
          <span>
            <strong>Ejecutivo con anexo técnico</strong>Agrega una fila por IP examinada con nombre,
            sistema, antivirus registrados, evidencia de Cortex y estado de consulta.
          </span>
        </label>
      </fieldset>
      <div className="reportHint">
        {attempts ? (
          <p>
            <strong>
              {attempts} de {rows.length} IP con consulta de inventario.
            </strong>{" "}
            Una fuente vacía o inaccesible no acredita ausencia de antivirus.
          </p>
        ) : rows.length ? (
          <p>
            Sin inventario. Para incluir productos, usa <strong>Consultar…</strong> en la tabla y elige
            Seguridad o Completo.
          </p>
        ) : (
          <p>No hay filas para el anexo. El panel mostrará las direcciones pendientes.</p>
        )}
        {(technical || isCsv) && (
          <p className="caution">
            <TriangleAlert /> Contiene identificadores de red. Guárdalo solo en una carpeta autorizada.
          </p>
        )}
      </div>
      <label className="format">
        Formato del informe
        <select
          value={format}
          disabled={writing}
          onChange={(e) => {
            const next = e.target.value;
            setFormat(next === "pdf" ? "pdf" : next === "csv" ? "csv" : "docx");
            setNotice("");
            setError("");
          }}
        >
          <option value="pdf">PDF</option>
          <option value="docx">Word editable (.docx)</option>
          <option value="csv">CSV tabular UTF-8 (.csv)</option>
        </select>
      </label>
      <p>
        {isCsv
          ? "Exporta todas las filas examinadas con estado de consulta, fuente, fecha UTC, antivirus, versión, servicio y protección contra fórmulas. Sin fichas importadas."
          : "Se incluye todo el escaneo y las lecturas directas, sin filtros ni fichas de archivo."}{" "}
        Usa un nombre de archivo nuevo.
      </p>
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      <output>{notice}</output>
      <footer>
        <button type="button" disabled={writing} onClick={close}>
          Cerrar
        </button>
        <button type="button" className="primary" disabled={writing} onClick={() => void save()}>
          {writing ? "Guardando…" : "Guardar como…"}
        </button>
      </footer>
    </Modal>
  );
}

function Help({ close }: { close: () => void }) {
  return (
    <Modal title="Guía rápida" close={close}>
      <h3>1. Escribe un segmento autorizado</h3>
      <p>
        La opción Automática identifica la interfaz privada que contiene el rango. Si hay varias
        coincidencias, elige una. Para revisar datos de otro segmento, usa Cobertura → Importadas.
      </p>
      <h3>2. Confirma el alcance</h3>
      <p>
        Usa una IP, una red CIDR alineada o un intervalo conectado directamente. Un /24 incluye las 254
        direcciones de host. Puedes abreviar el último octeto.
      </p>
      <pre>
        192.168.1.8{"\n"}192.168.1.0/24{"\n"}192.168.1.1-254
      </pre>
      <p>
        Hasta 1024 IP únicas. Se excluyen red y difusión en CIDR salvo /31 y /32. Revisa la lista antes
        de confirmar. El botón Subred rellena el CIDR de la interfaz sin iniciar consultas.
      </p>
      <h3>3. Interpreta la evidencia</h3>
      <p>
        Rápido comprueba ICMP y consulta las cachés locales de vecinos y DNS. «Sin respuesta» también
        puede significar que se filtra ICMP. La MAC depende de la caché de vecinos.
      </p>
      <p>
        Seguridad y Completo muestran las fichas de archivo que coinciden con cada IP examinada. Completo
        añade los datos ampliados disponibles. Si la estación está en el alcance, se lee localmente al
        finalizar. Para una lectura directa de otro equipo, usa «Consultar…» en su fila. Solo esa
        consulta requiere el nombre DNS del equipo y WinRM con Kerberos. Una coincidencia de IP no
        confirma la identidad ni la protección del equipo.
      </p>
      <h3>4. Redes mixtas</h3>
      <p>
        En «Este equipo», revisa Windows y guarda una ficha JSON. En «Cobertura», importa una o varias
        fichas autorizadas. Puedes buscar el nombre de un antivirus. Solo los archivos que declaran una
        verificación completa pueden indicar un producto no detectado por TI.
      </p>
      <p>
        En «Cobertura → Por sede», elige el escaneo o el lote importado y selecciona una red /24.
        Las 254 direcciones posibles incluyen IP que podrían estar libres. El resumen distingue las IP
        con evidencia de antivirus de las que quedan sin verificar.
      </p>
    </Modal>
  );
}

function Review({
  preview,
  files,
  confirm,
  close,
  busy,
}: {
  preview: Preview;
  files: CoverageRow[];
  confirm: (replacement: CoverageRow[] | null) => void;
  close: () => void;
  busy: boolean;
}) {
  const [checked, setChecked] = useState(false);
  const [replacement, setReplacement] = useState<CoverageRow[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { mode, targets } = preview;
  const local = localReading(preview);
  const batch = replacement ?? files;
  const matches = fileReferences(preview, batch).size;
  const locked = busy || loading;
  async function attach(input: File[]) {
    setChecked(false);
    setLoading(true);
    setError("");
    try {
      setReplacement(await readInventory(input));
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo leer el archivo.");
    } finally {
      setLoading(false);
    }
  }
  return (
    <Modal title="Confirmar alcance" close={close}>
      <h3>
        {preview.interface.name} · {preview.interface.ip}/{preview.interface.prefix}
      </h3>
      <p className="rangeReview">
        <strong>{targetLabel(preview.targets)}</strong>
        {" · "}
        {targets.length} IP · {modes[mode]}
      </p>
      <details>
        <summary>
          {preview.targets.length}{" "}
          {preview.targets.length === 1 ? "dirección única" : "direcciones únicas"} · Ver lista exacta
        </summary>
        <pre>{preview.targets.join("\n")}</pre>
      </details>
      <p>
        Se comprueban todas las IP por ICMP. Hasta 8 consultas simultáneas, 25 inicios por segundo y 1 s
        por IP. Se reemplazan la tabla, las lecturas y los favoritos.
      </p>
      {mode !== "quick" && (
        <section className="target" aria-label="Inventario del segmento">
          <strong>Inventario del segmento</strong>
          <p>
            {mode === "full"
              ? "Las fichas aportan antivirus, hardware y programas si la fuente los incluye."
              : "Las fichas aportan los productos de seguridad registrados por la fuente."}{" "}
            Las lecturas remotas de Windows se solicitan por fila.
          </p>
          {local && (
            <p>
              Al terminar se leerá esta estación ({local.ip}) en modo {modes[mode]} con tu sesión de
              Windows.
            </p>
          )}
          <div className="fileActions">
            <InventoryFileButton
              label={loading ? "Leyendo…" : batch.length ? "Cambiar archivo…" : "Añadir fichas…"}
              disabled={locked}
              pick={attach}
            />
            <output>
              {batch.length
                ? `${matches} de ${targets.length} IP con ficha`
                : "Opcional · JSON, CSV o TSV"}
            </output>
          </div>
          {replacement && <p>Al iniciar, este archivo reemplazará el lote de Cobertura.</p>}
          {batch.length > 0 && !matches && (
            <p className="caution">Ninguna IP del archivo coincide con este alcance.</p>
          )}
          {(replacement || error) && (
            <button
              className="link"
              type="button"
              disabled={locked}
              onClick={() => {
                setChecked(false);
                setReplacement(null);
                setError("");
              }}
            >
              Descartar cambio
            </button>
          )}
          {error && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}
        </section>
      )}
      <label className="approval">
        <input
          type="checkbox"
          checked={checked}
          disabled={locked || !!error}
          onChange={(e) => setChecked(e.target.checked)}
        />
        Tengo autorización para consultar estas direcciones
        {local ? " y leer el inventario de esta estación" : ""}.
      </label>
      <footer>
        <button type="button" disabled={busy} onClick={close}>
          Volver
        </button>
        <button
          type="button"
          className="primary"
          disabled={!checked || locked || !!error}
          onClick={() => confirm(replacement)}
        >
          <Radar /> {busy ? "Iniciando…" : "Iniciar escaneo"}
        </button>
      </footer>
    </Modal>
  );
}

function Recheck({
  ip,
  nic,
  initial,
  files,
  close,
  confirm,
}: {
  ip: string;
  nic: string;
  initial: InventoryMode;
  files: CoverageRow[];
  close: () => void;
  confirm: (target: Target) => void;
}) {
  const [mode, setMode] = useState(initial);
  const [host, setHost] = useState("");
  const [approved, setApproved] = useState(false);
  const ready = ip === nic || !!host.trim();
  const candidates =
    ip === nic
      ? []
      : [
          ...new Set(
            files
              .filter((r) => r.ip === ip && isFqdnCandidate(r.device))
              .map((r) => r.device.trim()),
          ),
        ];
  const suggestion = candidates.length === 1 ? candidates[0] : "";
  return (
    <Modal title={`Consultar ${ip}`} close={close}>
      <ModePicker
        local
        value={mode}
        disabled={false}
        change={(m) => {
          if (m !== "quick") setMode(m);
          setApproved(false);
        }}
      />
      <TargetFields
        mode={mode}
        ip={ip}
        nic={nic}
        host={host}
        update={(value) => {
          setHost(value);
          setApproved(false);
        }}
      />
      {suggestion && host !== suggestion && (
        <p className="rangeReview">
          Referencia en lote importado (sin verificar): <strong>{suggestion}</strong>{" "}
          <button
            type="button"
            className="link"
            onClick={() => {
              setHost(suggestion);
              setApproved(false);
            }}
          >
            Usar referencia
          </button>
        </p>
      )}
      <label className="approval">
        <input
          type="checkbox"
          disabled={!ready}
          checked={approved}
          onChange={(e) => setApproved(e.target.checked)}
        />
        Tengo autorización para leer el inventario de este equipo. La consulta reemplaza su lectura
        anterior.
      </label>
      <footer>
        <button type="button" onClick={close}>
          Volver
        </button>
        <button
          type="button"
          className="primary"
          disabled={!ready || !approved}
          onClick={() => confirm({ ip, host: host.trim(), mode })}
        >
          Consultar equipo
        </button>
      </footer>
    </Modal>
  );
}

function BatchVerify({
  scan,
  files,
  initial,
  close,
  confirm,
}: {
  scan: Scan;
  files: CoverageRow[];
  initial: InventoryMode;
  close: () => void;
  confirm: (targets: Target[]) => void;
}) {
  const [mode, setMode] = useState<InventoryMode>(initial);
  const [approved, setApproved] = useState(false);
  const { targets, ambiguous } = eligibleBatchTargets(scan, files, mode);
  return (
    <Modal title="Consultar lote autorizado" close={close}>
      <ModePicker
        local
        value={mode}
        disabled={false}
        change={(m) => {
          if (m !== "quick") setMode(m);
          setApproved(false);
        }}
      />
      <p>
        Se usarán únicamente los pares IP → nombre FQDN presentes en el lote importado de TI. No se
        emplean respuestas ICMP ni nombres en caché DNS como destino.
      </p>
      <p>
        Una consulta secuencial a la vez con tu sesión de Windows (Kerberos/WinRM), hasta 45 s por
        equipo. Se detiene inmediatamente ante un fallo de autenticación o falta de dominio, sin
        reintentos.
      </p>
      {ambiguous.length > 0 && (
        <p className="caution">
          Excluidas por nombres ambiguos en el archivo: {ambiguous.join(", ")}.
        </p>
      )}
      <details open>
        <summary>
          {targets.length} {targets.length === 1 ? "equipo candidato" : "equipos candidatos"}
        </summary>
        <pre>{targets.map((t) => `${t.ip} -> ${t.host}`).join("\n")}</pre>
      </details>
      <label className="approval">
        <input
          type="checkbox"
          disabled={!targets.length}
          checked={approved}
          onChange={(e) => setApproved(e.target.checked)}
        />
        Confirmo autorización para consultar estos {targets.length} equipos con mi sesión de Windows.
      </label>
      <footer>
        <button type="button" onClick={close}>
          Volver
        </button>
        <button
          type="button"
          className="primary"
          disabled={!targets.length || !approved}
          onClick={() => confirm(targets)}
        >
          Iniciar lote
        </button>
      </footer>
    </Modal>
  );
}

function Workstation({
  busy,
  report,
  interfaces,
  inspect,
  save,
  saved,
}: {
  busy: boolean;
  report: Diagnostic | null;
  interfaces: Adapter[];
  inspect: (mode: InventoryMode, ip: string | null) => void;
  save: (at: number) => void;
  saved: boolean;
}) {
  const [mode, setMode] = useState<InventoryMode>("security");
  const [ip, setIp] = useState("");
  const [recorded, setRecorded] = useState("");
  const selected = interfaces.some((n) => n.ip === ip) ? ip : "";
  return (
    <section className="workstation">
      <div className="toolbar">
        <div>
          <h1>Revisión de este equipo</h1>
          <p>Usa tu sesión de Windows para leer WMI y el registro local. No consulta otros equipos.</p>
        </div>
        <ModePicker
          value={mode}
          local
          disabled={busy}
          change={(m) => {
            if (m !== "quick") setMode(m);
          }}
        />
        <button
          type="button"
          className="primary"
          disabled={busy}
          onClick={() => {
            setRecorded(selected);
            inspect(mode, selected || null);
          }}
        >
          <Monitor />
          {busy ? "Revisando…" : "Revisar este equipo"}
        </button>
      </div>
      <p className="localHelp">{modeHelp[mode]}</p>
      <label className="cardIp">
        IP en la próxima ficha
        <select value={selected} disabled={busy} onChange={(e) => setIp(e.target.value)}>
          <option value="">Omitir IP</option>
          {interfaces.map((n) => (
            <option key={`${n.index}-${n.ip}`} value={n.ip}>
              {n.name} · {n.ip}
            </option>
          ))}
        </select>
      </label>
      <div aria-live="polite">
        {report ? (
          <>
            <div className="cardExport">
              <button
                type="button"
                disabled={busy || !report.report.name.trim()}
                onClick={() => save(report.at)}
              >
                <FileDown /> Guardar ficha JSON…
              </button>
              <p>
                {!report.report.name.trim()
                  ? "Se necesita el nombre del equipo para guardar una ficha."
                  : saved
                    ? "Ficha guardada para importar en Cobertura."
                    : `Nombre, fecha y evidencia de seguridad · ${recorded || "Sin IP"}. Guarda la ficha en una carpeta autorizada.`}
              </p>
            </div>
            <InventoryDetail diagnostic={report} />
          </>
        ) : busy ? (
          <p>Leyendo fuentes de Windows. Límite de 45 segundos.</p>
        ) : null}
      </div>
    </section>
  );
}
export function App({ api }: { api: Gateway }) {
  const [dark, setDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  const [mode, setMode] = useState<Mode>("quick");
  const [recheck, setRecheck] = useState("");
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);
  const batchCancel = useRef(false);
  const [reading, setReading] = useState("");
  const [lastRead, setLastRead] = useState<{ ip: string; token: number } | null>(null);
  const planned = useRef<{ id: number; target: Target } | null>(null);
  const [view, setView] = useState<"network" | "local" | "coverage">("network");
  const local = view === "local";
  const network = view === "network";
  const [saved, setSaved] = useState(false);
  const [files, setFiles] = useState<CoverageRow[]>([]);
  const [help, setHelp] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [interfaces, setInterfaces] = useState<Adapter[]>([]);
  const [selected, setSelected] = useState("");
  const [spec, setSpec] = useState("");
  const [coverageRequest, setCoverageRequest] = useState<Segment | null>(null);
  const segment = parseSegment(spec);
  const candidates = typeof segment === "string" ? [] : localAdapters(interfaces, segment);
  const automatic = candidates.length === 1 ? candidates[0] : undefined;
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const [report, setReport] = useState<Diagnostic | null>(null);
  const [busy, setBusy] = useState(false);
  const revision = useRef(0);
  const [loading, setLoading] = useState(true);
  const outside = typeof segment !== "string" && !loading && !candidates.length;
  const snapshot = scan?.snapshot;
  const running = active(snapshot);
  const disabled = running || busy;
  const id = running ? snapshot?.id : undefined;

  const verify = useCallback(
    async (job: number, target: Target, reveal = true) => {
      const { ip } = target;
      setReading(ip);
      setBusy(true);
      setError("");
      setScan((old) => applyRead(old, job, ip, { pending: true }));
      try {
        const diagnostic = await api.verify(job, target);
        setScan((old) => applyRead(old, job, ip, { diagnostic }));
        return diagnostic.report.inventory;
      } catch (e) {
        const issue = failure(e);
        setScan((old) => applyRead(old, job, ip, { issue }));
        setError(issue);
        return issue;
      } finally {
        if (reveal) setLastRead({ ip, token: Date.now() });
        setReading("");
        setBusy(false);
      }
    },
    [api],
  );
  const runBatch = useCallback(
    async (job: number, targets: Target[]) => {
      batchCancel.current = false;
      setBatchProgress({ done: 0, total: targets.length });
      for (const [index, target] of targets.entries()) {
        if (batchCancel.current) break;
        const outcome = await verify(job, target, false);
        setBatchProgress({ done: index + 1, total: targets.length });
        if (outcome === "authFailed") {
          setError(
            `Lote detenido por fallo de autenticación en ${target.ip}. No se reintentarán credenciales ni se consultará el resto del lote.`,
          );
          break;
        }
        if (
          typeof outcome === "string" &&
          (outcome.includes("dominio Windows") ||
            outcome.includes("revisión caducó") ||
            outcome.includes("tarea activa"))
        ) {
          setError(`Lote detenido en ${target.ip}: ${outcome}`);
          break;
        }
      }
      setBatchProgress(null);
    },
    [verify],
  );
  useEffect(() => {
    const task = planned.current;
    if (!task || task.id !== snapshot?.id || active(snapshot)) return;
    planned.current = null;
    if (snapshot.phase === "finished") void verify(task.id, task.target, false);
  }, [snapshot, verify]);

  const refresh = useCallback(() => {
    const current = ++revision.current;
    setLoading(true);
    setSelected("");
    setError("");
    api
      .list()
      .then((data) => {
        if (revision.current === current) setInterfaces(data);
      })
      .catch((err) => {
        if (revision.current === current) {
          setInterfaces([]);
          setError(failure(err));
        }
      })
      .finally(() => {
        if (revision.current === current) setLoading(false);
      });
  }, [api]);
  useEffect(() => {
    refresh();
    return () => {
      revision.current++;
    };
  }, [refresh]);

  useEffect(() => {
    if (!id) return;
    let disposed = false;
    let timer: number;
    let failures = 0;
    const poll = async () => {
      try {
        const next = await api.snapshot(id);
        if (!disposed) {
          setScan((old) => accept(old, next));
          if (failures) setError("");
          failures = 0;
        }
      } catch (err) {
        failures++;
        if (!disposed) setError(failure(err));
      } finally {
        if (!disposed)
          timer = window.setTimeout(poll, failures ? Math.min(failures * 1200, 10000) : 300);
      }
    };
    timer = window.setTimeout(poll, 200);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
    };
  }, [id, api]);

  async function perform(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (err) {
      setError(failure(err));
    } finally {
      setBusy(false);
    }
  }
  function review() {
    if (typeof segment === "string") {
      setError(segment);
      return;
    }
    if (outside) return;
    const nic = selected === "" ? automatic : interfaces[Number(selected)];
    if (!nic || !candidates.includes(nic)) {
      setError(
        nic
          ? "El rango no pertenece a la interfaz elegida. Cambia a Automática o elige otra interfaz."
          : "Hay varias interfaces para este segmento. Elige la que quieres utilizar.",
      );
      return;
    }
    void perform(async () => setPreview(await api.preview(nic, localSpec(segment, nic), mode)));
  }
  function start(replacement: CoverageRow[] | null) {
    if (!preview) return;
    void perform(async () => {
      try {
        const next = await api.start(preview.id, true);
        if (replacement) setFiles(replacement);
        const target = localReading(preview);
        setLastRead(null);
        planned.current = target ? { id: preview.id, target } : null;
        setScan({ preview, snapshot: next });
      } finally {
        setPreview(null);
      }
    });
  }
  function change(action: Action) {
    if (!id) return;
    void perform(async () => {
      const next = await api.update(id, action);
      setScan((old) => accept(old, next));
    });
  }

  const total = scan?.preview.targets.length ?? 0;
  const done = snapshot?.rows.length ?? 0;
  const errors = snapshot?.rows.filter((row) => row.result.state === "error").length ?? 0;
  const observed = snapshot?.rows.filter((row) => row.result.state === "observed").length ?? 0;
  return (
    <div className="shell" data-theme={dark ? "dark" : "light"}>
      <header className="top">
        <div className="brand">
          <svg viewBox="0 0 36 36" role="img" aria-label="Logotipo">
            <rect width="36" height="36" rx="9" fill="#286ef3" />
            <path
              d="M10 25V11L26 25V11"
              stroke="white"
              strokeWidth="3"
              strokeLinejoin="round"
              fill="none"
            />
            <g fill="white">
              <circle cx="10" cy="11" r="3.5" />
              <circle cx="26" cy="25" r="3.5" />
            </g>
            <g fill="#89f6df">
              <circle cx="26" cy="11" r="3.5" />
              <circle cx="10" cy="25" r="3.5" />
            </g>
          </svg>
          NetInventory
        </div>
        <nav aria-label="Vistas">
          <button
            type="button"
            aria-pressed={network}
            disabled={busy}
            onClick={() => {
              setView("network");
              setError("");
            }}
          >
            <Radar />
            Escaneo de red
          </button>
          <button
            type="button"
            aria-pressed={local}
            disabled={disabled}
            onClick={() => {
              setView("local");
              setError("");
            }}
          >
            <Monitor />
            Este equipo
          </button>
          <button
            type="button"
            aria-pressed={view === "coverage"}
            disabled={disabled}
            onClick={() => {
              setView("coverage");
              setError("");
            }}
          >
            <Shield /> Cobertura
          </button>
        </nav>
        <div className="utilities">
          {network && (
            <button
              type="button"
              className="export"
              title={
                scan && !running
                  ? "Exportar el panel ejecutivo y el anexo opcional en PDF o Word"
                  : "Disponible tras finalizar o cancelar el escaneo"
              }
              disabled={!scan || disabled}
              onClick={() => setExporting(true)}
            >
              <FileText />
              Informe
            </button>
          )}
          <span>
            <ShieldCheck />
            Solo lectura
          </span>
          <button
            type="button"
            className="icon"
            title="Guía rápida"
            aria-label="Guía rápida"
            onClick={() => setHelp(true)}
          >
            <CircleHelp />
          </button>
          <button
            type="button"
            className="icon"
            aria-label={dark ? "Activar tema claro" : "Activar tema oscuro"}
            title="Cambiar tema"
            onClick={() => setDark((v) => !v)}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
        </div>
      </header>
      <main>
        {error && (
          <div className="alert" role="alert">
            <TriangleAlert />
            {error}
            <button
              type="button"
              className="icon"
              aria-label="Descartar aviso"
              onClick={() => setError("")}
            >
              <X />
            </button>
          </div>
        )}
        <div hidden={!local} className="localPage">
          <Workstation
            report={report}
            interfaces={interfaces}
            busy={busy}
            saved={saved}
            save={(at) =>
              void perform(async () => {
                setSaved(false);
                setSaved(await api.saveCard(at));
              })
            }
            inspect={(localMode, ip) =>
              void perform(async () => {
                setReport(null);
                setSaved(false);
                setReport(await api.inspect(localMode, ip));
              })
            }
          />
        </div>
        <div hidden={view !== "coverage"} className="coveragePage">
          <Coverage
            files={files}
            setFiles={setFiles}
            scan={view === "coverage" ? scan : null}
            request={coverageRequest}
            exportCsv={api.exportCsv}
          />
        </div>
        <div hidden={!network} className="scanPage">
          <section className="setup" aria-label="Configuración de escaneo">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                review();
              }}
            >
              <button
                type="submit"
                className="scanButton"
                title="Revisar alcance antes de escanear"
                disabled={disabled || loading || outside}
              >
                <Play fill="currentColor" /> Escanear
              </button>
              <label className="rangeInput">
                <span>Rango IPv4</span>
                <input
                  id="scope"
                  placeholder="192.168.1.0/24 o 192.168.1.1-254"
                  autoComplete="off"
                  maxLength={256}
                  spellCheck={false}
                  disabled={disabled}
                  value={spec}
                  onChange={(e) => {
                    setSpec(e.target.value);
                    setError("");
                  }}
                />
              </label>
              <button
                type="button"
                className="segment"
                title="Usar la subred de la interfaz elegida (hasta 1024 IP)"
                disabled={disabled || loading}
                onClick={() => {
                  const nic =
                    selected !== ""
                      ? interfaces[Number(selected)]
                      : (automatic ?? (interfaces.length === 1 ? interfaces[0] : undefined));
                  if (!nic) {
                    setError("Primero selecciona la interfaz cuya subred quieres usar.");
                    return;
                  }
                  if (nic.prefix < 22) {
                    setError("Esta subred supera las 1024 direcciones. Indica un rango más pequeño.");
                    return;
                  }
                  setSpec(subnet(nic));
                  setError("");
                }}
              >
                <ScanLine />
                Subred
              </button>
              <div className="adapter">
                <div className="control">
                  <Network />
                  <select
                    id="nic"
                    title={
                      selected
                        ? interfaces[Number(selected)]?.name
                        : "Identificar la interfaz local a partir del rango"
                    }
                    aria-label="Interfaz de red"
                    value={selected}
                    disabled={disabled || loading}
                    onChange={(e) => {
                      setSelected(e.target.value);
                      setError("");
                    }}
                  >
                    <option value="">
                      {loading
                        ? "Cargando…"
                        : interfaces.length
                          ? automatic
                            ? `Automática · ${automatic.name} · ${automatic.ip}`
                            : "Automática según el rango"
                          : "Sin interfaces privadas"}
                    </option>
                    {interfaces.map((nic, i) => (
                      <option value={i} key={`${nic.index}:${nic.ip}`}>
                        {nic.ip}/{nic.prefix} · {nic.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  className="icon refresh"
                  disabled={disabled || loading}
                  onClick={refresh}
                  aria-label="Actualizar interfaces"
                  title="Actualizar interfaces"
                >
                  <RefreshCw />
                </button>
              </div>
            </form>
            {outside && (
              <div className="outside" aria-live="polite">
                <TriangleAlert />
                <span>
                  El rango queda fuera de las subredes conectadas. Puedes revisar sus registros sin
                  iniciar un escaneo.
                </span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setCoverageRequest(segment);
                    setView("coverage");
                    setError("");
                  }}
                >
                  Ver en Cobertura
                </button>
              </div>
            )}
            <div className="modeBar">
              <span>Modo</span>
              <ModePicker value={mode} change={setMode} disabled={disabled} />
              <span className="modeNote">
                {reading
                  ? batchProgress
                    ? `Lote ${batchProgress.done + 1}/${batchProgress.total} · Consultando ${reading} · hasta 45 s`
                    : `Consultando ${reading} · sesión de Windows · hasta 45 s`
                  : scanHelp[mode]}
              </span>
              {batchProgress && (
                <button
                  type="button"
                  onClick={() => {
                    batchCancel.current = true;
                  }}
                >
                  <Square /> Cancelar lote
                </button>
              )}
            </div>
            {running && snapshot && (
              <div className="progress">
                <strong>{phases[snapshot.phase]}</strong>
                <progress max={total} value={done} />
                <span>
                  {total ? Math.floor((100 * done) / total) : 0} % · {done} de {total} ·{" "}
                  {snapshot.inFlight} en curso
                </span>
                <button
                  type="button"
                  disabled={busy || snapshot.phase === "cancelling"}
                  onClick={() => change(snapshot.phase === "paused" ? "resume" : "pause")}
                >
                  {snapshot.phase === "paused" ? (
                    <>
                      <Play />
                      Continuar
                    </>
                  ) : (
                    <>
                      <Pause />
                      Pausar
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={busy || snapshot.phase === "cancelling"}
                  onClick={() => change("cancel")}
                >
                  <Square />
                  Cancelar
                </button>
              </div>
            )}
          </section>
          <Results
            key={scan?.preview.id ?? 0}
            scan={scan}
            files={files}
            disabled={disabled}
            verify={setRecheck}
            openBatch={() => setBatchOpen(true)}
            lastRead={lastRead}
            reviewSelected={(ips) => {
              if (!scan || !ips.length) return;
              void perform(async () =>
                setPreview(await api.preview(scan.preview.interface, ips.join(","), mode)),
              );
            }}
          />
        </div>
      </main>
      <footer className="status">
        <output>
          <Activity />
          {view === "coverage"
            ? "Cobertura · Solo lectura"
            : local
              ? busy
                ? "Revisando"
                : "Revisión local"
              : snapshot
                ? reading
                  ? "Consultando inventario"
                  : phases[snapshot.phase]
                : "En espera"}
        </output>
        {network && (
          <>
            <span>
              Examinadas{" "}
              <b>
                {done} / {total}
              </b>
            </span>
            <span>
              Con respuesta <b>{observed}</b>
            </span>
            <span>
              Sin respuesta <b>{done - observed - errors}</b>
            </span>
            <span>
              Errores <b>{errors}</b>
            </span>
            <span>
              {snapshot?.phase === "cancelled" ? "Canceladas" : "Pendientes"} <b>{total - done}</b>
            </span>
            <span>
              <Timer />
              {duration(snapshot?.elapsedMs ?? 0)}
            </span>
          </>
        )}
        <span className="version">v0.4.2</span>
      </footer>
      {recheck && scan && (
        <Recheck
          ip={recheck}
          nic={scan.preview.interface.ip}
          initial={mode === "quick" ? "security" : mode}
          files={files}
          close={() => setRecheck("")}
          confirm={(target) => {
            setRecheck("");
            void verify(scan.preview.id, target);
          }}
        />
      )}
      {batchOpen && scan && !running && (
        <BatchVerify
          scan={scan}
          files={files}
          initial={mode === "quick" ? "security" : mode}
          close={() => setBatchOpen(false)}
          confirm={(targets) => {
            setBatchOpen(false);
            void runBatch(scan.preview.id, targets);
          }}
        />
      )}
      {exporting && scan && <ExportDialog api={api} scan={scan} close={() => setExporting(false)} />}
      {help && <Help close={() => setHelp(false)} />}
      {preview && (
        <Review
          preview={preview}
          files={files}
          close={() => {
            if (!busy) setPreview(null);
          }}
          busy={busy}
          confirm={start}
        />
      )}
    </div>
  );
}
