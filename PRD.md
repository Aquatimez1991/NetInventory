# PRD — NetInventory
Versión 0.1 · Propuesta para desarrollo · Windows-first · Nombre provisional

> **Nota de estado (0.4.2 · 21/12/2026):** Los requisitos originales se conservan sin alterar. La aplicación preliminar 0.4.2 cubre parcialmente RF01–RF09 y RF12 en memoria (descubrimiento directo IPv4, modos Rápido/Seguridad/Completo, inventario local WMI + HKLM 32/64, proveedor remoto CIM/WinRM/Kerberos con verificación de identidad y lote autorizado desde FQDN explícito, consolidación tabular y por sede `/24` con columnas prioritarias, exportación PDF/DOCX/CSV con protección contra fórmulas e importación JSON/CSV/TSV). Permanecen pendientes: validación en laboratorio autorizado de firmas de Cortex XDR y del proveedor remoto (RF07), `HKLM` remoto, perfiles alternativos (RF05), historial SQLite (RF11) y política de segmentos enrutados. Consulta [docs/ESTADO.md](docs/ESTADO.md) y [docs/DECISIONES.md](docs/DECISIONES.md).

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
