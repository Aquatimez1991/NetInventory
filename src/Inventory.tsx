import { Check, TriangleAlert, Info } from "lucide-react";
import { useState } from "react";
import {
  type Diagnostic,
  type InventoryMode,
  type Mode,
  type Section,
  modes,
  sections,
  sourceLabels,
  timestamp,
} from "./model";

export const modeHelp = {
  quick: "ICMP en todo el rango. Nombre y MAC si están en caché. Sin inventario de Windows.",
  security:
    "Windows, indicios de Cortex XDR, versiones, servicios asociados por nombre y antivirus registrados.",
  full: "Incluye Seguridad, hardware, programas, servicios de Windows y actualizaciones registradas.",
};

export function ModePicker({
  value,
  change,
  disabled,
  local = false,
}: {
  value: Mode;
  change: (m: Mode) => void;
  disabled: boolean;
  local?: boolean;
}) {
  return (
    <fieldset className="modePicker" aria-label={local ? "Tipo de inventario" : "Modo de escaneo"}>
      {(Object.keys(modes) as Mode[])
        .filter((key) => !local || key !== "quick")
        .map((key) => (
          <button
            key={key}
            type="button"
            disabled={disabled}
            title={modeHelp[key]}
            aria-pressed={value === key}
            onClick={() => change(key)}
          >
            {modes[key]}
          </button>
        ))}
    </fieldset>
  );
}

export function TargetFields({
  ips,
  nic,
  mode,
  ip,
  host,
  select,
  update,
}: {
  ips: string[];
  nic: string;
  mode: InventoryMode;
  ip: string;
  host: string;
  select: (ip: string) => void;
  update: (host: string) => void;
}) {
  return (
    <div className="target">
      <p>
        <strong>{modes[mode]}</strong> · {modeHelp[mode]}
      </p>
      {ips.length > 1 ? (
        <>
          <label className="format">
            Equipo para inventario
            <select value={ip} onChange={(e) => select(e.target.value)}>
              <option value="">Elige una dirección</option>
              {ips.map((value) => (
                <option key={value} value={value}>
                  {value}
                  {value === nic ? " · Este equipo" : ""}
                </option>
              ))}
            </select>
          </label>
          <p>
            El descubrimiento cubre todas las IP. Se leerá el inventario del equipo elegido con tu sesión
            de Windows. Para revisar varias fichas de una red mixta, abre «Cobertura».
          </p>
        </>
      ) : null}
      {ip &&
        (ip === nic ? (
          <p>
            <strong>{ip} · Este equipo</strong>. Lectura local de WMI y registro con tu sesión de
            Windows.
          </p>
        ) : (
          <>
            <label className="format">
              Nombre DNS completo de {ip}
              <input
                type="text"
                value={host}
                maxLength={253}
                autoComplete="off"
                spellCheck={false}
                placeholder="equipo.dominio.interno"
                onChange={(e) => update(e.target.value)}
              />
            </label>
            <p>
              Escribe el nombre del equipo seguido del dominio. El dominio por sí solo no identifica al
              equipo. Debe pertenecer al dominio de esta estación y resolver únicamente a la IP elegida.
              Requiere WinRM y Kerberos. Fuera del dominio, usa una ficha local de «Este equipo» o un
              inventario autorizado de TI.
            </p>
          </>
        ))}
      <p>Una consulta a la vez, hasta 45 s. Sin reintentos automáticos.</p>
    </div>
  );
}

