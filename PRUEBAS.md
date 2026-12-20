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
