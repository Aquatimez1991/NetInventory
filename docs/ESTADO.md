# Estado del desarrollo · 19/12/2026

**0.1.0 preliminar para Windows x64**. Rama main, base de viabilidad 5224d17. El corte de escritorio incluye este registro y se identifica con `git log -1 -- src-tauri/src/main.rs`. Repositorio local inicialmente sin .git y remoto sin ramas. Se conservaron los ocho Markdown originales. Se usó la documentación de desarrollo y frontend 0.1.0 como guía de trabajo, sin incorporar archivos privados de esa biblioteca.

| Fase | Resultado verificable | Falta para cerrar |
|---|---|---|
| F0 abierta | B01–B03 con revisión, [ADR](DECISIONES.md), compilación Windows y pruebas sintéticas. B04 local con COM/WMI y registro HKLM. B05 catálogo experimental. | Transporte remoto con identidad validada, laboratorio de referencia, firma por versión y matriz de positivos, negativos y denegados. |
| F1 parcial | B06 y B07 para rango, revisión, cola acotada, ICMP, vecinos, tabla, pausa y cancelación. Datos en memoria. | Validación autorizada de tráfico, cobertura, límites efectivos, contraste de MAC, ruta y UI en Windows. |
| F2–F6 pendientes | No se habilitaron consultas administrativas remotas. Se generó un NSIS preliminar para verificar el build. | Clasificación validada, perfiles, historia, exportaciones, aceptación del instalador y piloto según [plan](../PLAN_DESARROLLO.md). |

## Plataforma comprobada

Windows NT 10.0.26300 x64, Rust y Cargo 1.94.0 MSVC, Visual Studio 2022 con toolsets 14.29 y 14.44 presentes, SDK 10.0.19041 y 10.0.26100 presentes, WebView2 159.0.4402.72, Node 24.19.0, npm 11.17.0 y Git 2.50.0.windows.1. Versiones observadas en desarrollo. No representan una matriz de compatibilidad.

## Pruebas ejecutadas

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
| `target/release/netinventory.exe` | `8BBAE12E07CF91ED071D5A924E81D4A540411DBCE2298F66A855D2FA2A66DB76` |
| `target/release/bundle/nsis/NetInventory_0.1.0_x64-setup.exe` | `8E4F14F09D7075E7EE018B4229EF831209547EE7294E261CB5460551604758D5` |

Son huellas de esta compilación, sin firma de editor. No se instaló, desinstaló ni probó una actualización. No se comprobó el funcionamiento del producto sin Internet mediante captura de tráfico.

## Siguiente paso

Validar F0 y F1 en un laboratorio aislado que el responsable autorice de forma explícita. Registrar el segmento, la interfaz y los límites aprobados, versiones Windows y Cortex, un positivo y un negativo conocidos, un caso denegado y un destino enrutado. Comparar con verdad local, sin adjuntar datos reales al repositorio. Evaluar por separado el transporte que garantice identidad antes de habilitar inventario de otros equipos. Hasta entonces los resultados de red no acreditan presencia ni ausencia de Cortex.
