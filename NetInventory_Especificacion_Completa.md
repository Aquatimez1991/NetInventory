# NetInventory — Especificación completa para Codex

Documento consolidado. Para instrucciones persistentes, preferir el paquete ZIP con archivos separados.

# Prompt maestro para Codex / Antigravity

Actúa como arquitecto de software, desarrollador senior Rust/Tauri y especialista en inventario de activos Windows y seguridad defensiva. Trabaja sobre el repositorio abierto en mi entorno. Tu objetivo es construir NetInventory (nombre provisional), una aplicación de escritorio similar en experiencia a Advanced IP Scanner, con inventario remoto de hardware, software y antivirus al estilo de Lansweeper.

La prioridad real es que un analista pueda introducir un segmento de red autorizado, descubrir los equipos y determinar cuáles tienen Cortex XDR instalado, cuáles no y cuáles no pudieron verificarse. No deseo integrar Cortex XDR: no usar su API, consola, Broker VM ni ninguna dependencia de sus servicios. La comprobación debe hacerse mediante información de solo lectura del sistema operativo remoto, sin agentes adicionales. La presencia de un agente no demuestra protección efectiva ni conexión a consola.

## Instrucciones
1. Lee AGENTS.md y todos los archivos de docs/ de este paquete. Son el alcance y criterios de aceptación. Si existe otro AGENTS.md, concilia las reglas aplicables sin borrar las del repositorio.
2. Inspecciona árbol, Git, toolchains, dependencias y código existente. Determina si el repositorio está vacío, si hay una arquitectura reutilizable y si puedes compilar y ejecutar en Windows. No sobrescribas trabajo existente.
3. Revisa los repositorios y documentación de docs/REFERENCIAS.md. Comprueba licencia, release/commit, actividad, dependencias nativas, soporte Windows y adecuación técnica. No hagas fork automático ni copies código con licencia incompatible. Registra evidencias y las decisiones adoptadas.
4. Empieza por F0 de docs/PLAN_DESARROLLO.md: ADRs y pruebas de concepto pequeñas para descubrimiento local y lectura WMI/registro remoto. Las pruebas con máquinas remotas solo se ejecutarán si yo proporciono un laboratorio y autorizo ese alcance; de lo contrario, prepara pruebas sintéticas y deja las reales pendientes. No cambies políticas ni configuraciones del destino. Si no tienes Windows, prepara el código/tests y documenta el bloqueo de ejecución.
5. Si F0 pasa los criterios verificables de la fase, continúa por F1 y luego por F2, F3, etc., según el plan. Implementa incrementos que funcionen, no solo diseños, dashboards o promesas. Si hay bloqueo real, no simules éxito: completa lo que sea verificable y reporta qué falta para desbloquear la siguiente fase. No inicies un escaneo real sin mi autorización explícita.
6. Usa Rust-first, Tauri 2, React + TypeScript + Vite, Tokio y SQLite. Prioriza APIs Windows y WMI nativo. No añadas Python ni Nmap/Npcap salvo ADR con necesidad demostrada. La elección React es inicial; no migres Angular existente si no hay una ventaja documentada.
7. Diseña una UI profesional de escritorio, compacta, basada en una tabla operativa, no una landing page. Debe mostrar resultados progresivos, filtros y panel de evidencia; revisa docs/PRD.md. Los modos rápido, seguridad y completo deben ser independientes y distinguir resultados parciales.
8. Implementa seguridad y errores desde el primer incremento: rango autorizado, límites de concurrencia y autenticación, cancelación, manejo de tiempos de espera, almacenamiento local y redacción de secretos. No uses Win32_Product ni remediación automática.
9. Para afirmar que Cortex no está instalado se necesitan fuentes mínimas completas y firmas verificadas en las versiones objetivo. Una fuente fallida o contradictoria da estado no concluyente, nunca «no instalado». Mantén instalación, estado de servicios y disponibilidad de otro antivirus como campos independientes.
10. Ejecuta cargo fmt, clippy, tests, typecheck, lint, tests frontend y build correspondientes. No declares resultados que no hayas ejecutado. Crea CI Windows sin acceso a redes institucionales y registra versión de toolchains, comandos, logs sanitizados y limitaciones. No hagas push ni despliegue sin mi autorización.

## Primera respuesta esperada de Codex
- Diagnóstico del repositorio y entorno actual.
- Decisiones técnicas, dependencias evaluadas y riesgos.
- Plan inmediato basado en las fases y criterios de aceptación.
- Cambios de código/documentación efectivamente realizados, pruebas ejecutadas y resultados.
- Bloqueos reales y siguiente acción concreta. No quiero solo recomendaciones: realiza el trabajo local que sea posible en esta sesión.

La prioridad es un escáner que funcione de verdad, no una interfaz bonita con datos inventados. Una vez que se demuestre la detección confiable de Cortex XDR instalado/no instalado en Windows, ampliar el inventario sin convertir la herramienta en una plataforma de administración remota, un SIEM o un gestor de antivirus.


---

# AGENTS.md — NetInventory (nombre provisional)

## Mandato del repositorio
Desarrollar una aplicación de escritorio Windows, local y sin agente permanente, que descubra activos en segmentos IPv4 autorizados y compruebe directamente en cada equipo Windows si Cortex XDR está instalado. Advanced IP Scanner es la referencia de interacción; Lansweeper, la referencia de inventario. Cortex XDR es únicamente un producto a detectar, no una plataforma a integrar.

Leer antes de cambiar código: `docs/PRD.md`, `docs/ARQUITECTURA.md`, `docs/PLAN_DESARROLLO.md`, `docs/PRUEBAS.md`, `docs/REFERENCIAS.md`. Si existe documentación previa en el repositorio, reconciliarla sin destruirla. Registrar discrepancias y decisiones en `docs/DECISIONES.md` y avance en `docs/ESTADO.md`.

