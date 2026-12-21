# Decisiones técnicas · 19/12/2026

El paquete original contiene ocho Markdown en la raíz. El documento consolidado incluye literalmente las siete piezas y dos plantillas. Conservamos los originales y sus rutas para evitar dos especificaciones editables. [PRD](../PRD.md), [arquitectura](../ARQUITECTURA.md), [fases](../PLAN_DESARROLLO.md), [pruebas](../PRUEBAS.md) y [referencias](../REFERENCIAS.md) siguen vigentes. Las decisiones y el [estado](ESTADO.md) de esta carpeta actualizan solo las plantillas. Las guías de desarrollo y UX se usaron como orientación y no se redistribuyen.

## ADR-001 · Escritorio Windows x64 · adoptado para la primera versión

No había una aplicación previa. Rust separa reglas y acceso a Windows del proceso de presentación. Tauri 2 usa WebView2 instalado y [comandos tipados](https://v2.tauri.app/develop/calling-rust/). React con TypeScript y Vite coincide con el PRD y permite un build estático. Angular era viable pero no había componentes que reutilizar. Se priorizan tabla, accesibilidad, evidencia y mensajes en español. Alternativa egui descartada para mantener la tecnología solicitada. Reabrir si cambia el parque de estaciones o las restricciones de WebView.

## ADR-002 y ADR-005 · Identidad y lecturas · local adoptado, remoto pendiente

La primera prueba usa la sesión actual, WMI nativo con privacidad de paquete, consultas constantes y lectura HKLM por vistas. No hay campo de contraseña ni entrada de namespace o consulta. La [implementación de wmi 0.18.4](https://github.com/ohadravid/wmi-rs/blob/7673bc88b3d49f6547918cd36a0a2c3c15ec9953/src/connection.rs) fija RPC_C_AUTHN_WINNT en set_proxy_blanket. No garantiza Kerberos. El cifrado del paquete no resuelve la identidad de un destino elegido por IP. Por eso no se publica un comando remoto. Se requiere una prueba de transporte autenticado con nombre autorizado, política del administrador y laboratorio. Alternativas pendientes de evaluación son COM directo con autenticación explícita o CIM sobre WinRM ya configurado por TI. No cambiar controles para obtener acceso. Ver [seguridad DCOM](https://learn.microsoft.com/en-us/windows/win32/wmisdk/securing-a-remote-wmi-connection), [consultas WMI por arquitectura](https://learn.microsoft.com/en-us/windows/win32/wmisdk/requesting-wmi-data-on-a-64-bit-platform) e [inventario por registro](https://learn.microsoft.com/en-us/powershell/scripting/samples/working-with-software-installations).

## ADR-003 · Descubrimiento acotado · adoptado para prueba

Motor propio sobre [IcmpSendEcho2Ex](https://learn.microsoft.com/en-us/windows/win32/api/icmpapi/nf-icmpapi-icmpsendecho2ex) para fijar origen, [GetBestRoute2](https://learn.microsoft.com/en-us/windows/win32/api/netioapi/nf-netioapi-getbestroute2) para exigir ruta directa y [GetIpNetEntry2](https://learn.microsoft.com/en-us/windows/win32/api/netioapi/nf-netioapi-getipnetentry2) para leer el vecino exacto alcanzable tras una respuesta. Una entrada previa no acredita disponibilidad. Queda pendiente medir cobertura contra ARP activo. Sin DNS, conexiones TCP, controladores ni inferencias de sistema operativo. Revisar tras el laboratorio.

Inspección documental de GitHub del 19/12/2026. Se revisaron metadatos, licencias y manifiestos o README. Solo wmi se incorporó y compiló. No se copiaron fuentes. Las fechas indican la última revisión observada, no un compromiso de mantenimiento.

| Referencia y revisión | Fecha | Licencia observada | Soporte y decisión |
|---|---|---|---|
| [nscan 1.7.0](https://github.com/shellrow/nscan/tree/bbc6b6ee49a03fc1f5cbe86e5365c5a9d4a76619) | 01/11/26 | MIT | nex, netdev, Tokio y TLS. Alcance más amplio, requisitos de captura Windows sin validar. Descartado. |
| [Happy IP Scanner 0.1.0](https://github.com/nikhilakki/happy-ip-scanner/tree/64a166b5888b770ae882d7afab4d79cfbc635e59) | 24/10/26 | MIT | Multiplataforma, eframe y Tokio. Otra UI y soporte Windows sin probar. Solo referencia. |
| [Angry IP Scanner](https://github.com/angryip/ipscan/tree/5646aa840f4bead5ae491eefc81f5fd3e01e9267) | 16/11/26 | GPL-2.0 según GitHub | Windows con Java 21. Solo referencia de interacción. |
| [wmi 0.18.4](https://github.com/ohadravid/wmi-rs/tree/7673bc88b3d49f6547918cd36a0a2c3c15ec9953) | 23/10/26 | MIT OR Apache-2.0 según Cargo.toml | Windows COM y windows 0.62.2, sin características opcionales. Solo local. |
| [Open-AudIT](https://github.com/Opmantek/open-audit/tree/1468aefd81ed006e68e26e4e071805f621a450a5) | 24/11/26 | AGPL-3.0 según GitHub | PHP, Nmap y runtime VC en Windows. Solo referencia de inventario. |

## ADR-004 · Persistencia · propuesta para F3

rusqlite frente a sqlx por su API síncrona adecuada para un escritor local acotado. Referencia evaluada rusqlite 0.38.0 MIT. No se agrega aún. F3 necesita migraciones, recuperación, ACL de usuario, retención de 30 días y purga. En esta entrega los datos operativos viven en memoria y se pierden al salir.

## ADR-006 · Trabajo bloqueante · adoptado con validación pendiente

Un trabajo por proceso y cupos ocupados hasta la salida del worker. ICMP con presupuesto de 1 s. En el diagnóstico local el vencimiento de 45 s impide presentar un resultado tardío y conserva la exclusión mientras siga el hilo. Si COM no vuelve, se necesita cerrar el proceso. Evaluar aislamiento por proceso para inventario remoto. Nunca terminar servicios.

## ADR-007 · Catálogo candidates-0.1.0 · experimental

El [artículo del fabricante](https://knowledgebase.paloaltonetworks.com/KCSArticleDetail?id=kA14u0000004OGWCA2) ilustra una ruta Traps. La [matriz de Windows](https://docs-cortex.paloaltonetworks.com/r/Cortex-Cloud-Runtime-Security/Cortex-XDR-Compatibility-Matrix/Windows) advierte sobre el registro en Security Center de Windows Server. Ninguna fuente valida una firma universal de desinstalación ni servicio. Los textos Cortex XDR y Traps del PRD solo filtran candidatos por nombre. Editor, versión y estado observados son descriptivos. Cero firmas, versiones o arquitecturas validadas. Servicio asociado y protección efectiva desconocidos. Ninguna combinación emite un positivo o negativo confirmado. Cada consulta local indica regla y hora. Reabrir con evidencia fechada y contrastada por el responsable de laboratorio para las versiones objetivo, actualización, residuos y servicios detenidos.

## ADR-008 · Amenazas y alcance · adoptado para prueba

| Riesgo | Control y límite residual |
|---|---|
| Alcance inesperado o cambio de ruta | Solo IPv4 RFC1918 del prefijo directamente conectado, entrada explícita, revisión del conjunto exacto, límite de 1024 direcciones y rechazo por defecto. La declaración del operador no sustituye una lista institucional firmada. El enrutamiento puede cambiar entre comprobación y envío. |
| Robo de identidad o bloqueo de cuenta | Sin credenciales alternativas, transferencia de secretos, conexiones administrativas a otros equipos ni reintentos. |
| IPC manipulado, entradas extensas, sobrecarga | Revalidación en Rust, sin shell ni plugin de archivos, límites de tamaño, frecuencia y concurrencia. No se considera confiable la presentación. |
| Datos sensibles o diagnóstico engañoso | Sin logs de resultados, exportación ni historial, solo metadatos de candidatos. Las observaciones se descartan al salir. Proteger la sesión y las capturas. |
| Manipulación de dependencias y reglas | Lockfiles, catálogo compilado y revisión previa a distribución. Sin firma de código institucional ni auditoría completa de transitivas. |

Los responsables de TI y laboratorio deben aprobar cualquier ampliación de red, política de identidad y cobertura de firmas antes del piloto.

## ADR-009 · Tabla de escritorio · adoptada en el corte de F1

Siguiendo la preferencia por [Advanced IP Scanner](https://www.advanced-ip-scanner.com/help/), la acción de escaneo y el rango comparten barra. Subred requiere una interfaz privada elegida y solo rellena el campo. Tabla de 28 px por fila, cabeceras fijas, filtros, orden, favoritos por trabajo, copia explícita e indicios desplegables en línea para no restar ancho. Sin menús de control remoto. La tabla conserva desplazamiento horizontal cuando el ancho lo exige. Las columnas sin fuente de datos se omiten, salvo Cortex marcado «Sin verificar». El perfil de presentación aplicado conserva React y separa el gateway IPC del estado y las vistas.

Para 1024 observaciones se optó por páginas de hasta 100 filas y reemplazo de snapshots por trabajo y secuencia, sin un segundo almacén de estado ni dependencia de virtualización. La UI solicita la siguiente instantánea 300 ms después de recibir la anterior en condiciones normales. Se descartan respuestas antiguas. Ventaja frente a eventos individuales, la instantánea recupera filas aunque se omita una actualización. Coste de serialización lineal que se debe medir antes de aumentar el alcance. La paginación no cubre virtualización continua, ajuste de ancho ni selección múltiple. El estado de la sesión no se recupera al reiniciar el proceso.

### Componentes incorporados

| Componente | Uso y licencia declarada |
|---|---|
| Tauri 2.12.7, tauri-build 2.7.6, API JS 2.12.5 y CLI 2.12.6 | Escritorio, IPC y empaquetado. MIT OR Apache-2.0. |
| windows-sys 0.61.2, ipnet 2.12.3, serde 1.0.230 | IP Helper, CIDR y DTO. MIT OR Apache-2.0. |
| winreg 0.56.0, Tokio 1.54.1 | Acceso local HKLM, canal y vencimiento. MIT. |
| React y React DOM 18.3.1, Vite 8.3.8 | Vistas y build. MIT. Tipos de React y React DOM bajo MIT. |
| lucide-react 0.487.0 | Iconos SVG locales. ISC con avisos de Feather. |
| TypeScript 5.9.3, Biome 2.3.11 | Tipos y análisis local. Apache-2.0 y MIT OR Apache-2.0 respectivamente. Pruebas frontend con node:test. |

Los manifiestos y lockfiles fijan versiones directas y transitivas resueltas. [Avisos](../THIRD_PARTY.txt) incluye los textos seleccionados para ejecución directa. Se revisó la declaración de licencia de las dependencias directas. La revisión de toda la cadena, firma y aceptación institucional siguen pendientes. No se ha otorgado una licencia al código propio sin decisión del titular.

## ADR-010 · Exportación ejecutiva 0.1.1 · adoptada

El usuario añadió el informe ejecutivo PDF y Word. Es un incremento independiente sobre el trabajo rápido en memoria. No presupone que F2 o F3 estén superadas. Se aplican los criterios editoriales de AI Document Studio 0.1.0 a una síntesis institucional A4 de una página, sin plantilla de entidad ni logos inventados. La aplicación no requiere acceder al perfil, a GitHub ni a un modelo para generar archivos.

El motor fija la hora UTC al iniciar y toma la duración del reloj monotónico. Solo admite trabajos terminados o cancelados con los hilos drenados. La interfaz entrega un identificador y un formato. El backend recupera los totales, verifica el denominador y escribe el documento únicamente tras la elección explícita del destino en el diálogo del sistema. Los filtros de tabla y favoritos nunca alteran el denominador. No se expone a la UI una primitiva de escritura arbitraria. Se usa creación exclusiva para evitar sobrescrituras. El archivo de salida queda sujeto a las políticas de la carpeta elegida, incluida su posible sincronización externa.

Se eligió un modelo común con dos salidas nativas frente a Office COM o conversión en línea. [pdf-writer 0.16.0](https://docs.rs/pdf-writer/0.16.0/pdf_writer/) (MIT OR Apache-2.0) escribe el PDF con fuentes estándar y textos acotados. [zip 4.6.1](https://docs.rs/zip/4.6.1/zip/) (MIT) empaqueta las partes de [WordprocessingML](https://learn.microsoft.com/en-us/office/open-xml/word/structure-of-a-wordprocessingml-document) sin compresión, macros ni referencias externas. [rfd 0.17.2](https://docs.rs/rfd/0.17.2/rfd/struct.FileDialog.html) (MIT) abre el diálogo de Windows desde Rust. time 0.3.55 (MIT OR Apache-2.0) proporciona la fecha UTC. Todas las dependencias se fijan en Cargo.lock y se actualizan los avisos. Si se añaden textos libres, internacionalización o más contenido, revisar soporte de fuentes, paginación y privacidad antes de ampliar la plantilla.

## ADR-011 · Modos y consentimiento por equipo · 20/12/2026

El usuario señaló que 0.1.1 solo implementaba el descubrimiento de RF04 y que las filas no mostraban inventario. Se cotejó el contenido de los cinco documentos técnicos con [la especificación consolidada](../NetInventory_Especificacion_Completa.md). El código 0.2.0 incorpora un incremento de RF02–RF04, RF06–RF09 y RF12. Este cambio no cierra las puertas de aceptación de F0, F1, F2 o F4.

- Rápido usa una consulta PTR de [caché local](https://learn.microsoft.com/en-us/windows/win32/dns/dns-constants) con [DnsQuery_W](https://learn.microsoft.com/en-us/windows/win32/api/windns/nf-windns-dnsquery_w) y DNS_QUERY_NO_WIRE_QUERY después de una observación. Para la estación se lee el nombre de Windows. No hay resolución inversa activa, inferencia de tipo por nombre ni sustitución de una IP por un registro DNS.
- La revisión conserva modo, interfaz y direcciones. Seguridad y Completo encadenan el descubrimiento con **una consulta de inventario elegida** si el trabajo termina. La UI presenta el equipo y pide aprobación en el diálogo. La orden de inventario vuelve a validar en Rust el identificador del trabajo terminado, la pertenencia de la IP a las filas ya examinadas, la interfaz, el modo de lectura y la autorización. El equipo y el nombre se envían en la orden individual. No quedan sellados en el token del descubrimiento. Un cliente de presentación comprometido sigue siendo un riesgo que exige revisar el consentimiento antes de un piloto.
- La selección múltiple reinicia únicamente el descubrimiento de los elegidos, con revisión previa y un trabajo nuevo. Se admiten hasta 16 384 caracteres para poder enviar las 1024 IPv4 en forma de lista. El límite de IP se mantiene. Cada consulta por fila sustituye su evidencia anterior y admite silencio ICMP. No se autentica la sesión Windows contra una lista de direcciones descubiertas.
- Se actualiza ADR-009. Tabla compacta con IP fija al desplazar en escritorio, columnas ocultables, búsqueda, orden, favoritos y páginas de 100. La aplicación asocia las lecturas a las filas en memoria de React tras el cierre del descubrimiento. El siguiente trabajo descarta el anterior. No hay historial ni persistencia de preferencias. Los informes PDF y DOCX mantienen la fuente sellada de ADR-010 y mencionan explícitamente su alcance ICMP. No incluyen lecturas, identidades ni series.

## ADR-012 · Lectura Windows limitada · 20/12/2026

Actualiza ADR-002, ADR-005, ADR-006 y ADR-008. Se incorpora el transporte alternativo previsto en la arquitectura como función preliminar de laboratorio. El diagnóstico de la estación sigue usando WMI nativo con privacidad de paquete y HKLM de máquina en ambas vistas. A distancia se requiere una sola IP revisada, el nombre DNS completo proporcionado por el operador en el sufijo de la estación, ruta directa y sesión integrada de Windows. Se verifica la resolución a la única IP aprobada, incluyendo el rechazo de respuestas adicionales IPv4 o IPv6. El cliente [CIM de Windows PowerShell](https://learn.microsoft.com/en-us/powershell/module/cimcmdlets/new-cimsession?view=powershell-5.1) especifica [Kerberos en WinRM](https://learn.microsoft.com/en-us/windows/win32/winrm/authentication-for-remote-connections). La primera lectura contrasta nombre y dominio antes de consumir más fuentes. Se excluyen destinos por IP sin nombre, alias, credenciales alternativas, fallback a NTLM y cambios en los controles del sistema. Una estación sin dominio puede usar el diagnóstico local. En redes con varios registros o nombres alternativos el rechazo conservador puede limitar la cobertura.

El proceso auxiliar es exclusivamente local. Rust elige el binario bajo el directorio de sistema, desactiva la carga de perfiles y suministra el script constante empaquetado. Los datos y la lista fija de propiedades se envían por un canal privado de entrada estándar. No se interpolan en el código ni se aceptan consultas o rutas de la vista. Solo se usa [Get-CimInstance](https://learn.microsoft.com/en-us/powershell/module/cimcmdlets/get-ciminstance?view=powershell-5.1) para recuperar metadatos, sin métodos de control. Una única sesión, 8 s por operación solicitados, terminación del auxiliar local tras 43 s y presupuesto exterior de 45 s. El cupo se retiene hasta salir del trabajador. El cierre de la ventana durante una consulta y los bloqueos reales de COM no están acreditados. Sin reintentos de la aplicación. Un error de autenticación, acceso, conexión o tiempo detiene las consultas posteriores. La ausencia de una clase puede dejar otras fuentes disponibles.

Se añade serde_json 1.0.154 como dependencia directa para el intercambio tipado de la lectura CIM. Ya figuraba en el lockfile. Licencia MIT OR Apache-2.0 según el paquete local, texto MIT en los avisos. Respuesta acotada a 6 MiB, 120 caracteres por campo, listas de programas y servicios hasta 1024 por fuente en Completo y candidatos hasta 32 en Seguridad. Las fuentes truncadas se marcan parciales. Las marcas horarias corresponden al registro local del lote, no al reloj del destino.

**Riesgos pendientes.** El cliente de WinRM vuelve a resolver el nombre y elige su propia ruta. La comprobación previa no inmoviliza DNS ni la interfaz entre verificación y conexión. El contraste del nombre no elimina ese intervalo. No se validó negociación real, compatibilidad de las directivas ni certificados en laboratorio. Se requiere un entorno de dominio y DNS interno administrado antes del uso remoto. Sin pruebas de red, cierre de proceso o autorización de piloto no se afirma compatibilidad operativa.

## ADR-013 · Evidencia y alcance de las fuentes · 20/12/2026

La regla experimental candidates-0.2.0 conserva las restricciones de ADR-007. Se muestran versiones y estados de servicios observados como indicios por nombre. La lectura completa de las fuentes planificadas y el dictamen de instalación son dimensiones diferentes. No hay firmas validadas para afirmar positivo o negativo. En Seguridad se filtran programas y servicios. En Completo se incorporan además hardware, programas, servicios y actualizaciones QFE. No se leen perfiles personales, rutas de ejecución, cuentas de servicio o contenido de archivos.

Para programas remotos se usa [Win32_InstalledWin32Program](https://learn.microsoft.com/en-us/windows/win32/wmisdk/win32-installedwin32program), que Microsoft documenta sin soporte de servidor. No sustituye la prueba de las vistas remotas de HKLM de B04. No se utiliza Win32_Product ni se activa Remote Registry. El fabricante de la tabla es el declarado por Windows, no una estimación de OUI. Security Center y QFE son fuentes complementarias de cobertura variable.

## ADR-014 · Panel ejecutivo y anexo técnico opcional · 20/12/2026

El usuario solicitó gráficos y evidencia por equipo en PDF y Word. Actualiza ADR-010 y ADR-011. Se mantiene el resumen inicial sin identificadores y se ofrece el mismo documento con anexo paginado cuando el operador elige incluirlos. Esta decisión evita exponer la lista de direcciones a quienes solo necesitan cifras y permite entregar un único archivo al personal técnico.

**Fuente y vigencia.** El motor Rust asocia al trabajo una proyección por IP con el último intento de inventario, hora de registro UTC, estado, modo, nombre y sistema, resultados de la fuente de antivirus e indicios de Cortex. La fuente se reconoce por su tipo interno. Los mensajes libres de diagnóstico, el listado de software y los identificadores físicos no forman parte de esa proyección. Al reconsultar se invalida la versión previa, incluso ante identidad no válida o vencimiento. Una lectura tardía no puede sustituir un vencimiento. El motor rechaza exportaciones de un identificador obsoleto, un trabajo activo o una lectura en curso. La interfaz solo proporciona identificador, edición y formato. No se incorporan lecturas independientes de la estación, no hay persistencia adicional y el exportador no contacta equipos.

**Criterios.** Se cuenta una vez cada IP, no cada producto. Un resultado de Security Center con nombres, incluso parcial, aporta evidencia positiva de registro. Un resultado vacío solo va a la categoría sin registros cuando la fuente completó su lectura. El resto de intentos sin productos van a datos insuficientes. Las IP sin intento tienen categoría propia. El silencio ICMP no invalida el inventario. La confirmación de instalación de Cortex y la protección efectiva siguen pendientes. Se distinguen porcentajes sobre el alcance, sobre las IP examinadas y conteos sobre intentos de inventario. Se evita calcular porcentajes sin denominador.

**Diseño y riesgo.** Se usaron los criterios de AI Document Studio para jerarquía, resumen, tablas editables y revisión de páginas. Ambas salidas comparten un modelo de cifras y textos. PDF utiliza barras vectoriales y ajuste de líneas. Para caracteres de nombres sin representación directa usa la notación [U+XXXX]. Word usa tablas nativas, barras de celdas en 40 pasos, porcentajes numéricos con un decimal, encabezados repetibles y paginación del procesador de textos. Las barras de Word son aproximadas y no se recalculan al editar los números. Los datos de texto se escapan como contenido, sin macros, enlaces ni relaciones externas. La copia con identificadores requiere una ubicación autorizada. No se agregan dependencias, consultas ni permisos. La regla de candidatos conserva su versión 0.2.0.

## ADR-015 · Inventario en redes mixtas y revisión de la cobertura · 20/12/2026

El operador necesita ver los productos y distinguir equipos con ausencia informada, incluso fuera de dominio. [PsExec](https://learn.microsoft.com/en-us/sysinternals/downloads/psexec) ejecuta procesos en otros sistemas y contempla el uso de un servicio remoto. Esa capacidad excede la consulta de inventario de solo lectura y los límites de T27. No se añade consola, credencial reutilizable ni ejecución de órdenes en el segmento. La sesión integrada actual mantiene el límite de una consulta remota explícita con identidad validada de ADR-012. [Kerberos para WinRM](https://learn.microsoft.com/en-us/windows/win32/winrm/authentication-for-remote-connections) requiere pertenencia al dominio y un destino por nombre. Un formulario de usuario y contraseña por sí solo no cubre estaciones sin esa relación de confianza. Queda pendiente evaluar el perfil alternativo de RF05 con permisos delegados y laboratorio autorizado.

El componente Cobertura consume la última lectura de cada fila y usa el discriminador tipado de la fuente de antivirus utilizado por el informe. Para grupos de trabajo y lotes institucionales se admite un [intercambio mínimo de solo lectura](COBERTURA.md). Se conservan los criterios de RF06–RF09. La aplicación nunca infiere ausencia de un silencio, acceso denegado, fallo, fuente vacía o indicio experimental. Se separan los dictámenes explícitos de TI, identificados como declarados, de la observación de Windows. Una verificación declarada completa permite mostrar dictámenes externos, sin convertirlos en veredictos del motor. La comparación por conjunto de direcciones es descriptiva. No modifica la identidad en ningún trabajo.

Se mantiene React + TypeScript, con criterios de AI Dev Workspace y Angular Cybersecurity Frontend Engineer para estados, filtros, trazabilidad, accesibilidad y validación. El navegador lee archivos elegidos por el usuario, sin IPC para abrir rutas arbitrarias. El lote se valida completo antes de reemplazar el anterior. No hay importación en segundo plano, navegación a enlaces ni persistencia. Rust conserva una sola ficha de la revisión local, con IP privada opcional contrastada con las interfaces de la estación. Los datos se escriben únicamente en un archivo nuevo elegido en el diálogo nativo. El comando acepta el instante de la lectura, sin recibir rutas ni contenido del frontend. Se reutiliza serde_json 1.0.154, ya presente en el motor, el lock y THIRD_PARTY.txt con licencia MIT. Ahora también es dependencia directa del paquete de escritorio. Sin paquetes nuevos en la resolución.

Riesgos pendientes de gestión por el operador. Las fichas son archivos de texto sin firma de origen. Deben circular por canales autorizados, con acceso y retención adecuados. Una dirección puede cambiar de propietario. No extrapolar cifras de fichas a dispositivos únicos ni asumir que proceden de TI por su etiqueta.

## ADR-016 · Separación entre confianza TLS y firma del editor · 20/12/2026

Se examinaron en memoria los metadatos de dos certificados públicos aportados por el usuario. Son certificados de CA para autenticación de servidor y cliente y firma OCSP. Carecen de uso de firma de código y de clave privada adjunta. No se instalan, empaquetan ni se cambia el almacén de confianza. El transporte actual y la operación sin Internet no requieren esas CA.

La firma Authenticode del ejecutable y del instalador es una operación de distribución. El [procedimiento de compilación](COBERTURA.md#firma-de-la-aplicación) requiere una identidad de editor elegida por el responsable de distribución, clave protegida disponible en el puesto autorizado y sellado de tiempo. El flujo normal sigue generando únicamente paquetes de prueba sin firma. La firma de una futura compilación no autentica archivos de inventario. No se generan certificados de sustitución, no se exportan claves y no se incluyen datos de los certificados en Git.

## ADR-017 · Firma de desarrollo aislada de la distribución · 20/12/2026

Tras la solicitud de probar la firma de NetInventory, se añade una vía de prueba local independiente del procedimiento institucional de ADR-016. Se utiliza un certificado autofirmado de desarrollo identificado como tal, limitado a firma de código, con clave privada no exportable en el almacén personal del usuario. No se agrega a raíces ni a editores de confianza. No se emplean los certificados TLS adjuntos. El archivo público de prueba y los binarios quedan fuera de Git.

La prueba comprueba la integridad con respecto al certificado local. No autentica una identidad institucional, no otorga reputación y no determina el veredicto de la protección del equipo. No se cambia la configuración de Windows ni de Cortex para conceder confianza. La copia de prueba no tiene sello de tiempo externo. Para distribución sigue vigente el procedimiento con identidad autorizada, sello de tiempo y validación de confianza de [ADR-016](COBERTURA.md#firma-de-la-aplicación).

Referencias de Microsoft sobre [certificados de desarrollo](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options), [SignTool](https://learn.microsoft.com/en-us/windows/win32/seccrypto/signtool) y [resumen Authenticode de imágenes PE](https://learn.microsoft.com/en-us/windows/win32/debug/pe-format#process-for-generating-the-authenticode-pe-image-hash).

## ADR-018 · Un segmento por revisión y fuentes de inventario separadas · 21/12/2026

El operador solicitó escribir un único segmento conocido y distinguir las IP que respondieron de los equipos inventariados. La prueba aportada mostraba un /24 con 254 IP examinadas, 23 respuestas y lecturas de Windows inaccesibles en direcciones que sí respondían. El recuento de respuestas de la herramienta de referencia también era 23 en esa prueba. La presencia de nombres en otra herramienta no garantiza que la caché local contenga los mismos nombres.

La entrada interactiva pasa de una lista de términos a un CIDR, IP o intervalo por operación, con soporte para el último octeto abreviado. Se conserva la selección discontinua de filas ya examinadas. La interfaz se propone únicamente si una sola subred privada local contiene el rango entero. No se cambia de interfaz manual en silencio. La previsualización y la autorización de Rust conservan el control del alcance exacto y de la ruta directa. El modo Rápido muestra una tabla compacta. La pestaña Con respuesta filtra ICMP y el inventario sigue teniendo sus propios estados.

Queda fuera de esta entrega ampliar el descubrimiento activo a segmentos enrutados o consultar protecciones en bloque. En su lugar, el mismo rango se puede usar como filtro local de observaciones autorizadas en Cobertura. Se agrega un lector acotado de CSV y TSV a la entrada JSON existente. La tabla no establece dictámenes negativos ni acredita que un producto esté activo. La coincidencia de direcciones no vincula identidades entre fuentes. Los contenidos importados permanecen separados de los destinos, la evidencia nativa y los informes. No se añaden dependencias, permisos de Tauri, almacenamiento de credenciales ni consultas de red.

## ADR-019 · Separación de la confirmación del segmento y la lectura de Windows · 21/12/2026

En 0.4.0 los modos Seguridad y Completo obligaban a elegir una IP antes de realizar el descubrimiento. Para RF01, RF04 y RF05 se separan dos acciones. La confirmación autoriza el descubrimiento del alcance exacto y, en los modos de inventario, la lectura de la estación si su dirección está incluida. La lectura remota de Windows se solicita desde su fila con identidad y autorización propias. Si se cancela el descubrimiento se omite la lectura local programada.

Se amplía ADR-018 para mostrar las fichas autorizadas en una columna independiente de los modos Seguridad y Completo. Esta referencia por IP cambia con el lote en memoria. Los filtros de lectura directa, informes y datos nativos mantienen sus propias fuentes. Ningún archivo amplía el alcance ni se utiliza para iniciar sesiones. La presencia de varios registros en una misma IP requiere revisión de identidad y fecha. Un nombre de producto declarado por un archivo no acredita protección activa.

La [ayuda de Advanced IP Scanner](https://www.advanced-ip-scanner.com/es/help/) documenta exportación CSV. La documentación consultada no confirma que utilice Nmap. [Microsoft describe PsExec](https://learn.microsoft.com/en-us/sysinternals/downloads/psexec) como una herramienta para iniciar procesos en otros equipos. Su integración excede el alcance de inventario sin ejecución de comandos remotos. No se incorporan dependencias ni cambios en la autenticación o el motor de red.
