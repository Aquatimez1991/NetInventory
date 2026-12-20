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