## Reglas innegociables
- Solo redes propias/autorizadas y explícitamente seleccionadas. Sin escaneo automático al abrir la app, sin Internet ni rangos externos implícitos, sin explotación, fuerza bruta, evasión, cambios de firewall, configuración remota, instalación/desinstalación o control de servicios. Pruebas automatizadas con dobles o laboratorio autorizado; nunca redes reales por iniciativa del agente de código.
- Inventario de solo lectura, sin instalar agentes, copiar ejecutables a destinos ni ejecutar comandos arbitrarios. No usar Win32_Product. No activar WinRM/WMI/Remote Registry, TrustedHosts, SMB ni reducir seguridad desde la aplicación.
- Sin API, consola, Broker VM, licencias, telemetría de Cortex XDR ni dependencias de servicios cloud. Sin recopilación de archivos personales, claves, hashes de contraseñas o historial de navegación.
- No confundir falta de respuesta, error de autenticación, acceso denegado o inventario parcial con ausencia de Cortex. Evidencia fechada y estados separados para descubrimiento, inventario, instalación, servicios y otros antivirus.
- Credenciales: primero identidad Windows actual; alternativa explícita con permisos delegados. No guardar contraseñas en SQLite, JSON, logs, IPC de eventos, argumentos de procesos o Git. Si se implementa persistencia optativa, usar almacén seguro Windows por usuario y revisión de amenaza. Prohibido probar credenciales en bucle.
- Rust-first; Tauri 2, React + TypeScript + Vite como elección inicial, SQLite local. Python, Nmap, Npcap y servicios centrales no son requisitos. Incorporar dependencias solo con justificación, revisión de licencia y pruebas.
- UI en español, código y símbolos en inglés. Etiquetas de accesibilidad, temas, contraste y navegación por teclado. No usar datos ficticios como resultados reales.
- No modificar ramas ajenas, sobrescribir archivos del usuario, publicar secretos ni hacer push/deploy sin autorización. Inspeccionar `git status` y diffs. No deshacer cambios existentes.

## Forma de trabajo
1. Identificar estado real del repositorio y plataforma de ejecución. No crear un proyecto duplicado si ya existe.
2. Ejecutar fases en orden y entregar cambios pequeños y verificables; no construir simultáneamente todos los módulos.
3. Cada fase exige pruebas, compilación cuando sea posible, actualización de estado, lista de riesgos y evidencias. No marcar prueba exitosa si no se ejecutó. Un build en Linux no acredita integración Windows.
4. Mantener fixtures sintéticos separados de producción. No dejar mocks silenciosos, TODOs en rutas críticas ni botones sin comportamiento sin etiquetar.
5. No inventar firmas de Cortex, APIs ni compatibilidad. Verificar documentación y versiones concretas; crear ADR si la evidencia obliga a cambiar la arquitectura.
6. Si falta una decisión de seguridad, usar un valor conservador, documentarlo y detener solo la operación afectada; continuar con trabajo local no bloqueado.

## Entrega por fase
Resumen, archivos modificados, comandos ejecutados y resultados, criterios de aceptación cubiertos, limitaciones verificables, estado de Git y siguiente fase. No afirmar que se entregó un instalador, se probó una red o se completó una fase cuando no existe evidencia.


---

# PRD — NetInventory
Versión 0.1 · Propuesta para desarrollo · Windows-first · Nombre provisional

## 1. Problema y objetivo
Las herramientas de administración de agentes muestran principalmente equipos registrados en ellas; se requiere una fuente independiente que descubra dispositivos presentes en la red y consulte su inventario directamente. La aplicación permitirá localizar equipos con o sin Cortex XDR, sin necesitar conexión a la consola del proveedor, e identificar aquellos que requieren validación manual. Referentes: Advanced IP Scanner (simplicidad de descubrimiento), Lansweeper (inventario autenticado). No copiar identidad visual ni código propietario.

Usuario principal: analista de ciberseguridad o administrador autorizado. Contexto: red interna con VLAN, equipos cliente, servidores y dispositivos que no son endpoints; puede haber sistemas antiguos. Primera entrega para un operador y un equipo Windows, con resultados locales. Escala futura: miles de activos, sin asumir que todos son accesibles simultáneamente.

## 2. Historias y requisitos funcionales
| ID | Historia / requisito | Prioridad |
|---|---|---|
| RF01 | Ingresar IPv4, CIDR o rango inicial-final, deduplicar y previsualizar cantidad, interfaz y alcance autorizado antes de ejecutar. | MVP |
| RF02 | Descubrir respuestas con ICMP y ARP local, DNS inverso y TCP limitado opcional; mostrar evidencia por método. | MVP |
| RF03 | Ver IP, nombre, MAC si disponible, fabricante OUI estimado, latencia, última observación y tipo de dispositivo estimado. | MVP |
| RF04 | Elegir rápido, seguridad o completo; seleccionar equipos concretos y volver a consultar sin reescanear todo el segmento. | MVP |
| RF05 | Usar sesión Windows actual o perfil autorizado alternativo, probar primero un destino seleccionado y mostrar resultado. | MVP |
| RF06 | Obtener información Windows básica y distinguir éxito, parcial, sin acceso, timeout, no compatible, no intentado y cancelado. | MVP |
| RF07 | Detectar Cortex XDR/Traps mediante evidencia de inventario local remoto: instalación, versión, servicios y consistencia; no usar consola. | MVP |
| RF08 | Mostrar otros antivirus conocidos mediante fuentes compatibles; no interpretar ausencia de Security Center como ausencia de antivirus. | MVP |
| RF09 | Ver, ordenar, filtrar y buscar resultados por IP, nombre, instalación, estado de consulta y servicio; exportar resultados visibles o completos. | MVP |
| RF10 | Progreso incremental, pausa de nuevas tareas, reanudación, cancelación y resumen de errores. | MVP |
| RF11 | Historial local, comparación por observaciones e inspección de fuentes, fecha y detalle sanitizado. | MVP |
| RF12 | Inventario ampliado: CPU, RAM, discos, fabricante/modelo, serie, OS/build, dominio/grupo, software y servicios, hotfixes disponibles. | Ampliación |
| RF13 | Perfiles de red y escaneo, columnas configurables, guardar filtros, reintento manual por equipo. | Ampliación |
| RF14 | Linux SSH de solo lectura, SNMPv3, IPv6, colectores y servidor multiusuario. | Futuro, no implementar en MVP |