export function InventoryDetail({ diagnostic }: { diagnostic: Diagnostic }) {
  const { report: r, at } = diagnostic;
  const [section, setSection] = useState<Section>("general");
  const [search, setSearch] = useState("");
  const groups = (Object.keys(sections) as Section[]).filter(
    (key) =>
      key === "evidence" ||
      key === "security" ||
      key === "general" ||
      r.sources.some((s) => s.group === key),
  );
  const sources = r.sources.filter(
    (s) =>
      section === "evidence" ||
      s.group === section ||
      (section === "hardware" && s.group === "general" && s === r.sources[0]),
  );
  const term = search.trim().toLowerCase();
  const searchable = sources.some((s) => s.detail.length > 8) && section !== "evidence";
  const missing = r.sources.filter((s) => s.status !== "success");
  return (
    <div className="inventory">
      <div className="summaryLine">
        <strong>
          {modes[r.mode]} · {sourceLabels[r.inventory]}
        </strong>
        <span>
          {r.remote ? "CIM · Kerberos" : "WMI y HKLM locales"} · {timestamp(at)}
        </span>
        <span>
          {r.sources.length - missing.length} de {r.sources.length} fuentes completas
        </span>
      </div>
      {r.inventory === "identityMismatch" && (
        <p className="caution">
          No se pudo vincular el nombre, el dominio y la IP. Revisa el registro de TI antes de volver a
          consultar.
        </p>
      )}
      {r.remote && r.inventory !== "success" && r.inventory !== "identityMismatch" && (
        <p>
          La respuesta a ICMP y el acceso al inventario se comprueban por separado. Una lectura fallida
          no indica ausencia de antivirus. Revisa el estado por fuente en Evidencia.
        </p>
      )}
      <fieldset className="sectionList" aria-label="Detalle del inventario">
        {groups.map((key) => (
          <button
            type="button"
            aria-pressed={key === section}
            key={key}
            onClick={() => {
              setSection(key);
              setSearch("");
            }}
          >
            {sections[key]}
          </button>
        ))}
      </fieldset>
      {section === "security" && (
        <>
          <div className="notice">
            <Info />
            <div>
              <strong>Cortex XDR · No concluyente</strong>
              <p>
                Las coincidencias por nombre son indicios. Faltan firmas validadas para confirmar
                instalación o ausencia. Un servicio en ejecución no acredita protección.
              </p>
              {r.remote && (
                <p>La consulta remota de programas Win32 no verifica las dos vistas de HKLM.</p>
              )}
            </div>
          </div>
          <dl>
            <div>
              <dt>Productos candidatos</dt>
              <dd>{r.products.join(", ") || "Sin evidencia suficiente"}</dd>
            </div>
            <div>
              <dt>Versión observada</dt>
              <dd>{r.versions.join(", ") || "Desconocida"}</dd>
            </div>
            <div>
              <dt>Servicios candidatos</dt>
              <dd>{r.serviceStates.join(", ") || "Desconocidos"}</dd>
            </div>
            <div>
              <dt>Regla experimental</dt>
              <dd>{r.rule}</dd>
            </div>
          </dl>
        </>
      )}
      {section === "general" && (
        <p>
          Abre Seguridad para ver los indicios de Cortex XDR y otros antivirus. En Evidencia se indica el
          resultado de cada fuente.
        </p>
      )}
      {section === "patches" && (
        <p>
          Esta fuente de Windows puede omitir actualizaciones. No determina el estado de
          vulnerabilidades.
        </p>
      )}
      {section === "evidence" && (
        <p>
          Regla {r.rule} · Hora local de registro de la lectura. Sin consulta a la consola de Cortex.
        </p>
      )}
      {searchable && (
        <input
          type="search"
          placeholder="Filtrar esta sección"
          aria-label="Filtrar esta sección"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      )}
      {sources.map((s) => {
        const lines = Array.from(
          new Set(s.detail.filter((line) => !term || line.toLowerCase().includes(term))),
        );
        return (
          <div className="source" key={s.name}>
            <strong>{s.name}</strong>
            <span className={s.status === "success" ? "positive" : "caution"}>
              {s.status === "success" ? <Check /> : <TriangleAlert />}
              {sourceLabels[s.status]}
            </span>
            {section === "evidence" ? (
              <p>
                {timestamp(s.at)} · {s.detail.length} registros
              </p>
            ) : (
              <div className="sourceData">
                {lines.length
                  ? lines.map((line) => <p key={line}>{line}</p>)
                  : term
                    ? "Sin coincidencias para el filtro"
                    : s.status === "success"
                      ? "Sin registros devueltos por esta fuente"
                      : "Sin datos suficientes"}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
