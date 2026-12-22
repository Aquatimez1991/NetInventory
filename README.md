# NetInventory · 0.4.2 preliminar

Aplicación local de Windows x64 para descubrir direcciones IPv4 en una red privada autorizada y consultar el inventario de un equipo de Windows con la sesión del operador. Al abrir solo lista las interfaces. No guarda contraseñas ni inicia escaneos.

![Confirmación de un segmento de laboratorio en Completo](docs/images/completo-rango-041.png)

*Ejemplo de interfaz con datos sintéticos. Las lecturas remotas y las firmas de Cortex XDR siguen pendientes de contrastar en un laboratorio autorizado.*

## Cobertura en redes mixtas

**Cobertura → Escaneo** muestra las IP examinadas y el inventario disponible de cada fila (equipo, IP, estado de consulta, antivirus, productos registrados, Cortex XDR, producto de seguridad, versión, estado del servicio, fuente y fecha), aun cuando el equipo no respondió a ICMP. Usa la flecha de cada fila para ver fuente y evidencia detallada. La búsqueda acepta equipo, IP, estado de consulta, fuente, versión, servicio o producto. **Cobertura → Por sede** consolida métricas y registros por segmento `/24`, separando fallos de autenticación, permisos, tiempo agotado, incompatibilidad e identidad sin validar, y permite revisar las filas directas e importadas por separado sin abrir cada ficha. Un escaneo Rápido por sí solo deja las IP «Sin consultar». La consulta remota puede realizarse de forma individual o mediante **Consultar lote autorizado…** únicamente para pares IP → FQDN explícitos presentes en el lote importado de TI (deteniéndose ante un fallo de autenticación o falta de dominio, sin usar respuestas ICMP ni caché DNS como destino). Un grupo de trabajo no necesita dominio para la revisión local.

**Cobertura → Importar datos** permite revisar hasta 1024 observaciones sin establecer conexiones con los equipos. Se admiten [fichas JSON de cobertura o una tabla CSV o TSV](docs/COBERTURA.md). En **Importadas**, escribe un rango en **Segmento** para revisar una sola sede. Puedes cambiar de segmento sobre el mismo lote.

1. Para preparar una ficha en una estación autorizada, abre **Este equipo**. Si necesitas cotejarla por dirección, selecciona su IP privada en **IP en la próxima ficha** antes de revisar. La opción inicial omite la dirección.
2. Pulsa **Revisar este equipo** y después **Guardar ficha JSON…**. Usa una carpeta autorizada. Una ficha requiere el nombre del equipo y contiene datos internos en texto claro.
3. En la estación del analista, elige las fichas juntas en **Cobertura → Importar datos…**. Si ya hay un alcance de red, **Solo IP del alcance actual** filtra las direcciones coincidentes. El recuento corresponde a direcciones distintas. El filtro no atribuye automáticamente la ficha a la máquina actual.
4. En **Importadas**, elige **Sin Cortex o sin antivirus · TI** o cada criterio por separado. Estos filtros requieren un dictamen de verificación completa declarado por la fuente. Las fichas generadas por esta versión conservan indicios y registros, sin certificar ausencias. **Sin registros de antivirus** separa las fuentes leídas y vacías de las lecturas fallidas. Un producto registrado no acredita protección activa.

![Cobertura de una tabla sintética filtrada por segmento](docs/images/segmento-importado.png)