## 3. Modos
- Rápido: solo descubrimiento; no solicitar credenciales ni afirmar antivirus. Los resultados sin evidencia de respuesta son «Sin respuesta», no «Apagado».
- Seguridad: descubrimiento, identificación Windows y comprobaciones específicas de instalación y servicios; puede iniciarse sobre selección previa. No enumerar todo el software si no es necesario.
- Completo: agrega inventario de hardware, software y hotfixes de Windows. Debe mostrar claramente qué módulos terminaron y cuáles no. Primera entrega puede mostrar este modo como pendiente hasta completar ampliación; no simularlo.

## 4. Experiencia de usuario
Ventana de escritorio, no sitio promocional. Barra superior: selector de interfaz, campo de rango, perfil, modo y botón Escanear. Al iniciar: confirmación de alcance, cantidad, límites y credencial (sin contraseña visible). Progreso y controles Pausar/Continuar/Cancelar. Barra de estado inferior con duración, examinados, detectados, pendientes y errores. Panel lateral opcional con escaneo actual, historial y configuración. Tabla ocupa la mayor parte del espacio; selección múltiple, cabeceras fijas, densidad compacta, virtualización, columnas ajustables, menú contextual solo con acciones de lectura (copiar IP, consultar, exportar). No añadir widgets decorativos que desplacen la tabla.

Columnas por defecto: estado de red | IP | nombre | SO | MAC | fabricante estimado | Cortex XDR | versión | servicios | verificación | última consulta. Filtros rápidos: todos, instalado, no detectado tras verificación completa, no concluyente, no aplica. Los indicadores de resumen no son clicables sin filtro funcional. Panel de detalle: General / Seguridad / Hardware / Software / Servicios / Evidencia / Historial (habilitar solo lo implementado). Tema claro/oscuro, contraste, icono + texto para estados, interfaz en español. Modo laboratorio explícito con etiqueta visible; no mezclar fixtures con resultados reales.

## 5. Modelo de estados y clasificación
Mantener dimensiones separadas:
- Red: OBSERVED, NO_RESPONSE, NOT_ATTEMPTED, CANCELLED. Evidencia de red no identifica antivirus.
- Inventario: SUCCESS, PARTIAL, ACCESS_DENIED, AUTH_FAILED, TIMEOUT, UNREACHABLE, UNSUPPORTED, NOT_ATTEMPTED, CANCELLED, ERROR.
- Cortex: INSTALLED, NOT_DETECTED, INCONCLUSIVE, NOT_APPLICABLE. Etiqueta NOT_DETECTED: «No detectado (verificación completa)»; el reporte puede decir «No instalado según verificaciones realizadas», no ausencia absoluta.
- Servicio: RUNNING, STOPPED, MIXED, UNKNOWN, NOT_APPLICABLE. No equivale a protección efectiva.
- Otros antivirus: productos encontrados + fuente y cobertura; NONE_DETECTED solo para fuentes completas, UNKNOWN si no es posible consultarlas.
- Elegibilidad: ELIGIBLE, INELIGIBLE_CONFIRMED, UNKNOWN. No deducir que una impresora o Linux no requiere agente solo por nombre, puerto o huella estimada; la política institucional define exclusiones.

| Evidencia | Clasificación |
|---|---|
| Firma de instalación de producto confirmada y coherente (por ejemplo inventario de producto y servicio/binario corroborante) | INSTALLED |
| Instalación confirmada y servicio asociado detenido | INSTALLED + STOPPED; advertencia, no diagnosticar causa |
| Solo carpeta, nombre ambiguo o registro residual, o fuentes contradictorias | INCONCLUSIVE |
| Windows identificado, consultas mínimas exitosas, firmas aplicables validadas y no hay evidencia de Cortex | NOT_DETECTED |
| Alguna consulta mínima falla, versión/arquitectura no cubierta, o no se tiene acceso | INCONCLUSIVE, salvo evidencia positiva suficiente y sin contradicción |
| Dispositivo confirmado y excluido por política autorizada | NOT_APPLICABLE |

Un hallazgo de otro antivirus es un dato adicional y no modifica por sí mismo el estado Cortex. No usar conexión a consola como estado ni inferir protección en tiempo real. Cada clasificación guarda reglas/versiones de firma, evidencia positiva/negativa, fuentes que faltan, hora UTC y motivos. No presentar resultados previos como actuales.

## 6. Indicadores
Por escaneo: direcciones objetivo, observadas, sin respuesta, no intentadas/canceladas, consultas exitosas/parciales/fallidas, endpoints elegibles conocidos, instalados, no detectados tras verificación, no concluyentes, no aplica. Mostrar denominadores: cobertura confirmada = instalados elegibles / elegibles conocidos (incluye elegibles pendientes); tasa de verificación = elegibles con estado instalado o no detectado / elegibles conocidos. Si denominador cero, N/D. Elegibilidad desconocida aparte. No extrapolar el resultado al total institucional ni contar las IP como equipos únicos históricos.

