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
  failure,
  phases,
  applyRead,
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
import { localAdapters, parseSegment, type Segment, targetLabel } from "./segment";
import { ModePicker, InventoryDetail, modeHelp, TargetFields } from "./Inventory";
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
  const [format, setFormat] = useState<"pdf" | "docx">("pdf");
  const [edition, setEdition] = useState<Edition>("executive");
  const technical = edition === "technical";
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
      const saved = await api.exportReport(scan.preview.id, format, edition);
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
        disabled={writing}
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
        {technical && (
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
            setFormat(e.target.value === "pdf" ? "pdf" : "docx");
            setNotice("");
            setError("");
          }}
        >
          <option value="pdf">PDF</option>
          <option value="docx">Word editable (.docx)</option>
        </select>
      </label>
      <p>
        Se incluye todo el escaneo, sin aplicar los filtros de la tabla. Usa un nombre de archivo nuevo.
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
        Seguridad y Completo añaden la lectura de un equipo autorizado. Al escanear un rango, selecciona
        la primera IP que deseas consultar. Usa «Consultar» en cada fila para revisar otros equipos sin
        repetir ICMP. El equipo remoto requiere nombre de dominio y WinRM con Kerberos. «Este equipo» lee
        la estación actual, incluso sin red. Las firmas de Cortex XDR están pendientes de validación. Haz
        clic en la flecha de una fila para ver las fuentes. La estrella marca favoritos dentro del
        escaneo actual. Al iniciar otro escaneo se sustituyen resultados y favoritos.
      </p>
      <h3>4. Redes mixtas</h3>
      <p>
        En «Este equipo», revisa Windows y guarda una ficha JSON. En «Cobertura», importa una o varias
        fichas autorizadas. Puedes buscar el nombre de un antivirus. Solo los archivos que declaran una
        verificación completa pueden indicar un producto no detectado por TI.
      </p>
    </Modal>
  );
}

function Review({
  preview,
  confirm,
  close,
  busy,
}: {
  preview: Preview;
  confirm: (target: Target | null) => void;
  close: () => void;
  busy: boolean;
}) {
  const [checked, setChecked] = useState(false);
  const [ip, setIp] = useState(preview.targets.length === 1 ? preview.targets[0] : "");
  const [host, setHost] = useState("");
  const mode = preview.mode;
  const valid = mode === "quick" || !!(ip && (ip === preview.interface.ip || host.trim()));
  return (
    <Modal title="Confirmar alcance" close={close}>
      <h3>
        {preview.interface.name} · {preview.interface.ip}/{preview.interface.prefix}
      </h3>
      <p className="rangeReview">
        <strong>{targetLabel(preview.targets)}</strong>
        {" · "}
        {preview.targets.length} IP para ICMP ·{" "}
        {mode === "quick" ? "Sin inventario" : "Inventario de 1 equipo"}
      </p>
      <p>El escaneo nuevo reemplaza la tabla actual, las lecturas y los favoritos.</p>
      <details>
        <summary>
          {preview.targets.length}{" "}
          {preview.targets.length === 1 ? "dirección única" : "direcciones únicas"} · Ver lista exacta
        </summary>
        <pre>{preview.targets.join("\n")}</pre>
      </details>
      <p>
        ICMP, vecinos y nombres en caché. Hasta 8 consultas de red simultáneas, 25 inicios por segundo y
        1 s de espera por IP.
      </p>
      {mode !== "quick" && (
        <TargetFields
          mode={mode}
          ips={preview.targets}
          ip={ip}
          nic={preview.interface.ip}
          host={host}
          select={(value) => {
            setChecked(false);
            setHost("");
            setIp(value);
          }}
          update={(value) => {
            setChecked(false);
            setHost(value);
          }}
        />
      )}
      <label className="approval">
        <input
          type="checkbox"
          checked={checked}
          disabled={busy || !valid}
          onChange={(e) => setChecked(e.target.checked)}
        />
        Tengo autorización para consultar estas direcciones
        {mode === "quick" ? "" : " y el inventario del equipo seleccionado"}.
      </label>
      <footer>
        <button type="button" disabled={busy} onClick={close}>
          Volver
        </button>
        <button
          type="button"
          className="primary"
          disabled={!valid || !checked || busy}
          onClick={() => confirm(mode === "quick" ? null : { ip, host: host.trim(), mode })}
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
  close,
  confirm,
}: {
  ip: string;
  nic: string;
  initial: InventoryMode;
  close: () => void;
  confirm: (target: Target) => void;
}) {
  const [mode, setMode] = useState(initial);
  const [host, setHost] = useState("");
  const [approved, setApproved] = useState(false);
  const ready = ip === nic || !!host.trim();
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
        ips={[ip]}
        ip={ip}
        nic={nic}
        host={host}
        select={() => {}}
        update={(value) => {
          setHost(value);
          setApproved(false);
        }}
      />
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
  const [reading, setReading] = useState("");
  const [lastRead, setLastRead] = useState<{ ip: string; token: number } | null>(null);
  const planned = useRef<{ id: number; target: Target } | null>(null);
  const [view, setView] = useState<"network" | "local" | "coverage">("network");
  const local = view === "local";
  const network = view === "network";
  const [saved, setSaved] = useState(false);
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
    async (job: number, target: Target) => {
      const { ip } = target;
      setReading(ip);
      setBusy(true);
      setError("");
      setScan((old) => applyRead(old, job, ip, { pending: true }));
      try {
        const diagnostic = await api.verify(job, target);
        setScan((old) => applyRead(old, job, ip, { diagnostic }));
      } catch (e) {
        const issue = failure(e);
        setScan((old) => applyRead(old, job, ip, { issue }));
        setError(issue);
      } finally {
        setLastRead({ ip, token: Date.now() });
        setReading("");
        setBusy(false);
      }
    },
    [api],
  );
  useEffect(() => {
    const task = planned.current;
    if (!task || task.id !== snapshot?.id || active(snapshot)) return;
    planned.current = null;
    if (snapshot.phase === "finished") void verify(task.id, task.target);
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
    void perform(async () => setPreview(await api.preview(nic, segment.spec, mode)));
  }
  function start(target: Target | null) {
    if (!preview) return;
    void perform(async () => {
      try {
        const next = await api.start(preview.id, true);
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
          <Coverage scan={view === "coverage" ? scan : null} request={coverageRequest} />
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
                  ? `Consultando ${reading} · sesión de Windows · hasta 45 s`
                  : mode === "quick"
                    ? modeHelp.quick
                    : `Red en todo el rango · Inventario de un equipo. ${modeHelp[mode]}`}
              </span>
            </div>
            {running && snapshot && (
              <div className="progress">
                <strong>{phases[snapshot.phase]}</strong>
                <progress max={total} value={done} />
                <span>
                  {done} de {total} · {snapshot.inFlight} en curso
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
            disabled={disabled}
            verify={setRecheck}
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
        <span className="version">v0.4.0</span>
      </footer>
      {recheck && scan && (
        <Recheck
          ip={recheck}
          nic={scan.preview.interface.ip}
          initial={mode === "quick" ? "security" : mode}
          close={() => setRecheck("")}
          confirm={(target) => {
            setRecheck("");
            void verify(scan.preview.id, target);
          }}
        />
      )}
      {exporting && scan && <ExportDialog api={api} scan={scan} close={() => setExporting(false)} />}
      {help && <Help close={() => setHelp(false)} />}
      {preview && (
        <Review
          preview={preview}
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
