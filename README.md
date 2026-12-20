# NetInventory · 0.1.1 preliminar

Utilidad local para Windows x64. Permite revisar un alcance IPv4, buscar respuestas ICMP en la subred privada seleccionada e inspeccionar fuentes de inventario **de la estación actual**. No inicia sondeos al abrirse. La detección remota de Cortex XDR sigue pendiente de validación en laboratorio.

![Tabla de resultados con datos sintéticos y el detalle de una IP abierto](docs/images/tabla-sintetica.png)

*Prueba de interfaz con un proveedor sintético. Los tiempos, equipos y direcciones de la captura no corresponden a mediciones de red.*

## Uso en Windows

1. Abre NetInventory. Selecciona una interfaz en **Escaneo rápido**. Solo se admiten prefijos privados directamente conectados. Si no aparece ninguna interfaz, revisa la conexión local y actualiza la lista.
2. Escribe una IPv4, una red CIDR alineada o un intervalo inclusivo. Puedes combinar términos con comas. **Subred** rellena el prefijo de la interfaz si cabe en el límite. No inicia tráfico.
3. Pulsa **Escanear** para revisar la interfaz, la lista exacta y los límites. Solo confirma si tienes autorización para **cada IP**. La revisión vale dos minutos. Un escaneo nuevo reemplaza el anterior.
4. **Pausar** suspende los nuevos inicios. **Cancelar** deja terminar las consultas en vuelo y conserva las observaciones recibidas. Se muestra el número de direcciones canceladas.
5. Filtra por estado o busca una IP o MAC. Los encabezados IP, latencia y última consulta ordenan la tabla. Expande una fila para ver la fuente. La estrella añade una dirección a **Favoritos** del escaneo actual. El botón de copia envía la IP al portapapeles de Windows de forma explícita.
6. En **Este equipo**, pulsa **Revisar este equipo** para consultar con la identidad actual las fuentes locales. No modifica servicios ni configura permisos. Si hay acceso denegado o una fuente no compatible, conserva el estado y solicita revisión al administrador. Si Windows no devuelve la lectura en 45 s, el cupo se mantiene hasta que termine. Si queda bloqueado, cierra la aplicación antes de otra revisión.

La acción de escaneo está limitada a 1024 IP únicas, ocho consultas en vuelo y 25 inicios por segundo por proceso. Se excluyen la dirección de red y la de difusión en CIDR hasta /30. Se incluyen los extremos en /31 y /32 si son válidos en la interfaz. No ejecutes varias instancias al mismo tiempo. Todavía no hay política institucional de segmentos aprobados ni historial persistente.

## Informe ejecutivo

Al finalizar o cancelar un escaneo, pulsa **Informe**, selecciona **PDF** o **Word editable (.docx)** y elige **Guardar como…**. Usa un nombre nuevo en una carpeta autorizada. Los documentos no requieren una instalación de Office para generarse. La tabla de Word queda editable.

El resumen incluye inicio UTC, duración, estado, direcciones examinadas, respuestas ICMP, errores, direcciones sin respuesta y sin examinar. La tasa de respuesta usa como denominador las direcciones examinadas, incluidos los errores. Si no se inició ninguna consulta se indica que la tasa no está disponible. El informe cubre el trabajo completo aunque se hayan aplicado filtros o se esté viendo Favoritos.

Se excluyen las direcciones individuales, las MAC, los nombres de equipo e interfaz y las lecturas del diagnóstico local. El archivo guardado permanece en la ubicación elegida tras salir. La aplicación no lo sube a ningún servicio. Evita ubicaciones sincronizadas si tu política exige almacenamiento exclusivamente local.

## Interpretación

| Estado | Qué se comprobó |
|---|---|
| Observada | Llegó una respuesta ICMP válida de la dirección. La MAC solo se muestra con un vecino alcanzable en el enlace directo. |
| Sin respuesta | No se confirmó una respuesta del destino. Puede existir filtrado o un problema de conectividad. |
| Error | Falló la comprobación o la ruta directa. Consulta el detalle. |
| Sin verificar | El modo rápido no consulta software, servicios ni antivirus del destino. |
| No concluyente | Las lecturas locales pueden mostrar candidatos. Aún faltan reglas corroboradas para afirmar instalación o ausencia. |

La presencia de un servicio no demuestra protección ni conexión a consola. Security Center es una fuente complementaria. No hay telemetría, API de Cortex, remediación, acceso administrativo a destinos ni almacenamiento de credenciales. Los datos de los resultados viven en memoria hasta el cierre. Las copias al portapapeles pueden permanecer fuera de la aplicación.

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

Para probar la presentación sin tráfico de descubrimiento ejecuta `npm.cmd run dev` y abre [el laboratorio local](http://127.0.0.1:1420/tests/lab.html). Selecciona la interfaz sintética e introduce `10.0.0.1-10.0.4.0` **solo en esa página**. Su adaptador de prueba no importa el cliente IPC. El build distribuye únicamente la entrada de producción.

## Documentación

- [Estado, comprobaciones y próximos pasos](docs/ESTADO.md)
- [Decisiones, seguridad y evaluación de dependencias](docs/DECISIONES.md)
- [Requisitos](PRD.md), [arquitectura objetivo](ARQUITECTURA.md) y [fases](PLAN_DESARROLLO.md)
- [Pruebas y aceptación](PRUEBAS.md), [referencias](REFERENCIAS.md) y [avisos de terceros](THIRD_PARTY.txt)

La especificación describe el producto objetivo. Consulta el estado para distinguir el alcance compilado de las funciones pendientes.