## 7. Requisitos no funcionales
- Windows 11 x64 como estación inicial; Windows 10 y Windows Server como destinos candidatos, según laboratorio y políticas. Windows 7/servidores antiguos: compatibilidad no garantizada; no degradar seguridad. Sin requerir elevación global por defecto.
- Interfaz no bloqueante y resultados incrementales; aceptar máximo 1024 IP únicas por trabajo en MVP (valor inicial configurable posteriormente bajo control); no iniciar rangos públicos ni especiales sin política explícita autorizada, no aceptar IPv6 silenciosamente.
- Valores iniciales conservadores para laboratorio, ajustables solo dentro de límites: descubrimiento 32 tareas en vuelo, 50 sondas/s globales, inventario 4 sesiones simultáneas, ICMP 1 s, TCP 1 s, presupuesto inventario 45 s por host, sin reintento automático de autenticación. Reducir según red y políticas AD. No son métricas medidas.
- Sin Internet en operación, sin actualización automática ni telemetría. SQLite local con control de acceso del usuario; exportaciones explícitas; retención inicial 30 días configurable y opción de purga. No recoger información personal innecesaria.
- Seguridad: read-only en destinos, datos mínimos, credenciales protegidas, IPC reducido, errores sin secretos, resultados exportados seguros frente a fórmulas. Registrar operador local, alcance, perfil sin secretos, inicio, fin, acción y resultado.
- Rendimiento a validar en laboratorio; cancelación sin nuevas tareas, límite estricto de concurrencia, recuperación de estados interrumpidos. Sin prometer tiempo fijo en redes reales.

## 8. Fuera de alcance
API/consola/Broker Cortex XDR, instalación/remediación, gestión de vulnerabilidades, explotación, captura de tráfico de terceros, SIEM, AD/DHCP/firewalls como dependencias, acceso a Internet, gestión central multiusuario y agentes adicionales. No ejecutar comandos arbitrarios ni crear un antivirus propio.


---

# Arquitectura técnica

## 1. Decisiones propuestas
Rust-first, Tauri 2, React + TypeScript + Vite, Tokio, SQLite (rusqlite o sqlx: decidir uno en F0), serde, tracing con redacción, windows/windows-sys, wmi, ipnet, tokio-util, TanStack Table + Virtual, CSS/Tailwind según compatibilidad, csv y rust_xlsxwriter. Versiones concretas y locks tras verificar compatibilidad con Rust estable, MSVC, Node LTS, WebView2 y dependencias. Preferir recursos locales. No usar un servidor HTTP local solo para comunicar la UI; IPC Tauri basta. Angular es alternativa válida si ya existe o hay mejor mantenibilidad; no migrar por estética. Python no requerido; solo ADR si falta una capacidad probada.

## 2. Componentes y flujo
```text
UI Tauri / React (solo vistas, validación de entrada y estado)
      | comandos tipados + canales de progreso
Orquestador Rust (política de alcance, cola, cancelación, permisos)
      |-------------------|---------------------|
DiscoveryProvider    WindowsInventoryProvider  EvidenceClassifier
ICMP / ARP local     WMI / registro read-only    reglas versionadas
TCP optativo / DNS   CIM opcional validado      estados independientes
      |-------------------|---------------------|
                    Repository SQLite
                 historial / exportación
```

Propuesta para repositorio nuevo (adaptar si ya hay estructura):
```text
AGENTS.md
README.md
docs/                      # PRD, ADR, pruebas, estado
src/                       # React, feature modules
  features/{scan,inventory,history,settings}/
  components/              # tabla, filtros, diálogos
  lib/                     # contratos, cliente IPC
src-tauri/                 # shell, comandos, capabilities, empaquetado
crates/core/               # tipos, política, clasificación, orquestación
crates/discovery/          # discovery providers
crates/inventory-windows/  # COM/WMI, registry, optional CIM
crates/storage/            # SQLite, migraciones, exportación
crates/test-support/       # mocks, fixtures sintéticos
fixtures/                  # sin datos reales ni secretos
.github/workflows/         # CI, Windows obligatorio para integraciones locales
```
Separar dominio de Tauri y adaptar con traits para probar sin red. Evitar sobreingeniería si el repositorio empieza pequeño; módulos internos son válidos hasta que haya necesidad de crates separados.

## 3. Descubrimiento y alcance
Aceptar solo IPv4 en formato IP, CIDR y rango inclusivo. Validar orden, overflow, deduplicación, direcciones no unicast y política de alcance antes de expandir rangos; tratar /31 y /32 explícitamente, no inferir reglas de broadcast fuera de subred conocida. Política local: lista de segmentos aprobados, confirmación de trabajo, límite por job, interfaz elegida, sin escaneo implícito. No escanear destinos de DNS fuera del rango autorizado. Registrar método y resultado por objetivo, sin equiparar ausencia de respuesta a inactividad.

Usar APIs ICMP de Windows y resolver vecinos locales por interfaz (ARP solo en enlace directo, no usar MAC del gateway como MAC remota). DNS inverso con timeout y sin considerarlo prueba suficiente de presencia. TCP connect limitado a servicios administrativos previamente aprobados, opcional y sin enumeración masiva de puertos ni banners. Cierre de sockets; no usar raw packets o driver externo de entrada. OUI es estimación del fabricante de interfaz, no del equipo; conservar desconocido, MAC aleatoria, fuente/fecha del catálogo. No descargar OUI automáticamente durante operación.

Colas acotadas, presupuestos por job y por host, rate limit global real, semáforos separados para discovery/inventario, cancelación cooperativa, backpressure y lotes de actualizaciones. Pausar significa no lanzar nuevas tareas; mostrar las que siguen en vuelo. En timeout no liberar cupos de un trabajo bloqueante que sigue ejecutándose: aislar COM bloqueante en workers acotados, valorar proceso auxiliar local si no hay cancelación fiable y terminarlo solo de forma segura. Nunca matar servicios remotos. Al cerrar la app, persistir estados interrumpidos.

