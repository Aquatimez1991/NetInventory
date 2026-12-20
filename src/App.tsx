import {
  CircleHelp,
  FileText,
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
  Info,
  TriangleAlert,
  Timer,
  Activity,
  Check,
} from "lucide-react";
import { type ReactNode, useState, useEffect, useRef, useCallback } from "react";
import {
  accept,
  active,
  duration,
  failure,
  phases,
  sourceLabels,
  subnet,
  timestamp,
  type Gateway,
  type Network as Adapter,
  type Preview,
  type Action,
  type Scan,
  type Diagnostic,
} from "./model";
import { Results } from "./Results";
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
  const [writing, setWriting] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  async function save() {
    if (writing) return;
    setWriting(true);
    setError("");
    setNotice("");
    try {
      const saved = await api.exportReport(scan.preview.id, format);
      setNotice(saved ? "Informe guardado." : "Guardado cancelado.");
    } catch (err) {
      setError(failure(err));
    } finally {
      setWriting(false);
    }
  }
  return (
    <Modal
      title="Informe ejecutivo"
      close={() => {
        if (!writing) close();
      }}
    >
      <p>
        <strong>{phases[scan.snapshot.phase]}</strong> · {scan.snapshot.rows.length} de{" "}
        {scan.preview.targets.length} IP examinadas.
      </p>
      <p>
        El documento resume todo el escaneo, incluidos los errores y las direcciones sin examinar. Los
        filtros y favoritos no cambian los totales.
      </p>
      <p>Omite direcciones IP, MAC y nombres. No evalúa la instalación de Cortex XDR.</p>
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
      <p>Elige un nombre nuevo en una carpeta autorizada.</p>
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
      <h3>1. Selecciona la interfaz</h3>
      <p>
        Solo se muestran interfaces activas con direcciones privadas. Usa una red propia o autorizada,
        conectada directamente.
      </p>
      <h3>2. Define el alcance</h3>
      <p>
        Introduce una dirección, una red CIDR alineada o un intervalo. Separa varias entradas con comas.
        Ejemplos de formato
      </p>
      <pre>
        192.168.1.8{"\n"}192.168.1.0/24{"\n"}192.168.1.10-192.168.1.30
      </pre>
      <p>
        Hasta 1024 IP únicas. Se excluyen red y difusión en CIDR salvo /31 y /32. Revisa la lista antes
        de confirmar. El botón Subred rellena el CIDR de la interfaz sin iniciar consultas.
      </p>
      <h3>3. Interpreta la evidencia</h3>
      <p>
        El escaneo rápido solo comprueba respuesta ICMP. «Sin respuesta» también puede significar que se
        filtra ICMP. La MAC depende de la caché de vecinos.
      </p>
      <p>
        «Este equipo» revisa únicamente la estación actual. Las firmas de Cortex XDR están pendientes de
        validación. Haz clic en la flecha de una fila para ver las fuentes. La estrella marca favoritos
        dentro del escaneo actual. Al iniciar otro escaneo se sustituyen resultados y favoritos.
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
  confirm: () => void;
  close: () => void;
  busy: boolean;
}) {
  const [checked, setChecked] = useState(false);
  return (
    <Modal title="Confirmar alcance" close={close}>
      <h3>
        {preview.interface.name} · {preview.interface.ip}/{preview.interface.prefix}
      </h3>
      <details>
        <summary>{preview.targets.length} direcciones únicas · Ver lista exacta</summary>
        <pre>{preview.targets.join("\n")}</pre>
      </details>
      <p>
        Solo ICMP y lectura de vecinos. Máximo de 8 consultas simultáneas, 25 inicios por segundo y 1
        segundo de espera por dirección. Sin autenticación remota.
      </p>
      <label className="approval">
        <input
          type="checkbox"
          checked={checked}
          disabled={busy}
          onChange={(e) => setChecked(e.target.checked)}
        />
        Tengo autorización para consultar todas estas direcciones.
      </label>
      <footer>
        <button type="button" disabled={busy} onClick={close}>
          Volver
        </button>
        <button type="button" className="primary" disabled={!checked || busy} onClick={confirm}>
          <Radar /> {busy ? "Iniciando…" : "Iniciar escaneo"}
        </button>
      </footer>
    </Modal>
  );
}