El lote se conserva en memoria hasta reemplazarlo, quitarlo o cerrar la aplicación. En Seguridad y Completo, la columna **Ficha · Archivo** muestra referencias del lote actual por dirección. No modifica las lecturas directas ni los informes PDF o Word. Consulta los [criterios de autenticación y firma](docs/COBERTURA.md#firma-de-la-aplicación).

## Cómo obtener más información

Los tres modos permiten confirmar el rango completo sin elegir un equipo ni escribir un nombre DNS. Todos comprueban la conectividad de las IP. Seguridad y Completo añaden la lectura de la estación actual si su IP está dentro del alcance y muestran fichas de archivo disponibles para las demás direcciones. Las lecturas directas de otros equipos se solicitan individualmente. Si solo dispones de respuestas de red, el antivirus remoto queda sin verificar.

| Modo | Datos que intenta leer |
|---|---|
| **Rápido** | Respuesta ICMP, latencia, MAC si Windows tiene un vecino válido y nombre si existe en la caché inversa de Windows. No inicia una sesión de inventario. |
| **Seguridad** | Identidad, fabricante, modelo, dominio o grupo, sistema operativo y compilación. Indicios de Cortex XDR o Traps, versión observada, servicios candidatos y antivirus registrados en Security Center. |
| **Completo** | Añade RAM, CPU, serie de BIOS, discos locales, programas, servicios y actualizaciones registradas en QFE. Los datos dependen del sistema y de los permisos. |

Para revisar la estación actual sin escanear una red, abre **Este equipo**, elige **Seguridad** o **Completo** y pulsa **Revisar este equipo**. Usa WMI y el registro local de máquina, vistas de 32 y 64 bits. No incluye aplicaciones de perfiles personales.

### Escaneo de red

1. Escribe un segmento privado conectado directamente en **Rango IPv4**. Puedes indicar una IP, un CIDR alineado como `192.168.1.0/24` o un intervalo como `192.168.1.1-254`. La opción **Automática** identifica la interfaz que contiene el rango completo. Si hay varias coincidencias debes elegir una. Cambiar de interfaz conserva el texto. **Subred** rellena el campo. Si el segmento queda fuera de las subredes locales, **Ver en Cobertura** abre el filtro de archivos con el mismo rango. El escaneo activo sigue limitado al enlace directo.
2. Elige el modo y pulsa **Escanear**. En una interfaz /24 el formato abreviado `.0-254` se interpreta como los 254 hosts del /24. Revisa la lista exacta. En Seguridad y Completo puedes **Añadir fichas…** de forma opcional antes de confirmar. Cada revisión es de un solo uso y dura dos minutos.
3. Si el escaneo finaliza, Seguridad y Completo leen esta estación cuando está incluida y autorizada. La cancelación omite esa lectura. Para leer otras filas sin repetir el descubrimiento, pulsa **Consultar…** o el nombre del modo en la columna **Windows**. También funciona si hubo silencio ICMP. El botón de **Ficha · Archivo** abre los datos de esa fuente con su fecha. Si hay varias fichas para la IP se conservan por separado.
4. Expande la fila con la flecha. En **General** aparecen la identidad y el sistema. En **Seguridad** verás candidatos y limitaciones. **Hardware**, **Software**, **Servicios** y **Actualizaciones** corresponden a Completo. **Evidencia** muestra la fecha y el estado por fuente. Los listados largos incluyen un buscador propio.
5. **Todas** incluye todas las IP examinadas y **Con respuesta** muestra las que respondieron a ICMP. Las 254 direcciones de host de un /24 caben en una página desplazable. El pie conserva el alcance confirmado y los totales del trabajo incluso si modificas el campo de entrada. Busca por IP, nombre, MAC, antivirus o estado. **Elegir columnas** permite mostrar también versión, servicios y hora en Rápido. La estrella marca favoritos del trabajo actual. **Reescanear selección** abre un trabajo nuevo con las IP marcadas. Un trabajo nuevo reemplaza los resultados anteriores. Una consulta individual reemplaza la lectura de esa fila, incluso si falla.
6. **Pausar** y **Cancelar** afectan al descubrimiento y dejan terminar las sondas ya iniciadas. El inventario tiene una ventana de 45 s por equipo y no se reintenta automáticamente. Si una lectura local permanece bloqueada, espera a que termine antes de iniciar otra.

### Requisitos para un equipo remoto

Introduce el nombre DNS completo confirmado por TI. La estación y el equipo deben compartir el dominio DNS de Windows. El nombre debe resolver a una única dirección, la IP aprobada. Los nombres de la caché no autorizan consultas. El cliente usa Windows PowerShell del sistema y una sesión CIM mediante WinRM y Kerberos. Requiere WinRM ya configurado y permisos de lectura. No se admite autenticación por IP, grupos de trabajo remotos ni credenciales alternativas. Si falla la identidad o el acceso, consulta al administrador. No reduzcas las protecciones de Windows.

La fuente de programas remotos es [Win32_InstalledWin32Program](https://learn.microsoft.com/en-us/windows/win32/wmisdk/win32-installedwin32program). Su cobertura difiere de HKLM y Microsoft no indica soporte en Server. Una fuente no compatible o vacía no acredita ausencia. La columna Fabricante procede del inventario de Windows. No se incluye un catálogo OUI. El informe puede incluir la última consulta de inventario de cada fila.

La acción de escaneo está limitada a 1024 IP únicas, ocho consultas en vuelo y 25 inicios por segundo por proceso. Se excluyen la dirección de red y la de difusión en CIDR hasta /30. Se incluyen los extremos en /31 y /32 si son válidos en la interfaz. No ejecutes varias instancias al mismo tiempo. Todavía no hay política institucional de segmentos aprobados ni historial persistente.

### Compatibilidad por tipo de red

| Entorno | Mecanismos compatibles hoy | Limitación / requisito TI |
|---|---|---|
| Equipo de dominio en subred directa | Sesión integrada Windows + WinRM/Kerberos con FQDN validado y `Win32_ComputerSystem` (individual o lote autorizado desde lista TI). | Requiere WinRM habilitado por TI, DNS interno único, SPN HTTP coherente y permisos de lectura. No sustituye `HKLM` remoto (Server requiere evaluación de `StdRegProv`). |
| Grupo de trabajo / equipo aislado | Revisión local en **Este equipo** (WMI nativo + `HKLM` 32/64) y exportación de ficha JSON v1. | Sin consultas remotas directas en grupo de trabajo (no se usa NTLM por IP, `TrustedHosts` ni PsExec). |
| Segmentos institucionales enrutados | Revisión de archivos importados (**Cobertura → Importadas** y **Por sede**). | Descubrimiento e inventario activo siguen limitados a subredes RFC1918 conectadas directamente; ver [ADR-022](docs/DECISIONES.md#adr-022--evaluación-de-segmentos-enrutados--21122026). |

## Informes en PDF y Word

Al terminar o cancelar el escaneo, abre **Informe**. Si solo ejecutaste Rápido y quieres identificar los antivirus, primero pulsa **Consultar…** en las filas autorizadas y elige Seguridad o Completo. La revisión independiente de **Este equipo** queda fuera del trabajo. Exportar no inicia consultas.

| Contenido | Uso |
|---|---|
| **Ejecutivo** | Un panel de una página con resultados de red, registros de antivirus, inventarios parciales, indicios de Cortex XDR y una acción recomendada. Omite IP y nombres. Es la opción inicial. |
| **Ejecutivo con anexo técnico** | Conserva el panel y añade una tabla por IP examinada con nombre y sistema si se conocen, respuesta ICMP, modo, fecha UTC, estado de lectura, productos de Security Center e indicios de Cortex con versión y servicio cuando existen. Contiene identificadores internos. |
| **CSV tabular UTF-8 (`.csv`)** | También accesible desde **Cobertura → Escaneo → Exportar CSV…**. Exporta todas las filas examinadas con estado de consulta, fuente, fecha UTC ISO-8601, antivirus, productos registrados, estado de Cortex, producto de seguridad, versión, servicio, regla y evidencia. Incluye BOM UTF-8, protección contra fórmulas y formato compatible con la reimportación. |

Elige **PDF**, **Word editable (.docx)** o **CSV tabular UTF-8 (.csv)** y pulsa **Guardar como…** en una carpeta autorizada. Usa un nombre nuevo. La aplicación incluye el trabajo completo aunque tengas filtros o favoritos. El documento permanece tras cerrar NetInventory y su carpeta podría sincronizarse. No se exportan MAC, números de serie, credenciales ni el listado general de software. Word conserva los nombres Unicode. El PDF representa los caracteres fuera de su alfabeto mediante códigos entre corchetes.

El desglose de red usa las IP seleccionadas. La tasa de respuesta ICMP y el desglose de antivirus usan las examinadas. El texto principal indica cuántas IP con solicitud de inventario devolvieron al menos un antivirus. Si una dirección registra varios productos se cuenta una sola vez. Una IP puede corresponder a un equipo con varias direcciones. El panel no es una tasa de protección institucional.

- **Con antivirus registrado** indica que Security Center devolvió al menos un producto. No garantiza que esté activo ni actualizado.
- **Sin registros en la fuente** indica que la lectura terminó correctamente sin productos. No demuestra ausencia de antivirus.
- **Sin datos suficientes** identifica lecturas sin evidencia por fallo, cobertura parcial o fuente no compatible.
- **Sin consulta de inventario** identifica IP examinadas solo en la fase de red.

Se conserva la última consulta de cada IP del trabajo en memoria. Si una nueva lectura falla, el informe deja de presentar los productos anteriores. Las direcciones canceladas antes de iniciar la sonda solo se cuentan en el panel. Sin direcciones examinadas, la tasa indica N/D y se deshabilita el anexo.

## Interpretación

| Estado | Qué se comprobó |
|---|---|
| Respondió | Llegó una respuesta ICMP válida de la dirección. La MAC solo se muestra con un vecino alcanzable en el enlace directo. |
| Sin respuesta | No se confirmó una respuesta del destino. Puede existir filtrado o un problema de conectividad. |
| Error | Falló la comprobación o la ruta directa. Consulta el detalle. |
| Sin verificar | El modo rápido no consulta software, servicios ni antivirus del destino. |
| No concluyente | Las lecturas pueden mostrar candidatos. Aún faltan reglas corroboradas para afirmar instalación o ausencia. |

La presencia de un servicio no demuestra protección ni conexión a consola. Security Center es una fuente complementaria. No hay telemetría, API de Cortex, remediación ni almacenamiento de credenciales. Los datos de los resultados viven en memoria hasta el cierre. Las copias al portapapeles pueden permanecer fuera de la aplicación.

## Compilación y pruebas

Estación Windows x64 con MSVC, SDK de Windows, Rust 1.94 estable, Node 24, npm y WebView2 Runtime previamente instalado. Para generar NSIS se necesitan las herramientas de empaquetado de Tauri. En un entorno nuevo la preparación del build puede descargar dependencias. El instalador se configura por usuario y omite la descarga de WebView2.

```powershell
npm.cmd ci --ignore-scripts
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
cargo fmt --all -- --check
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
npm.cmd run tauri -- dev
```

Para generar el instalador tras cerrar desarrollo ejecuta `npm.cmd run tauri -- build --bundles nsis -- --locked`. Los artefactos se generan en `target/release/` y `target/release/bundle/nsis/`. Las compilaciones locales carecen de firma institucional. No hay actualización automática.

Para probar la presentación sin tráfico de descubrimiento ejecuta `npm.cmd run dev` y abre [el laboratorio local](http://127.0.0.1:1420/tests/lab.html). **Solo en esa página**, con la banda de datos sintéticos, usa `10.0.0.0/24` para reproducir 254 filas con 23 respuestas o `10.0.0.1-10.0.4.0` para 1024 filas. Para el ejemplo de diez filas usa `10.0.0.1-10.0.0.10`, modo Completo y la estación sintética `10.0.0.5`. El nombre de prueba para la primera fila es `pc.lab.test`. Su adaptador de prueba no importa el cliente IPC. El build distribuye únicamente la entrada de producción.

## Documentación

- [Estado, comprobaciones y próximos pasos](docs/ESTADO.md)
- [Decisiones, seguridad y evaluación de dependencias](docs/DECISIONES.md)
- [Requisitos](PRD.md), [arquitectura objetivo](ARQUITECTURA.md) y [fases](PLAN_DESARROLLO.md)
- [Pruebas y aceptación](PRUEBAS.md), [referencias](REFERENCIAS.md) y [avisos de terceros](THIRD_PARTY.txt)

La especificación describe el producto objetivo. Consulta el estado para distinguir el alcance compilado de las funciones pendientes.