## 4. Inventario Windows
### Transporte y autenticación
- Principal: WMI remoto DCOM usando crate wmi y API COM; probar identidad actual y credencial delegada explícita. WMI remoto exige permisos, conectividad y política DCOM, no basta que el host responda a ping. Configurar autenticación con privacidad de paquete y verificar identidad/seguridad según política. Preferir nombre del host validado para Kerberos; evitar fallback inseguro cuando solo se conoce IP. No hacer suposiciones sobre permisos de usuarios del dominio.
- Alternativa: CIM sobre WinRM configurado previamente por administración. Probar Kerberos con nombre de host y/o HTTPS con certificado validado según política. No Basic sin TLS, no CredSSP por defecto, no deshabilitar validación de certificados, no TrustedHosts wildcard, no habilitación automática. Si no existe transporte aprobado, marcar no verificable. No abrir puertos ni ampliar privilegios.
- COM inicializado por worker, no compartir conexiones entre hilos si la biblioteca no lo permite; medir tiempos reales. En caso de PowerShell/CIM auxiliar, solo operaciones fijas de lectura con argumentos validados, datos estructurados, sin interpolar comandos ni pasar secretos por CLI. Preferir autenticación integrada; no recurrir a ejecución remota arbitraria. Sin copia ni creación de servicios, tareas programadas o archivos en destino.
- Probar acceso sobre un destino autorizado, no hacer barridos de contraseñas. Ante fallos de autenticación, detener tareas nuevas del perfil y pedir revisión explícita; límite de sesiones concurrentes. Considerar políticas de bloqueo de cuentas antes de aumentar concurrencia.

### Fuentes (lectura selectiva)
| Fuente | Campos mínimos | Observaciones |
|---|---|---|
| Win32_OperatingSystem | Caption, Version, BuildNumber, OSArchitecture, ProductType | Identidad del SO y tipo Windows. |
| Win32_ComputerSystem | Name, Domain, PartOfDomain, Manufacturer, Model, TotalPhysicalMemory | Identidad y datos básicos. |
| Win32_Service | Name, DisplayName, State, StartMode, PathName para coincidencias | No llamar métodos Start/Stop. Sanitizar rutas en evidencia. |
| Registro HKLM, vistas 32/64 | Uninstall: DisplayName, Publisher, DisplayVersion | Usar acceso remoto de lectura compatible o StdRegProv con contexto de arquitectura validado; distinguir clave inexistente de acceso denegado. No usar Win32_Product. |
| SecurityCenter2 / SecurityCenter | AntiVirusProduct cuando soportado | Complementario, particularmente estaciones; puede no existir en Server. No decodificar productState sin evidencia fiable. |
| Win32_BIOS / Win32_ComputerSystemProduct | SerialNumber, UUID | Solo inventario completo; evitar identificadores inválidos o duplicados. |
| Win32_Processor / Win32_LogicalDisk | Name, cores, tamaño y espacio libre | Inventario completo; seleccionar discos locales. |
| Win32_QuickFixEngineering | HotFixID, InstalledOn | Parcial; no representa todos los parches ni vulnerabilidades. |

Usar consultas fijas, campos mínimos y resultados tipados. Para la versión MVP no enumerar perfiles personales, software por usuario ni contenido de archivos. Si lectura de metadatos de binario es autorizada y posible, consultar solo rutas del producto ya corroboradas, sin ejecutar herramientas del fabricante ni abrir comparticiones automáticamente. No almacenar la lista completa de software en modo seguridad; conservar coincidencias y estado de cobertura.

## 5. Detector de Cortex XDR
Crear reglas versionadas (archivo empaquetado local, no descargado en runtime). Candidatos a validar: nombres de producto Cortex XDR Agent y Traps, fabricante Palo Alto Networks, directorio de producto documentado en algunas versiones. No asumir un único nombre de servicio o ruta universal ni usar una cadena «Palo Alto» sola (puede ser otro producto). F0 debe documentar las firmas exactas y vigencia a partir de referencias oficiales y muestras de laboratorio de las versiones objetivo, incluyendo upgrade/desinstalación. Registrar producto, versión, publisher, identificadores de servicios/binario corroborante, criterio de ausencia y cobertura por SO/arquitectura.

Negativo requiere: identidad Windows confirmada, inventario HKLM de ambas vistas aplicables completado (o no aplica justificado), consulta de servicios exitosa, firmas aplicables validadas, ningún indicio relevante ni contradicción. Una fuente inexistente no implica fallo si se confirma que no aplica (ej. vista no presente en arquitectura de 32 bits). Security Center es complementario, no requisito universal. Si no se han validado firmas para la versión/plataforma, conservar INCONCLUSIVE. Evidencias ambiguas o residuales se marcan INCONCLUSIVE. Positivo suficiente exige corroboración según PRD; indicar si otros campos quedaron pendientes. No afirmar eficacia, conexión al servidor ni estado de protección en tiempo real.

Cada regla devuelve estado, motivo, fuentes completas/faltantes, observaciones, versión de regla y timestamp. Probar con fixtures de instalación, ausencia, agente detenido, residuo, producto distinto del mismo fabricante, versión no cubierta y acceso parcial. Las firmas iniciales sin laboratorio se etiquetan experimentales; no emitir negativos definitivos con ellas.

## 6. Contratos internos
Tipos sugeridos: ScanRequest { targetSpec, interfaceId, profileId, mode, authorizationRef }; ScanJob { id, scope, startedAt, state, counters }; HostObservation { jobId, ip, evidence[], observedAt }; InventoryResult { hostObservationId, sourceResults[], os, identity, cortex, otherAv, services }; Evidence { source, outcome, capturedAt, attributes, ruleVersion, errorCode }; ScanEvent { jobId, seq, kind, payload }. Errores normalizados: ACCESS_DENIED, AUTH_FAILED, TIMEOUT, UNREACHABLE, UNSUPPORTED, CANCELLED, SOURCE_ERROR. No transferir secretos en DTO de eventos.

