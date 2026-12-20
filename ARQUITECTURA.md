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
