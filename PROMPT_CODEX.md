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