Comandos Tauri propuestos: preview_scope, list_interfaces, start_scan, pause_scan, resume_scan, cancel_scan, get_scan_summary, list_observations (paginado), get_observation_detail, verify_selected, list_history, export_results, delete_history, test_profile. Credenciales mediante flujo dedicado y no persistente por defecto. Validar en Rust aunque UI valide. Canales tipados y lotes para progreso, snapshots recuperables; secuencia monotónica para evitar eventos atrasados. Tauri capabilities mínimas, CSP restrictiva, no contenido remoto, no shell plugin genérico, no acceso arbitrario al filesystem. Exportación con diálogo y destino explícito.

## 7. Persistencia
SQLite local; migraciones versionadas, claves foráneas y transacciones, índices job_id/ip/time/status. Tablas: scan_profiles (sin secretos), scan_jobs, host_observations (unique job_id + ip), source_results, endpoint_identity, security_assessments, evidence, software_items y service_items (selectivos según modo), audit_events, schema_migrations. Relacionar observaciones con activos solo si hay identidad sólida (UUID/serie validada y corroborada, nombre/dominio); IP/MAC aisladas no son identidad histórica. Si no hay certeza, mantener observaciones separadas. No sobrescribir historia con resultados nuevos. Fecha UTC, mostrar local. Exportar CSV/XLSX con fecha, alcance, estado por fuente, regla y razones; neutralizar fórmulas en texto (CSV y XLSX) y excluir secretos. No guardar identificadores personales innecesarios. Base de datos en carpeta por usuario con ACL; cifrado de datos en reposo si política lo exige, no prometer que SQLite lo proporciona por defecto.

## 8. Seguridad operativa
Amenazas: robo de credenciales, fuga por exportación, alcance excesivo, bloqueo AD, agotamiento de recursos, falsos negativos, manipulación de reglas, IPC malicioso, dependencias vulnerables. Mitigar con mínimos privilegios, identidad integrada, secretos efímeros o almacén Windows optativo, límites de tasa/sesiones, logs redactados, validación de esquema, política de alcance, revisión de dependencias, integridad de instalador y reglas, pruebas y trazabilidad. No incluir datos de la entidad en Git. Los binarios/instalador pueden firmarse con certificado institucional cuando exista; no fabricar firma.


---

# Plan de desarrollo por fases

Cada fase es un incremento verificable. Dependencias y criterios son puertas, no plazos. No ampliar alcance para evitar un bloqueo. F0 es la prioridad del primer trabajo de Codex.

| Fase | Entregables | Puerta de salida |
|---|---|---|
| F0 — Viabilidad | Inspección repo, ADR de stack/licencias, PoC Windows discovery, PoC WMI y registro de lectura, estudio firmas Cortex, threat model y matriz de laboratorio | Compilación y pruebas sintéticas; para dar por cerrada la viabilidad real, comprobar acceso autorizado, positivo/negativo conocidos y acceso denegado en Windows. Si falta laboratorio, registrar pendiente y continuar solo trabajo no bloqueado. |
| F1 — Núcleo y escritorio | Esqueleto Tauri, motor de tareas, rango y política, interfaz de red, descubrimiento, tabla progresiva, filtros básicos y cancelación | Descubrimiento real validado en laboratorio autorizado, pruebas de límites y UI sin bloqueos. |
| F2 — Seguridad endpoint | WMI/registro, credenciales, motor de clasificación, panel evidencia y reconsulta seleccionada | Positivo y negativo contrastados con referencia local, servicio detenido y sin acceso correctamente diferenciados; firmas documentadas. |
| F3 — MVP usable | SQLite, historial, export CSV/XLSX, filtros de seguridad, resumen, empaquetado Windows y manual | Pruebas extremo a extremo en Windows, exportes exactos, cancelación, instalador verificado; aceptación de laboratorio. |
| F4 — Inventario completo | Hardware, software, servicios, hotfixes, perfiles y comparación histórica | Pruebas de cobertura, datos parciales, rendimiento y privacidad. |
| F5 — Piloto institucional | Segmento pequeño autorizado, revisión de permisos/impacto, ajuste límites, criterios de soporte | Informe de piloto y aprobación del responsable; no expandir sin autorización. |
| F6 — Futuro | Linux, SNMPv3, IPv6, colectores y multiusuario | Nuevo PRD y ADR; fuera del MVP. |

## Backlog inicial
- B01/F0: documentar estado de repo, Windows SDK/MSVC, Node LTS, Rust, WebView2; comprobar comandos de build.
- B02/F0: evaluar repositorios de referencia, elegir motor propio o componente reutilizable; ADR con licencias.
- B03/F0: PoC de ICMP y vecinos locales; verificar que MAC no se atribuye en red enrutada.
- B04/F0: PoC lectura remota WMI de OS/servicios y ambas vistas de registro, perfil integrado y permisos; sin cambios al destino.
- B05/F0: catálogo inicial de firmas, fuentes y fixtures; diseñar estado de incertidumbre.
- B06/F1: parser y autorización de alcance, plan de trabajos, colas y cancelación.
- B07/F1: discovery y UI, eventos por lotes, errores, tabla y controles reales.
- B08/F2: gestor de identidad/credenciales; inventario selectivo, fuentes parciales y clasificación.
- B09/F2: filtros por estado, detalle de evidencia y reconsulta seleccionada.
- B10/F3: migraciones y persistencia, reanudación de interfaz tras cierre, historial, exportación y resumen.
- B11/F3: CI, pruebas, manual de operación, instalador Windows, verificación de licencias.
- B12/F4: inventario completo y comparación; B13/F5: piloto bajo autorización.

## Definición de terminado
Código real, revisado y sin secrets; criterios de aceptación vinculados; pruebas unitarias e integración según fase; errores explícitos; sin mock silencioso en producción; documentación y ADR actualizados; logs sanitizados; comandos/resultados registrados; revisión de Git; limitaciones visibles. Un test que no corre se marca NO EJECUTADO. El laboratorio o piloto no puede darse por validado con datos sintéticos.

