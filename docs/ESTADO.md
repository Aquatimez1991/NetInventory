# Estado del desarrollo · 21/12/2026

## 0.4.2 · Consolidación por sede, endurecimiento P0 y exportación CSV

Reconcilia la documentación pendiente del commit `f061e53` (`SiteCoverage.tsx`, `siteSummary.ts`, incremento de versión a `0.4.2` y tests iniciales de sede) junto con la continuidad funcional orientada a obtención, validación y consolidación de evidencia administrativa. Decisiones en [ADR-020](DECISIONES.md#adr-020--endurecimiento-del-proveedor-remoto-clasificación-winrmkerberos-y-evaluación-de-fuentes--21122026), [ADR-021](DECISIONES.md#adr-021--consolidación-por-sede-exportación-csv-tabular-y-lote-autorizado--21122026) y [ADR-022](DECISIONES.md#adr-022--evaluación-de-segmentos-enrutados--21122026).

### Qué se incorporó / reutilizó

- **Reutilizado de `f061e53` (0.4.2):** `src/siteSummary.ts`, `src/SiteCoverage.tsx`, integración de la pestaña **Por sede** en `src/Coverage.tsx`, estilos de sede en `src/coverage.css`, `tests/siteSummary.test.mjs` y versiones `0.4.2` en `Cargo.lock`, `crates/engine/Cargo.toml`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `package.json`, `package-lock.json` y `src-tauri/src/executive/tests.rs`.
- **P0 · Proveedor remoto y matriz de evidencia (sin dictámenes ficticios):**
  - `crates/engine/src/inventory.rs`: `Win32_InstalledWin32Program` (`root\cimv2`) pasa a ejecutarse antes de `AntiVirusProduct` (`root\SecurityCenter2`). Se añade `contradiction: bool` (solo ante discrepancias entre fuentes `Success` completadas o estados mixtos de servicio). `installation` permanece estrictamente en `"inconclusive"` bajo `candidates-0.2.0`.
  - `crates/engine/src/inventory/managed.ps1` y `managed.rs`: `[Console]::InputEncoding` en UTF-8 sin BOM; ampliación de `Get-ReadFailure` con códigos documentados de Microsoft (`0x80090311`, `0x80090322`, `0x80090324`, `0x8033809d`, `0x803380e4` -> `authFailed`; `0x80338126` -> `unreachable`); los fallos locales de `root\SecurityCenter2` (`accessDenied`, `unsupported`, `error`) ya no abortan el resto de consultas `root\cimv2`. `authFailed`, `unreachable` y `timeout` siguen deteniendo inmediatamente.
  - `crates/engine/src/job.rs`: `InventoryEvidence` añade `remote`, `rule` y `contradiction` para trazabilidad exacta.
  - `tests/managed-fixture.ps1` y pruebas en `inventory.rs` / `managed.rs`: matriz sintética de escenarios (instalado con versión y servicio en ejecución, servicio detenido, ausente en Security Center / Server, evidencias contradictorias, estados mixtos, equipo sin indicios, consulta denegada, fallos Kerberos/WinRM).
- **P1 · Exportación CSV tabular (`src-tauri/src/csv_export.rs`):** nuevo comando Tauri `export_coverage_csv` basado exclusivamente en `Engine::report(id)` (sin carga arbitraria por IPC), UTF-8 con BOM, CRLF, neutralización de inyección de fórmulas (`=`, `+`, `-`, `@`, tabulador, CR y bidireccionales), una línea física por registro, fecha UTC ISO-8601 y columnas compatibles con reimportación en `src/assetTable.ts`. Accesible desde **Cobertura → Escaneo → Exportar CSV…** y **Informe → CSV tabular UTF-8 (.csv)**.
- **P1 · Columnas prioritarias, consolidación por sede y lote autorizado:**
  - `src/coverageModel.ts`, `src/Coverage.tsx` y `src/assetTable.ts` exponen directamente sin expandir fichas: `Equipo`, `IP`, `Consulta`, `Antivirus`, `Productos registrados`, `Cortex XDR`, `Producto de seguridad`, `Versión`, `Servicio`, `Fuente` y `Fecha` (búsqueda sobre todos estos campos). `assetTable.ts` admite columnas opcionales de seguridad exigiendo `Fuente` y `Fecha` UTC y manteniendo `complete = false` y `cortex = "unknown"`.
  - `src/siteSummary.ts` y `src/SiteCoverage.tsx` separan contadores numéricos de `complete`, `partial`, `accessDenied`, `authFailed`, `timeout`, `unreachable`, `unsupported`, `identityMismatch`, `queryErrors` y `unchecked`, y añaden la tabla consolidada de registros del segmento `/24` manteniendo filas directas e importadas separadas.
  - `src/model.ts` (`isFqdnCandidate`, `eligibleBatchTargets`), `src/Results.tsx` y `src/App.tsx`: `Recheck` ofrece referencia FQDN opcional desde el lote importado (sin aprobar automáticamente) y `BatchVerify` permite **Consultar lote autorizado…** únicamente con pares `IP -> FQDN` no ambiguos del archivo de TI (nunca respuestas ICMP ni caché DNS), ejecución secuencial vía `verify_selected`, cancelable y con parada inmediata ante `authFailed` o falta de dominio. `localReading()` sigue limitado a la estación local tras finalizar el descubrimiento.
- **P2 · Segmentos enrutados:** evaluados y documentados en [ADR-022](DECISIONES.md#adr-022--evaluación-de-segmentos-enrutados--21122026) sin ampliar automáticamente el alcance de `scope.rs` ni `discovery.rs`.

### Verificación ejecutada en Windows x64 (21/12/2026)

| Comando | Resultado |
|---|---|
| `npm.cmd run lint` (Biome) | PASA. 22 archivos verificados, 0 errores y 0 advertencias (tras cambiar `div` a `section` en `SiteCoverage.tsx`). |
| `npm.cmd test` (`node --test tests/*.test.mjs`) | PASA. **38/38** pruebas (antes 33). Incluye objetivos de lote autorizados, contradicción, campos prioritarios buscables, ida y vuelta CSV y contadores de sede. |
| `npm.cmd run build` (`tsc --noEmit && vite build`) | PASA. Bundle de producción generado en `dist/`. |
| `cargo fmt --all -- --check` | PASA. |
| `cargo clippy --workspace --all-targets --offline --locked -- -D warnings` | PASA. Sin advertencias de código (aviso previo de Cargo sobre hard links en OneDrive). |
| `cargo test --workspace --offline --locked` (con entorno MSVC `vcvars64.bat`) | PASA. **36/36** pruebas (`netinventory`: 12; `netinventory-engine`: 24; 0 fallos). Incluye pruebas PowerShell sintéticas para `SecurityCenter2` y códigos WinRM/Kerberos, matriz de 8 escenarios de evidencia y exportación CSV. |
| `cargo build --release --offline --locked --workspace --features tauri/custom-protocol` | PASA en 57,66 s (mismo paso de compilación que `.github/workflows/windows.yml`). |
| `npm.cmd run tauri -- build --bundles nsis -- --offline --locked` | PASA (ejecutado con acceso a la caché local de Windows tras el fallo de descarga offline de `nsis-3.13.zip` dentro del entorno aislado). Generó `netinventory.exe` (9 605 120 bytes) y `NetInventory_0.4.2_x64-setup.exe` (2 199 634 bytes, 2,10 MiB). |

**Distribución local** en `output/NetInventory-0.4.2-windows-x64/` (sin firma Authenticode institucional; excluida de Git):

| Archivo | SHA-256 |
|---|---|
| `netinventory.exe` | `5a43652edd2c252dddb4cb637b81d1469bba45670cee23b5a5d53542c081d681` |
| `NetInventory_0.4.2_x64-setup.exe` | `0507fea2ed948480b3f87f7b0b94beab78bec337d8c4e01f747613f4ded97734` |
| `THIRD_PARTY.txt` | `f7064b4d016380dd9f1722bf79daffba3de6150b8bea2d1e079e99df22d4a9f5` |

**No ejecutado / bloqueado en esta intervención:**
- No se ejecutaron escaneos en redes reales ni sesiones WinRM/Kerberos remotas contra equipos de dominio (sin laboratorio autorizado conectado).
- No se contrastaron firmas reales de Cortex XDR ni el comportamiento real de `Win32_InstalledWin32Program` / `StdRegProv` en estaciones cliente o Windows Server de referencia.
- No se ejecutó la instalación del paquete NSIS, no se verificó el instalador con `7z t` (no disponible en el entorno), ni se probó el diálogo nativo `rfd` de exportación CSV o la firma Authenticode institucional en WebView2.
- No se ejecutó una nueva sesión interactiva de Playwright sobre `tests/lab.html` para la tabla ampliada de `Coverage` / `SiteCoverage` ni la ventana `BatchVerify`.

### Qué falta (requisitos técnicos y administrativos)
- Laboratorio Windows autorizado (dominio AD, DNS único, WinRM habilitado por TI, estaciones cliente y Server con y sin Cortex XDR, versiones objetivo conocidas, caso de acceso denegado y fallo Kerberos).
- Decisión y validación de firmas exactas por versión/arquitectura para salir de `inconclusive`, y medición de latencia de `StdRegProv` (32/64) frente a `Win32_InstalledWin32Program`.
- Política firmada de segmentos aprobados y reglas de firewall/PKI/SPN para abordar redes enrutadas (ADR-022).
- Persistencia SQLite, historial, retención/purga y firma Authenticode institucional (F3).

## 0.4.1 · Rango completo en los tres modos

Incremento sobre 435efd1. [ADR-019](DECISIONES.md#adr-019--separación-de-la-confirmación-del-segmento-y-la-lectura-de-windows--21122026), [confirmación de laboratorio](images/completo-rango-041.png) y [ejemplo de ficha](images/ficha-segmento-041.png).

- `App.tsx`, `Inventory.tsx`, `model.ts`, `segment.ts`, `Results.tsx` y estilos separan la confirmación, el progreso, la lectura local y la consulta explícita de una fila. La notación abreviada que empieza en .0 y termina en .254 se ajusta a los hosts de la interfaz cuando ésta es /24.
- `InventoryFileButton.tsx`, `Coverage.tsx`, `assetTable.ts` y `coverageModel.ts` comparten el lote, mantienen fichas múltiples y separan los detalles ampliados de las lecturas de seguridad. Se actualizaron versiones, documentación, pruebas y el directorio de muestras de informes.
- `npm.cmd run lint`, `npm.cmd test` y `npm.cmd run build` pasaron con 26 pruebas. `cargo fmt --all -- --check`, `cargo clippy --workspace --all-targets --offline --locked -- -D warnings` y `cargo test --workspace --offline --locked` pasaron con 30 pruebas. Cargo mostró el aviso previo sobre la ruta del perfil de usuario.
- Playwright y Chrome con dobles verificaron Seguridad sin fichero, Completo con un CSV de cinco filas de las que cuatro coincidían, consentimiento reiniciado tras el cambio de archivo, 254 resultados, progreso, lectura local simulada, detalle ampliado, consulta individual separada y lote en Cobertura. No se observaron errores de consola al terminar la prueba.
- `npm.cmd run tauri -- build --bundles nsis -- --offline --locked` produjo el portátil y el instalador x64 en Windows. Se probaron con `7z t`, extracción, cotejo de avisos y comparación del ejecutable salvo el marcador UNK/NSS de Tauri. `Get-AuthenticodeSignature` informa que no están firmados. Distribución local con huellas en `output/NetInventory-0.4.1-windows-x64/`.
- El operador solicitó expresamente una prueba de conectividad en su Wi-Fi. En el ejecutable 0.4.1 se verificaron interfaz, máscara y lista antes del único inicio en Rápido. Se completó el /24 y se contrastó el filtro de respuestas. No se consultó el inventario de otros equipos. No se incluyen direcciones, nombres, archivos de red ni capturas reales en Git.

Límites y siguiente validación. El descubrimiento activo sigue necesitando enlace directo. La lectura remota de Windows sigue siendo individual. La prueba de conectividad no acredita detección de antivirus ni validación de firmas. Falta contrastar fichas emitidas por estaciones Windows de referencia con los productos registrados localmente y validar importación nativa, instalación y firma institucional.

## 0.4.0 · Un segmento por revisión

Incremento de interfaz, alcance y cobertura sobre 152a2af. Véanse [ADR-018](DECISIONES.md#adr-018--un-segmento-por-revisión-y-fuentes-de-inventario-separadas--21122026), [tabla del segmento](images/segmento-sintetico.png), [revisión de archivos](images/segmento-importado.png) y [formato de tabla](COBERTURA.md#tabla-csv-o-tsv). Todas las capturas y archivos de prueba del repositorio son sintéticos.

- `src/App.tsx`, `segment.ts`, `Results.tsx`, `Inventory.tsx`, `model.ts` y estilos incorporan identificación de interfaz local cuando es inequívoca, intervalos abreviados, vista de las respuestas, tabla de 256 filas por página, productos registrados y desglose independiente de consultas. La confirmación y el pie distinguen una selección discontinua de un intervalo completo.
- `src/Coverage.tsx`, `coverageModel.ts`, `assetTable.ts` y estilos añaden revisión de un segmento de un archivo sin iniciar escaneos. El lector comprueba límites, duplicados, campos y fechas. `tests/segment.test.mjs`, `tests/segment-synthetic.csv` y `tests/lab.tsx` cubren ejemplos aislados. Se actualizó la versión de los paquetes y el directorio opcional de muestras de informes.

| Verificación en Windows x64 | Resultado |
|---|---|
| `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build` | Lint sin incidencias. 20 pruebas correctas. Compilación TypeScript y Vite satisfactoria. |
| `cargo fmt --all -- --check`, `cargo clippy --workspace --all-targets --offline --locked -- -D warnings`, `cargo test --workspace --offline --locked` | Formato y Clippy correctos. Pasaron 21 pruebas del motor y 9 del escritorio. Cargo avisó de que no podía normalizar la ruta del perfil dentro del entorno aislado. |
| Playwright en Chrome con `tests/lab.html` | Pruebas en 1200 × 768 y 830 × 560. Se revisaron ambos temas, apertura con Enter, confirmación, 254 IP en una página, 23 respuestas, 231 sin respuesta, consulta individual simulada y filtro conservado. Un rango ajeno a las interfaces del laboratorio abrió Cobertura. CSV de dos segmentos, sustitución por JSON, cambio de rango y cotejo de alcance probados sin errores de consola en la sesión final. |
| `npm.cmd run tauri -- build --bundles nsis -- --offline --locked` | Ejecutable y NSIS x64 generados. Vite de desarrollo emitió avisos de archivos ocupados al observar los artefactos de Rust durante el empaquetado. Se cerró el servidor. Con Windows UI Automation se verificaron arranque nativo con cero resultados, Informe deshabilitado, presencia de Cobertura y cierre normal. |
| `7z t`, extracción, comparación binaria y `Get-AuthenticodeSignature` | Paquete íntegro, aviso de terceros idéntico y ejecutables equivalentes salvo el marcador de tres bytes UNK/NSS de Tauri. Ambos archivos de distribución carecen de firma y declaran 0.4.0. |

Entrega local en `output/NetInventory-0.4.0-windows-x64/` con ambos binarios, `THIRD_PARTY.txt` y `SHA256SUMS.txt`. La versión anterior permanece separada. No se instaló el paquete ni se probaron redes reales. El laboratorio usa dobles para la red, Windows y las fuentes de seguridad. La validación nativa de importación y la aceptación en la entidad quedan pendientes. Se mantiene el escaneo activo directamente conectado y el inventario individual. La falta de respuesta, nombre o acceso no acredita ausencia de un producto. El siguiente paso de aceptación es contrastar un archivo de inventario anonimizado con su fuente y revisar la presentación del resultado en un puesto de prueba autorizado.

## 0.3.0 · Copia con firma de desarrollo

Prueba posterior al corte ad6056f, documentada en ADR-017. La compilación original en `output/NetInventory-0.3.0-windows-x64/` conserva sus archivos y huellas iniciales. La copia de pruebas se encuentra en `output/NetInventory-0.3.0-windows-x64-pruebas/`, junto al certificado público, los avisos de terceros, `VERIFICACION.txt` y `SHA256SUMS.txt`. Ningún archivo de distribución ni material de clave se incorpora al repositorio.

- Se usó un certificado de pruebas autofirmado para firmar una copia del ejecutable con SignTool. Se empaquetó mediante `tauri bundle` en una carpeta aislada, preservando la firma previa, y se firmó el instalador NSIS terminado. Sin cambios al código ni recompilación.
- Se comprobaron las firmas CMS con el firmante de prueba y se cotejaron los resúmenes de imagen PE SHA-256 con los valores firmados. Se verificó que el binario de aplicación corresponde al original antes de firmar. `7z t` pasó y el ejecutable extraído es idéntico al firmado. Los resúmenes SHA-256 de archivo completo están en el directorio de entrega.
- `Get-AuthenticodeSignature` reconoce ambas firmas Authenticode e informa `UnknownError` por raíz sin confianza. La prueba no incluye sello de tiempo. Se verificó que el certificado no figura en los almacenes de raíces o editores de confianza del usuario ni del equipo. No se instaló el programa ni se realizaron pruebas de red o de aceptación por Cortex. La firma institucional sigue pendiente.

## 0.3.0 · Cobertura en redes mixtas

Incremento de RF08 y RF09 de F2 y F3 sobre c9105e3, con revisión de RF05. [Guía de cobertura y firma](COBERTURA.md), [decisiones ADR-015 y ADR-016](DECISIONES.md#adr-015--inventario-en-redes-mixtas-y-revisión-de-la-cobertura--20122026) y [captura sintética](images/cobertura-sintetica.png).

- `src/Coverage.tsx`, `coverageModel.ts`, `coverage.css`, la navegación y el cliente incorporan Cobertura, búsqueda, orden, filtros, detalle, paginación y lotes en memoria. El cotejo con el alcance es opcional y cuenta direcciones únicas. Las observaciones con otra fecha siguen separadas.
- `src-tauri/src/coverage.rs`, comandos y motor de inventario permiten exportar una ficha mínima de la última revisión de Este equipo. El servidor de escritorio contrasta la IP privada optativa con la estación. Reutiliza la creación de archivos nuevos del exportador. No hay cambios en las consultas de descubrimiento o inventario remoto, ni ejecución de órdenes en los destinos.
- `scripts/Build-Signed.ps1` prepara la ruta opcional de Authenticode para un puesto de compilación autorizado. El RAR se inspeccionó en memoria. Ningún certificado se instaló, empaquetó o añadió a Git. No se encontró identidad de firma utilizable en los almacenes personales del usuario y del equipo.

| Prueba en Windows | Resultado |
|---|---|
| `cargo fmt --all -- --check`, `cargo clippy --workspace --all-targets --offline --locked -- -D warnings`, `cargo test --workspace --offline --locked` | Correcto. 21 pruebas de motor, 7 de informes y 2 de fichas. Se comprobó minimización, vigencia, ausencia de dictamen y separación entre fuente vacía e inaccesible. |
| `npm.cmd run lint`, `npm.cmd test` y `npm.cmd run build` | Análisis, 12 pruebas y compilación con comprobación de tipos correctos. Incluyen 1024 filas, rechazo por tamaño, duplicados, datos contradictorios y fecha futura, varios productos, accesos fallidos y cotejo sin fusión de identidades. Sin los identificadores sintéticos comprobados en el JS de distribución. |
| Chrome y Playwright, laboratorio aislado | Siete fichas, tres en el filtro combinado, una al buscar Gamma dentro del filtro. Se expandió la evidencia y se conservó el lote tras rechazar un archivo incompatible. Diez IP sintéticas en Rápido y seis direcciones coincidentes. Se revisaron los temas claro y oscuro a 1200 × 768 y 830 × 560. Se probó la petición de guardado local con un doble sin escritura. Sin errores o avisos en la consola del navegador. |
| `npm.cmd run tauri -- build --bundles nsis -- --offline --locked` | Instalador NSIS x64 creado al repetir con acceso a la caché de Windows después de un error 10013 en el entorno aislado. Inicio nativo sin resultados, Informe deshabilitado y acceso a Cobertura comprobados. Se abrió el selector de WebView2. La automatización de Windows no logró confirmar el archivo en ese diálogo. La importación de extremo a extremo en el ejecutable queda pendiente. |
| `7z t`, extracción de control, SHA-256 y `Get-AuthenticodeSignature` | Paquete íntegro. El aviso de terceros es idéntico. Los ejecutables portable y extraído difieren solo en los tres bytes del marcador de empaquetado de Tauri, UNK y NSS. Ambos artefactos de distribución figuran sin firma. Sintaxis del script de firma y consulta de certificados comprobadas. No se ejecutó la compilación firmada. |

**Distribución local** en `output/NetInventory-0.3.0-windows-x64/`. Se verificaron las huellas de los tres archivos incluidos en `SHA256SUMS.txt`.

| Archivo | SHA-256 |
|---|---|
| netinventory.exe | `30CE5BAA31FF64732F45790F320EE22291A37BA4A5F97A7740B87A4882DFEE1E` |
| NetInventory_0.3.0_x64-setup.exe | `286B7FC1AD23BF5A8C67666A22A6C1A9D32F0472320A21301859EC8B3B232806` |

**Pendiente.** Las fichas no autentican al emisor ni se incluyen en PDF o Word. Los estados «No detectado · TI» corresponden a dictámenes externos. El motor local conserva indicios sin cerrar RF07. No se han probado redes reales, credenciales, instalación, actualización, firma institucional ni el diálogo nativo de guardado con datos reales. La consulta remota sigue siendo individual en dominio. Quedan pendientes los perfiles delegados y el contraste con equipos de referencia autorizados antes de dar por cerrada F2. Sin publicación remota.

## 0.2.1 · Panel ejecutivo y anexo técnico

Entrega local sobre 70050ad. Incremento de RF08 y RF09 en F3 con [criterios del informe](DECISIONES.md#adr-014--panel-ejecutivo-y-anexo-técnico-opcional--20122026) y [guía de uso](../README.md#informes-en-pdf-y-word). El operador puede exportar un panel ejecutivo sin identificadores o el mismo panel seguido del inventario por IP examinada. Ambos están disponibles como PDF y Word editable. Se emplean las lecturas ya realizadas en el trabajo, sin nuevas sondas. No se ejecutó un escaneo ni una sesión real de inventario durante estas pruebas.

El cambio afecta al motor en `crates/engine/src/job.rs` e `inventory.rs`, la recepción del resultado en `src-tauri/src/main.rs`, los dos generadores en `src-tauri/src/executive/`, el diálogo, el contrato de interfaz, el laboratorio de pruebas y las versiones del paquete. No se agregaron dependencias. Se revisaron los cambios en Git. La entrega queda local sin envío al remoto.

| Verificación | Resultado |
|---|---|
| `cargo fmt --all -- --check`, `cargo clippy --workspace --all-targets --offline --locked -- -D warnings`, `cargo test --workspace --offline --locked` | Pasaron 21 pruebas del motor y 7 de informes. Incluyen sustitución de una lectura anterior, aislamiento entre trabajos, cobertura nula, cancelación, caracteres especiales, 1024 filas, paginación, exclusión de identificadores y protección contra sobrescritura. |
| `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build` con comprobación de tipos | Pasaron el análisis, las 6 pruebas de frontend y el build de producción. Se verificó que el JS compilado excluye los identificadores de prueba inspeccionados. |
| Selector de informe en Chrome con Playwright | Tras consultar una IP sintética en Seguridad, la opción inicial fue Ejecutivo. El doble confirmó la petición de PDF ejecutivo y de Word con anexo. Se observó el aviso de identificadores. Consola sin errores ni advertencias. El laboratorio no escribe documentos desde la UI. |
| PDF y DOCX de ejemplo | Se validaron los XML de los dos DOCX y que no contienen relaciones externas. Se renderizaron con LibreOffice y Poppler y se revisaron las seis páginas de los cuatro ejemplos. Poppler avisó de la fuente Symbol al abrir el PDF directo. La plantilla usa Helvetica y Helvetica Bold. Se verificó además la visualización con PDFium y la extracción del contenido. No se verificó la paginación en Microsoft Word. |
| `npm.cmd run tauri -- build --bundles nsis -- --offline --locked`, `7z t` y `Get-FileHash` | Ejecutable y paquete NSIS 0.2.1 x64 generados. Integridad verificada. Sin firma institucional, instalación ni actualización. Con Vite cerrado se comprobó el inicio del ejecutable, los tres modos, Informe inactivo con cero resultados y cierre normal. |

El ejemplo tiene ocho IP examinadas, cinco respuestas ICMP y seis intentos de inventario. Tres IP aportaron productos, una fuente no devolvió registros, dos intentos no aportaron datos suficientes y dos IP quedaron sin consultar. Se verificaron los porcentajes 62,5 % y 37,5 % sobre las ocho examinadas. Las ocho direcciones aparecen una sola vez en la tabla técnica. La primera página de ambas ediciones queda sin identificadores.

Para reproducir los ejemplos sintéticos, en PowerShell usa `$env:NETINVENTORY_WRITE_SAMPLES='yes'`, ejecuta `cargo test --locked --offline -p netinventory render_both_formats_from_same_summary` y retira la variable con `Remove-Item Env:NETINVENTORY_WRITE_SAMPLES`. El caso escribe o reemplaza únicamente `Ejecutivo` y `Con-anexo-tecnico` en PDF y DOCX en `output/reports/0.2.1/`. Estos ejemplos y los binarios quedan excluidos de Git.

| Archivo en `output/NetInventory-0.2.1-windows-x64/` | SHA-256 |
|---|---|
| netinventory.exe | `6AD6A6AB9C28B7CAD7453A4608C15681913D89C85E61CA8B93DD23951F19D272` |
| NetInventory_0.2.1_x64-setup.exe | `53B08FAA361C56CDB9E7D06D2E6A501C1AD2384EB7703A59A79576A811A67A41` |

**Pendiente de aceptación.** Contrastar los resultados de Windows y Cortex con equipos de referencia autorizados y probar el guardado mediante el diálogo nativo con ese inventario. La aplicación diferencia los registros de Security Center de la protección efectiva. No hay firmas de Cortex validadas. El anexo usa todos los resultados del trabajo. Persistencia, filtrado de exportación y CSV/XLSX continúan pendientes. Las pruebas sintéticas no cierran las fases del producto.

## Antecedentes de la versión 0.2.0

**0.2.0 preliminar para Windows x64**. Incremento local sobre 5e4b3c0. [Guía de modos](../README.md) · [Decisiones de esta versión](DECISIONES.md#adr-011--modos-y-consentimiento-por-equipo--20122026) · [Captura con datos sintéticos](images/inventario-sintetico.png).

El usuario identificó que 0.1.1 solo ofrecía el escaneo rápido. Este corte incorpora Seguridad y Completo en la barra principal y en la consulta individual. En un rango, el descubrimiento examina todas las IP y el inventario se aprueba por equipo. No hay campañas automáticas de autenticación. Se mantiene el carácter preliminar hasta disponer de la matriz de referencia de Windows.

| Área | Resultado de 0.2.0 | Falta |
|---|---|---|
| F0 y F1 · parciales | Descubrimiento con nombre local o PTR en caché. Revisión, reescaneo de selección, tabla configurable, resultado y detalle separados por fila. | Verificar red, tiempos, enrutamiento y cobertura real. Sin catálogo OUI, TCP ni DNS activo. |
| F2 · parcial | Seguridad local y consulta individual por CIM con nombre, sesión integrada y Kerberos. Se muestran equipo, sistema, indicios, versión, servicios y fuentes de antivirus. | Transporte y permisos de laboratorio, cobertura de ambas vistas remotas HKLM, firmas por versión, clasificación concluyente y perfiles alternativos. |
| F3 · parcial | Los dos informes ejecutivos se limitan al descubrimiento ICMP. Paquete NSIS generado. | Persistencia, historial, CSV/XLSX, instalación, actualización y aceptación. |
| F4 · parcial | Completo añade memoria, CPU, discos, serie, programas, servicios y QFE. Lecturas por fuente con búsqueda y estados de cobertura. | Confirmar cobertura y rendimiento. Sin comparación histórica. |
| F5 y F6 | No iniciadas. | Requieren autorizaciones y alcance propios. |

### Verificación del corte 0.2.0

- `cargo fmt --all -- --check`, `cargo clippy --workspace --all-targets --offline --locked -- -D warnings` y `cargo test --workspace --offline --locked` pasaron en Windows. **20 pruebas de motor y 3 del exportador**. Se comprobó que una selección explícita de 1024 IP cabe en la petición sin aumentar el límite de objetivos. Se probaron las fuentes permitidas por modo, sanitización, separación de indicios, servicio detenido, serie inválida, lectura parcial y reconsulta fuera de alcance. En el cliente de prueba se reemplazaron resolución, sesión y lectura por dobles antes de ejecutar Windows PowerShell. Se comprobó el recorrido de datos estructurados y el rechazo de IP o identidad distinta. Estos ensayos cubren partes de T01–T04, T09–T14, T16–T19 y T27.
- `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run typecheck` y `npm.cmd run build` pasaron. **6 pruebas de interfaz y modelo**, incluidas búsqueda por nombre y servicio, orden, lecturas tardías, sustitución después de fallo y 1024 filas sintéticas. Se comprobó la ausencia de identificadores del laboratorio en el JS de distribución.
- Playwright en Chrome, laboratorio aislado. Rango de 10 direcciones, consulta Completo de una fila y Seguridad de otra, navegación a Hardware y Software, búsqueda dentro de programas, lectura parcial y estado de servicio detenido. Se seleccionaron dos IP y se revisó el alcance nuevo en Rápido con cero lecturas de inventario heredadas. Se ocultó Latencia y se revisaron los temas claro y oscuro. Se probó Este equipo en Completo. La última captura muestra datos sintéticos de RAM, procesador y discos. Sin errores ni advertencias de consola en el recorrido. No se ejecutó una auditoría de accesibilidad.
- `npm.cmd run tauri -- build --bundles nsis -- --offline --locked` generó el ejecutable y el paquete 0.2.0 para Windows x64. `7z t` pasó y el listado confirmó ejecutable y avisos. Con Vite cerrado, Windows UI Automation verificó el arranque y el cambio entre los tres modos en el ejecutable de distribución, cero resultados, Informe deshabilitado y cierre normal. La automatización inicial usaba InvokePattern, incompatible con los botones con estado. La repetición con TogglePattern verificó sus estados activos.
- Se revisaron el estado y los cambios de Git. El directorio de distribución está excluido. No se ejecutó el instalador, no se actualizó la instalación existente y no se publicaron cambios de esta versión. Sin firma de editor. **Sin escaneos de red, sesiones reales, inventario de la estación ni comprobación real de Cortex** en las pruebas. No se da por superada ninguna fase completa.

| Archivo en `output/NetInventory-0.2.0-windows-x64/` | SHA-256 |
|---|---|
| netinventory.exe | `7F464006A23F0D92E4723FB49677288B291C803668EA058F2227E8EB504EAE3C` |
| NetInventory_0.2.0_x64-setup.exe | `A88B8F0BB70A531E95EA315345BFEB1D1CB30DB54C01CBC68363105A3F07A4DB` |

### Siguiente validación

F0 y F1 requieren laboratorio aislado aprobado por el responsable. Contrastar primero la identidad y los permisos de una estación de dominio, con DNS interno estable y una sola dirección. Verificar control de alcance, fallo de autenticación sin reintentos, silencio ICMP, destino no compatible, permisos denegados, positivo y negativo conocidos, fuentes contradictorias y servicio detenido mediante fixture. Registrar las versiones y las diferencias contra verdad local sin datos reales en Git. Las reglas deben continuar como no concluyentes mientras falten las firmas y la cobertura requeridas.

## Antecedentes · 19/12/2026


**0.1.1 preliminar para Windows x64**. Rama main, base de viabilidad 5224d17 y primera entrega de escritorio 7b85de7. GitHub Actions [completó en Windows la verificación de 0.1.0](https://github.com/Aquatimez1991/NetInventory/actions/runs/50577775970). Repositorio local inicialmente sin .git y remoto sin ramas. Se conservaron los ocho Markdown originales. Se usó la documentación de desarrollo y frontend 0.1.0 como guía de trabajo, sin incorporar archivos privados de esa biblioteca.

| Fase | Resultado verificable | Falta para cerrar |
|---|---|---|
| F0 abierta | B01–B03 con revisión, [ADR](DECISIONES.md), compilación Windows y pruebas sintéticas. B04 local con COM/WMI y registro HKLM. B05 catálogo experimental. | Transporte remoto con identidad validada, laboratorio de referencia, firma por versión y matriz de positivos, negativos y denegados. |
| F1 parcial | B06 y B07 para rango, revisión, cola acotada, ICMP, vecinos, tabla, pausa y cancelación. Datos en memoria. | Validación autorizada de tráfico, cobertura, límites efectivos, contraste de MAC, ruta y UI en Windows. |
| F2–F6 pendientes | No se habilitaron consultas administrativas remotas. Se generó un NSIS preliminar para verificar el build. | Clasificación validada, perfiles, historia, exportaciones, aceptación del instalador y piloto según [plan](../PLAN_DESARROLLO.md). |

## Plataforma comprobada

Windows NT 10.0.26300 x64, Rust y Cargo 1.94.0 MSVC, Visual Studio 2022 con toolsets 14.29 y 14.44 presentes, SDK 10.0.19041 y 10.0.26100 presentes, WebView2 159.0.4402.72, Node 24.19.0, npm 11.17.0 y Git 2.50.0.windows.1. Versiones observadas en desarrollo. No representan una matriz de compatibilidad.

## Corte 0.1.0 · Pruebas ejecutadas

| Comando o caso | Resultado local |
|---|---|
| `cargo fmt --all -- --check`, `cargo clippy --workspace --offline --locked --all-targets -- -D warnings` | PASA. Sin advertencias de Clippy. |
| `cargo test --workspace --offline --locked` | PASA. 11 pruebas del motor. Cero sondas y cero consultas WMI o HKLM reales por las pruebas. |
| `cargo build --workspace --offline --locked` | PASA. Binario de desarrollo Windows. |
| `npm.cmd ci --ignore-scripts --offline --no-audit --no-fund` | PASA. 31 paquetes desde lock y caché preparada. Se había actualizado el índice npm durante la resolución inicial por una versión ausente de csstype. |
| `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build` | PASA. 4 pruebas de frontend, TypeScript estricto, Biome y Vite. La entrada de producción no contiene los identificadores del proveedor sintético comprobados. |
| `npm.cmd run tauri -- build --bundles nsis -- --locked --offline` | PASA. Compilación optimizada y paquete NSIS x64 por usuario. |
| Apertura del ejecutable release con Vite cerrado | PASA para arranque y cierre. Automatización de Windows detectó la ventana, Escanear habilitado, Este equipo, Interfaz de red, Rango IPv4, En espera y Resultados (0). No se inició consulta. |
| `7z t` y listado del instalador | PASA para integridad del contenedor. Incluye netinventory.exe y THIRD_PARTY.txt. No se ejecutó el instalador. |
| Git | Se inspeccionaron estado, archivos preparados y diff. `git diff --cached --check` sin errores. No se versionan binarios de distribución, configuración privada, resultados reales ni cachés. |

### Evidencia sintética y límites

- T01/T02. IP, CIDR, rangos, duplicados, /31 y /32, extremos, límites y entradas inválidas. Se rechaza una revisión reutilizada, vencida, sin aprobación o con interfaz cambiada.
- T04/T06. Se probaron la interpretación de respuestas y el rechazo de MAC inválida o fuera de enlace mediante funciones puras. La ruta de Windows y la respuesta de un dispositivo real no están validadas.
- T09/T10/T12/T13/T16. Casos parciales de nombres ambiguos, distinto producto del fabricante, acceso denegado, fuente no compatible y cobertura experimental. Se conserva «No concluyente». Sin reconocimiento positivo ni negativo validado.
- T18/T19. Pausa, reanudación, cancelación, drenaje y exclusión entre tareas con dobles. La prueba de concurrencia controla el máximo y una cota de duración. No mide tráfico real por segundo. Se probó retención del cupo, no un bloqueo de COM real.
- T24/T30. Pruebas de orden, filtros y secuencias de respuesta en Node. Playwright en Chrome sobre la página aislada de laboratorio. Se recorrieron confirmación con Enter, límites, pausa, continuación y cancelación. Tras compactar la tabla se observaron 1024 filas sintéticas al finalizar, 744 observadas, 187 sin respuesta y 93 errores. Se verificaron favoritos, detalle, filtro de errores, tema oscuro y estado parcial. [Captura sintética](images/tabla-sintetica.png). Se corrigió el solapamiento de navegación a 320 px y se volvió a inspeccionar. Consola sin errores al repetir el recorrido. No se evaluó con lector de pantalla, zoom real al 200 % ni auditoría completa de contraste.
- La validación visual de Chrome no acredita todas las interacciones de WebView2. El único recorrido del ejecutable real fue de inicio y cierre. No se acreditan los demás casos de [la matriz](../PRUEBAS.md). El flujo de GitHub Actions se define para Windows con pruebas sintéticas. Los resultados de ejecución remota se consultan por commit.

### Artefactos locales

| Archivo | SHA-256 |
|---|---|
| `output/NetInventory-0.1.0-windows-x64/netinventory.exe` | `8BBAE12E07CF91ED071D5A924E81D4A540411DBCE2298F66A855D2FA2A66DB76` |
| `output/NetInventory-0.1.0-windows-x64/NetInventory_0.1.0_x64-setup.exe` | `8E4F14F09D7075E7EE018B4229EF831209547EE7294E261CB5460551604758D5` |

Son huellas de esta compilación, sin firma de editor. No se instaló, desinstaló ni probó una actualización. No se comprobó el funcionamiento del producto sin Internet mediante captura de tráfico.

## Corte 0.1.1 · Informe ejecutivo

Incremento explícito del usuario independiente de la verificación de Cortex. [ADR-010](DECISIONES.md) documenta las diferencias con la exportación tabular CSV/XLSX de F3, que sigue pendiente. El resumen de direcciones es una función adicional. Los resultados no se conservan al cerrar ni se envían a un servicio.

- `cargo fmt --all -- --check`, `cargo clippy --workspace --all-targets --locked --offline -- -D warnings` y `cargo test --workspace --locked --offline` pasaron. 12 pruebas del motor y 3 del exportador. Se rechazaron estados activos, identificadores obsoletos, extensión distinta y reemplazo de un archivo existente. Se verificó el denominador tras cancelar, incluso sin direcciones examinadas.
- `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build` con typecheck y `npm.cmd run tauri -- build --bundles nsis -- --offline --locked` pasaron. Cuatro pruebas de frontend. Se comprobó el contenedor NSIS con 7-Zip. La aplicación de distribución abrió en espera con el botón Informe deshabilitado. La validación de campos vacíos mantuvo cero resultados.
- Con Playwright en Chrome se comprobó que Informe permaneciera deshabilitado durante la ejecución y se habilitara tras cancelar. El diálogo mostró 624 de 1024 direcciones examinadas del trabajo sintético. Se seleccionó Word y el doble de interfaz bloqueó la escritura como corresponde. Se probó Escape y la consola quedó sin errores. La escritura real con el diálogo nativo a partir de un trabajo de red no se ejecutó.
- Para reproducir los dos ejemplos sintéticos, desde la raíz usa `$env:NETINVENTORY_WRITE_SAMPLES='yes'`, `cargo test --locked -p netinventory render_both_formats_from_same_summary` y `Remove-Item Env:NETINVENTORY_WRITE_SAMPLES`. Genera o reemplaza únicamente los dos ejemplos en `output/reports`. No se incluyen documentos de escaneo en Git.
- Se revisó el XML de las seis partes del DOCX, el título, la tabla editable de cinco filas, la ausencia de relaciones externas y los conteos 744, 187, 93 y 0. Se verificó el 72,7 % sobre 1024 examinadas en ambos formatos. Se inspeccionaron las páginas completas, 1/1 del DOCX renderizado con LibreOffice y Poppler y 1/1 del PDF directo mediante PDFium. No se probó la paginación en Microsoft Word.
- Entrega local en `output/NetInventory-0.1.1-windows-x64/` con ejecutable, instalador, avisos y huellas. SHA-256 del ejecutable `58daf07f24c588e6cb7ba1923cd19b270f2d7f0b7aafc52c31f121f837b69984`. SHA-256 del instalador `aecc3d5e13b1fcdfc50d41f7e96b6cc31d9723bd6ef01db15fd54003f27497b6`. Sin firma institucional. No se ejecutó la instalación.