function Workstation({
  busy,
  report,
  inspect,
}: {
  busy: boolean;
  report: Diagnostic | null;
  inspect: () => void;
}) {
  return (
    <section className="card workstation">
      <div className="toolbar">
        <div>
          <h1>Revisión de este equipo</h1>
          <p>Usa tu sesión de Windows para leer WMI y el registro local. No consulta otros equipos.</p>
        </div>
        <button type="button" disabled={busy} className="primary" onClick={inspect}>
          <Monitor /> {busy ? "Revisando…" : "Revisar este equipo"}
        </button>
      </div>
      <div className="notice">
        <Info />
        <div>
          <strong>Cortex XDR · {report ? "No concluyente" : "Sin verificar"}</strong>
          <p>
            Los nombres de productos y servicios son indicios. Esta versión aún no cuenta con firmas
            validadas para confirmar instalación o ausencia.
          </p>
        </div>
      </div>
      <h2>Fuentes de evidencia</h2>
      {report && (
        <p>
          {timestamp(report.at)} · {sourceLabels[report.report.inventory]} · Regla {report.report.rule}
        </p>
      )}
      <div aria-live="polite">
        {report ? (
          report.report.sources.map((source) => (
            <div className="source" key={source.name}>
              <strong>{source.name}</strong>
              <span className={source.status === "success" ? "positive" : "caution"}>
                {source.status === "success" ? <Check /> : <TriangleAlert />}
                {sourceLabels[source.status]}
              </span>
              <div>
                {source.detail.length
                  ? Array.from(new Set(source.detail)).map((line) => <p key={line}>{line}</p>)
                  : source.status === "success"
                    ? "Sin coincidencias en esta fuente"
                    : "Sin datos suficientes"}
              </div>
            </div>
          ))
        ) : (
          <p>
            {busy
              ? "Leyendo las fuentes de Windows. El límite es de 45 segundos."
              : "Al iniciar la revisión verás el sistema operativo, ambas vistas de HKLM, servicios candidatos y productos de Security Center."}
          </p>
        )}
      </div>
    </section>
  );
}

export function App({ api }: { api: Gateway }) {
  const [dark, setDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  const [local, setLocal] = useState(false);
  const [help, setHelp] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [interfaces, setInterfaces] = useState<Adapter[]>([]);
  const [selected, setSelected] = useState("");
  const [spec, setSpec] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [scan, setScan] = useState<Scan | null>(null);
  const [report, setReport] = useState<Diagnostic | null>(null);
  const [busy, setBusy] = useState(false);
  const revision = useRef(0);
  const [loading, setLoading] = useState(true);
  const snapshot = scan?.snapshot;
  const running = active(snapshot);
  const disabled = running || busy;
  const id = running ? snapshot?.id : undefined;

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
    const nic = interfaces[Number(selected)];
    if (selected === "" || !nic) {
      setError("Selecciona una interfaz de red.");
      return;
    }
    if (!spec.trim()) {
      setError("Introduce una IPv4, un CIDR o un intervalo.");
      return;
    }
    void perform(async () => setPreview(await api.preview(nic, spec.trim())));
  }
  function start() {
    if (!preview) return;
    void perform(async () => {
      try {
        const next = await api.start(preview.id, true);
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
            aria-pressed={!local}
            disabled={busy}
            onClick={() => {
              setLocal(false);
              setError("");
            }}
          >
            <Radar />
            Escaneo rápido
          </button>
          <button
            type="button"
            aria-pressed={local}
            disabled={disabled}
            onClick={() => {
              setLocal(true);
              setError("");
            }}
          >
            <Monitor />
            Este equipo
          </button>
        </nav>
        <div className="utilities">
          {!local && (
            <button
              type="button"
              className="export"
              title={
                scan && !running
                  ? "Exportar el escaneo completo en PDF o Word"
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
            busy={busy}
            inspect={() =>
              void perform(async () => {
                setReport(null);
                setReport(await api.inspect());
              })
            }
          />
        </div>
        <div hidden={local} className="scanPage">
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
                disabled={disabled || loading}
              >
                <Play fill="currentColor" /> Escanear
              </button>
              <label className="rangeInput">
                <span>Rango IPv4</span>
                <input
                  id="scope"
                  placeholder="IP, CIDR o intervalo de direcciones"
                  autoComplete="off"
                  maxLength={8192}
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
                  const nic = interfaces[Number(selected)];
                  if (!selected || !nic) {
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
                    title={selected ? interfaces[Number(selected)]?.name : "Interfaz de red"}
                    aria-label="Interfaz de red"
                    value={selected}
                    disabled={disabled || loading}
                    onChange={(e) => {
                      setSelected(e.target.value);
                      setSpec("");
                      setError("");
                    }}
                  >
                    <option value="">
                      {loading
                        ? "Cargando…"
                        : interfaces.length
                          ? "Selecciona una interfaz"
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
          <Results key={scan?.preview.id ?? 0} scan={scan} />
        </div>
      </main>
      <footer className="status">
        <output>
          <Activity />
          {local
            ? busy
              ? "Revisando"
              : "Revisión local"
            : snapshot
              ? phases[snapshot.phase]
              : "En espera"}
        </output>
        {!local && (
          <>
            <span>
              Examinadas{" "}
              <b>
                {done} / {total}
              </b>
            </span>
            <span>
              Observadas <b>{observed}</b>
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
        <span className="version">v0.1.1</span>
      </footer>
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