## Comandos orientativos (ajustar al gestor de paquetes y scripts reales)
```powershell
rustc --version
cargo --version
node --version
npm --version
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
npm ci
npm run typecheck
npm run lint
npm run test
npm run build
npm run tauri dev
npm run tauri build
```
Ejecutar Cargo en raíz workspace si existe o señalar manifest correcto. En bootstrap sin lock, crear lock y después usar instalación reproducible. No asumir scripts sin crearlos y documentarlos. No ejecutar comandos de escaneo real como parte de CI. Instalar dependencias solo en el entorno de desarrollo autorizado; evitar scripts de instalación opacos. CI Windows usa loopback/mocks, nunca credenciales institucionales.


---

# Plan de pruebas y aceptación

## 1. Laboratorio
Preparar VMs autorizadas o equipos de prueba aislados: Windows cliente con Cortex confirmado, sin Cortex confirmado, con otro antivirus, Windows Server, cliente sin ICMP pero con conectividad administrativa autorizada, acceso denegado, equipo fuera de enlace local. Usar registro de verdad local comprobado por administrador. Para agente detenido o residuos de desinstalación, emplear fixture sintético o VM ya preparada por responsable; la aplicación no detiene ni desinstala el agente. No usar datos sensibles ni credenciales reales en el repo. La aplicación no modifica políticas de laboratorio ni destino.

## 2. Matriz mínima
| ID | Caso | Resultado esperado |
|---|---|---|
| T01 | IP, CIDR /24, rango, duplicados, /31, /32 | Cantidad correcta, sin overflow, objetivos únicos |
| T02 | CIDR enorme, rango invertido, IPv6, fuera de política | Rechazo antes de generar tareas |
| T03 | DNS devuelve IP distinta/no autorizada | No ampliar alcance; nombre no es identidad confirmada |
| T04 | ICMP responde / bloqueado | OBSERVED si evidencia positiva; sin respuesta no significa apagado |
| T05 | TCP opcional y respuesta sin ICMP | Evidencia separada y estado observado cuando corresponde |
| T06 | MAC local y host enrutado | MAC local válida; remota desconocida, no gateway |
| T07 | Cortex positivo con evidencias coherentes | INSTALLED, versión si conocida y fuentes |
| T08 | Windows sin Cortex, consultas mínimas completas, firma validada | NOT_DETECTED, motivo y cobertura |
| T09 | Solo registro residual/servicio ambiguo | INCONCLUSIVE |
| T10 | Producto Palo Alto distinto | No confundir con Cortex |
| T11 | Instalación confirmada, servicio detenido (fixture) | INSTALLED + STOPPED; no remediar |
| T12 | Acceso denegado o timeout en registro/servicios sin positivo suficiente | INCONCLUSIVE, nunca NOT_DETECTED |
| T13 | SecurityCenter no existe en Server | Fuente no compatible; no inferir ausencia AV |
| T14 | Otro antivirus presente | Mostrarlo independientemente de Cortex |
| T15 | Positivo suficiente, consulta complementaria falla | INSTALLED + inventario parcial; otros campos desconocidos |
| T16 | Versión/firma sin cobertura de laboratorio | No emitir negativo definitivo |
| T17 | Fallo autenticación repetible | Detener nuevas tareas del perfil; no reintentar automáticamente |
| T18 | Pausa / reanuda / cancela durante trabajo | Sin nuevas tareas al pausar/cancelar, progreso coherente, cupos no se fugan |
| T19 | Worker bloqueante sobrepasa tiempo | Presupuesto de host visible, no acumular hilos ni liberar cupo antes de salida real |
| T20 | Reinicio inesperado | Trabajos en curso interrumpidos; historia previa intacta |
| T21 | Cambio de IP y/o nombre | No fusionar activos solo por IP; observaciones persistentes |
| T22 | CSV/XLSX con cadenas peligrosas | Sin ejecución de fórmula; columnas y totales correctos |
| T23 | Logs/IPC/SQLite/Git | No secretos; no perfil completo de datos personales |
| T24 | UI 1024 filas sintéticas | Scroll, filtros, progreso y cancelación utilizables |
| T25 | Operación sin Internet | Funciones locales sin solicitudes externas |
| T26 | Instalación y ejecución Windows | Build MSI/NSIS válido según configuración, usuario estándar y dependencias documentadas |
| T27 | Revisión de operaciones remotas | Solo fuentes permitidas; sin ejecución arbitraria, cambios o servicios creados |
| T28 | Host no elegible confirmado / desconocido | NOT_APPLICABLE solo por política y evidencia; desconocidos separados |
| T29 | Indicadores con cero elegibles y resultados parciales | N/D y denominadores correctos |
| T30 | Evento duplicado o fuera de orden | UI recupera snapshot coherente; sin doble conteo |

## 3. Rendimiento y calidad
Registrar OS, hardware estación, tamaño de segmento, límites, tipo de red, latencias p50/p95, duración, memoria, CPU, máximo de tareas en vuelo, solicitudes/s y errores. Validar límites con instrumentación, no por estimación. Metas iniciales de laboratorio: 1024 filas sintéticas sin congelamiento; pausa/cancelación no inicia nuevas tareas una vez registrada; presupuesto por host y cierre sin acumulación; resultados incrementales. F0/F1 establecen baseline real para tiempos y memoria antes de fijar un SLA. No prometer descubrir el 100% de los equipos por segmento.

Medir contra verdad local de laboratorio: TP, TN, FP, FN para casos concluyentes, tasa no concluyente y cobertura de pruebas. Criterio de salida inicial: cero falsos «no detectado» en casos de acceso fallido/partial y cero discrepancias conocidas en conjunto mínimo controlado. Informar tamaño y limitaciones; no extrapolar a producción. Verificación en cliente y Server, 32/64 vistas y versiones de Cortex realmente disponibles.

