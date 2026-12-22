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

## Estado reconciliado · 0.4.2 (21/12/2026)

| Fase | Estado actual | Evidencia verificada | Puerta pendiente |
|---|---|---|---|
| F0 — Viabilidad | Parcial / abierta | Compilación Windows, discovery local, WMI + HKLM 32/64 local, proveedor CIM/WinRM/Kerberos endurecido (`SecurityCenter2` no bloqueante, códigos WinRM/Kerberos) y matriz sintética de 8 escenarios de evidencia en Rust. | Validar en laboratorio autorizado: equipos Windows cliente/Server de referencia con y sin Cortex XDR, evaluación de `StdRegProv` remoto y firmas por versión. |
| F1 — Núcleo y escritorio | Parcial | Alcance IPv4 directo, cola acotada, tabla, pausa/reanudación/cancelación y prueba puntual de conectividad Rápida (en 0.4.1). | Medición formal de rendimiento y política institucional de alcance para segmentos enrutados (ADR-022). |
| F2 — Seguridad endpoint | Parcial | Columnas prioritarias visibles sin abrir fichas, indicador de evidencias contradictorias, consolidación por sede `/24` con desglose de fallos, consulta por lote autorizado desde FQDN explícito con parada ante `authFailed`. | Contrastar firmas reales de Cortex XDR y `HKLM` remoto contra verdad local; perfiles delegados (RF05). |
| F3 — MVP usable | Parcial | Informes PDF/DOCX y exportación CSV tabular UTF-8 protegida contra fórmulas desde el motor Rust; paquete NSIS x64. | SQLite/historial (RF11), retención/purga, XLSX nativo opcional, firma Authenticode institucional y aceptación E2E. |
| F4 — Inventario completo | Parcial | Modo Completo (hardware, programas, servicios, QFE) con estados por fuente. | Cobertura real, comparación histórica y rendimiento. |
| F5–F6 | No iniciadas | — | Requieren aprobación institucional y nuevo PRD/ADR. |