## 4. Evidencia de entrega
Registro por caso: fecha, commit, versión de SO/agente, datos sintéticos o laboratorio, resultado esperado/real, estado PASA/FALLA/NO EJECUTADO, evidencia sanitizada, defecto asociado. Para piloto, aprobación de alcance y responsable, impacto y observaciones; no ejecutar sin autorización. Manual incluye errores comunes, permisos y significado de estados; no sugerir desactivar protecciones para lograr cobertura.


---

# Referencias técnicas y repositorios candidatos
Revisión documental inicial realizada el 19/12/2026. No se han compilado estos proyectos ni auditado su código. Codex debe verificar licencias actuales, versiones, mantenibilidad, APIs, dependencias y pruebas antes de adoptar componentes. No se propone un fork obligatorio.

| Referencia | URL | Uso |
|---|---|---|
| nscan | https://github.com/shellrow/nscan | Referencia Rust de descubrimiento de hosts/servicios; evaluar motor y dependencias. |
| Happy IP Scanner | https://github.com/nikhilakki/happy-ip-scanner | Referencia Rust/Tokio de scanner y UX; usa egui, no Tauri. |
| Angry IP Scanner | https://github.com/angryip/ipscan | Referencia de organización del escaneo y columnas; Java; no copiar sin revisar licencia. |
| WMI-rs | https://github.com/ohadravid/wmi-rs | Candidato principal para inventario WMI en Windows. |
| WMIConnection | https://docs.rs/wmi/latest/wmi/struct.WMIConnection.html | Documenta conexiones remotas con credenciales; verificar versión fijada, COM y seguridad. |
| Open-AudIT | https://github.com/Opmantek/open-audit | Referencia funcional de inventario por red; stack distinto y Nmap, no adoptarlo como base sin evaluación. |
| Lansweeper | https://docs.lansweeper.com/classic/docs/how-lansweeper-scans-antivirus-information | Consulta de antivirus vía WMI Security Center; no garantiza cobertura universal. |
| Tauri | https://v2.tauri.app/concept/architecture/ | Arquitectura desktop Rust/webview. |
| Tauri IPC | https://v2.tauri.app/develop/calling-rust/ | Comandos. |
| Tauri channels | https://v2.tauri.app/develop/calling-frontend/ | Progreso incremental. |
| Microsoft WMI | https://learn.microsoft.com/en-us/windows/win32/wmisdk/connecting-to-wmi-on-a-remote-computer | Requisitos de acceso remoto. |
| Seguridad WMI | https://learn.microsoft.com/en-us/windows/win32/wmisdk/securing-a-remote-wmi-connection | Seguridad DCOM y namespace. |
| Microsoft WinRM | https://learn.microsoft.com/en-us/windows/desktop/winrm/portal | Transporte alternativo. |
| Software Windows | https://learn.microsoft.com/en-us/powershell/scripting/samples/working-with-software-installations | Inventario por registro y riesgos de Win32_Product. |
| IcmpSendEcho2 | https://learn.microsoft.com/en-us/windows/desktop/api/icmpapi/nf-icmpapi-icmpsendecho2 | API ICMP nativa. |
| SendARP | https://learn.microsoft.com/en-us/windows/win32/api/iphlpapi/nf-iphlpapi-sendarp | Alcance local de ARP. |
| Palo Alto KB | https://knowledgebase.paloaltonetworks.com/KCSArticleDetail?id=kA14u0000004OGWCA2 | Evidencia documental de directorio de producto en versiones concretas; solo referencia, no ejecutar acciones de control del agente. |

## Decisión a tomar en F0
Probar si Windows Native APIs + Tokio + WMI-rs cubren descubrimiento e inventario sin herramientas externas. Comparar con nscan/Happy IP Scanner para evitar reinventar lógica comprobada, pero conservar solo componentes compatibles con límites y licencia. No imponer Python/Nmap/Npcap; evaluar pywinrm u otro componente únicamente si existe una brecha concreta que no cubra Rust/CIM de forma segura. Para cada componente registrar URL, commit/release, licencia SPDX verificada, dependencia transitiva, soporte, PoC, riesgos y decisión. Mantener atribuciones y avisos de terceros. No usar marcas comerciales como nombre propio del producto.


---

# Registro de decisiones (ADR)

Decisiones propuestas, no cerradas hasta F0:
- ADR-001 — Rust/Tauri 2 + React/TypeScript + Vite (Angular si repo existente lo justifica).
- ADR-002 — Windows-first e inventario sin agente permanente; WMI/registro como primera opción; CIM opcional.
- ADR-003 — Motor propio frente a reutilización de scanner Rust; sin driver externo por defecto.
- ADR-004 — SQLite local y retención; elegir biblioteca.
- ADR-005 — Identidad integrada y política de credenciales alternativas.
- ADR-006 — Estrategia COM, timeout, cancelación y límites efectivos.
- ADR-007 — Firmas versionadas, cobertura de laboratorio y clasificación conservadora.
- ADR-008 — Política de red y protección de datos.

Para cada ADR: estado, fecha, contexto, alternativas, decisión, evidencia (versión/URL/prueba), consecuencias, limitaciones y responsable de aprobación si aplica. No marcar aceptado sin evidencia suficiente.


---

# Estado del desarrollo

Estado inicial: especificación preparada; aún no se ha inspeccionado ni modificado el repositorio de código. No existen resultados de compilación, escaneo o prueba de laboratorio acreditados por este paquete.

| Fase | Estado | Evidencia |
|---|---|---|
| F0 | Pendiente | Por iniciar en Codex |
| F1–F6 | Pendiente | Dependencias según plan |

Actualizar por sesión: fecha, rama/commit, cambios, criterios cumplidos, pruebas ejecutadas (comando y resultado), pruebas no ejecutadas, limitaciones, ADR afectados, siguiente paso y estado de Git. No registrar credenciales ni datos reales de endpoints.
