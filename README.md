# NetInventory · 0.2.0 preliminar

Aplicación local de Windows x64 para descubrir direcciones IPv4 en una red privada autorizada y consultar el inventario de un equipo de Windows con la sesión del operador. Al abrir solo lista las interfaces. No guarda contraseñas ni inicia escaneos.

![Rango sintético en modo Completo con el detalle de hardware abierto](docs/images/inventario-sintetico.png)

*Ejemplo de interfaz con datos sintéticos. Las lecturas remotas y las firmas de Cortex XDR siguen pendientes de contrastar en un laboratorio autorizado.*

## Cómo obtener más información

| Modo | Datos que intenta leer |
|---|---|
| **Rápido** | Respuesta ICMP, latencia, MAC si Windows tiene un vecino válido y nombre si existe en la caché inversa de Windows. No inicia una sesión de inventario. |
| **Seguridad** | Identidad, fabricante, modelo, dominio o grupo, sistema operativo y compilación. Indicios de Cortex XDR o Traps, versión observada, servicios candidatos y antivirus registrados en Security Center. |
| **Completo** | Añade RAM, CPU, serie de BIOS, discos locales, programas, servicios y actualizaciones registradas en QFE. Los datos dependen del sistema y de los permisos. |

Para revisar la estación actual sin escanear una red, abre **Este equipo**, elige **Seguridad** o **Completo** y pulsa **Revisar este equipo**. Usa WMI y el registro local de máquina, vistas de 32 y 64 bits. No incluye aplicaciones de perfiles personales.

### Escaneo de red

1. Selecciona la interfaz en **Escaneo de red**. Introduce una IP privada, un CIDR alineado o un intervalo inclusivo conectado directamente. Puedes combinar términos con comas. **Subred** solo rellena el rango.
2. Elige el modo y pulsa **Escanear**. Revisa la lista exacta. En Seguridad y Completo, selecciona también el equipo cuyo inventario quieres leer. Solo confirma si tienes autorización para todo el alcance y las fuentes elegidas. Cada revisión es de un solo uso y dura dos minutos.
3. En un rango, el descubrimiento cubre todas las IP. El inventario se consulta **equipo por equipo**. Al finalizar el descubrimiento se consulta el elegido en la confirmación. Si cancelas el descubrimiento se omite esa consulta. Para leer o volver a consultar otras filas sin repetir el descubrimiento, pulsa **Consultar…** o el nombre del modo en la columna **Inventario**. También funciona si hubo silencio ICMP.
4. Expande la fila con la flecha. En **General** aparecen la identidad y el sistema. En **Seguridad** verás candidatos y limitaciones. **Hardware**, **Software**, **Servicios** y **Actualizaciones** corresponden a Completo. **Evidencia** muestra la fecha y el estado por fuente. Los listados largos incluyen un buscador propio.
5. Usa la búsqueda por IP, nombre, MAC, fabricante, sistema operativo, servicio o estado. Ordena pulsando un encabezado. El botón **Elegir columnas** permite ocultar campos. La estrella marca favoritos del trabajo actual. **Reescanear selección** revisa solo las IP marcadas y abre un trabajo nuevo. Un trabajo nuevo reemplaza los resultados anteriores. Una consulta individual reemplaza la lectura de esa fila, incluso si falla.
6. **Pausar** y **Cancelar** afectan al descubrimiento y dejan terminar las sondas ya iniciadas. El inventario tiene una ventana de 45 s por equipo y no se reintenta automáticamente. Si una lectura local permanece bloqueada, espera a que termine antes de iniciar otra.

### Requisitos para un equipo remoto

Introduce el nombre DNS completo confirmado por TI. La estación y el equipo deben compartir el dominio DNS de Windows. El nombre debe resolver a una única dirección, la IP aprobada. Los nombres de la caché no autorizan consultas. El cliente usa Windows PowerShell del sistema y una sesión CIM mediante WinRM y Kerberos. Requiere WinRM ya configurado y permisos de lectura. No se admite autenticación por IP, grupos de trabajo remotos ni credenciales alternativas. Si falla la identidad o el acceso, consulta al administrador. No reduzcas las protecciones de Windows.

La fuente de programas remotos es [Win32_InstalledWin32Program](https://learn.microsoft.com/en-us/windows/win32/wmisdk/win32-installedwin32program). Su cobertura difiere de HKLM y Microsoft no indica soporte en Server. Una fuente no compatible o vacía no acredita ausencia. La columna Fabricante procede del inventario de Windows. No se incluye un catálogo OUI. El informe ejecutivo resume solo la fase de red.

La acción de escaneo está limitada a 1024 IP únicas, ocho consultas en vuelo y 25 inicios por segundo por proceso. Se excluyen la dirección de red y la de difusión en CIDR hasta /30. Se incluyen los extremos en /31 y /32 si son válidos en la interfaz. No ejecutes varias instancias al mismo tiempo. Todavía no hay política institucional de segmentos aprobados ni historial persistente.

## Informe ejecutivo

Al finalizar o cancelar un escaneo, pulsa **Informe**, selecciona **PDF** o **Word editable (.docx)** y elige **Guardar como…**. Usa un nombre nuevo en una carpeta autorizada. Los documentos no requieren una instalación de Office para generarse. La tabla de Word queda editable.

El resumen incluye inicio UTC, duración, estado, direcciones examinadas, respuestas ICMP, errores, direcciones sin respuesta y sin examinar. La tasa de respuesta usa como denominador las direcciones examinadas, incluidos los errores. Si no se inició ninguna consulta se indica que la tasa no está disponible. El informe cubre el descubrimiento completo aunque se hayan aplicado filtros o se esté viendo Favoritos.

Se excluyen las direcciones individuales, las MAC, los nombres de equipo e interfaz y las lecturas de inventario local y remoto. El archivo guardado permanece en la ubicación elegida tras salir. La aplicación no lo sube a ningún servicio. Evita ubicaciones sincronizadas si tu política exige almacenamiento exclusivamente local.

## Interpretación

| Estado | Qué se comprobó |
|---|---|
| Observada | Llegó una respuesta ICMP válida de la dirección. La MAC solo se muestra con un vecino alcanzable en el enlace directo. |
| Sin respuesta | No se confirmó una respuesta del destino. Puede existir filtrado o un problema de conectividad. |
| Error | Falló la comprobación o la ruta directa. Consulta el detalle. |
| Sin verificar | El modo rápido no consulta software, servicios ni antivirus del destino. |
| No concluyente | Las lecturas pueden mostrar candidatos. Aún faltan reglas corroboradas para afirmar instalación o ausencia. |

La presencia de un servicio no demuestra protección ni conexión a consola. Security Center es una fuente complementaria. No hay telemetría, API de Cortex, remediación ni almacenamiento de credenciales. Los datos de los resultados viven en memoria hasta el cierre. Las copias al portapapeles pueden permanecer fuera de la aplicación.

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

Para probar la presentación sin tráfico de descubrimiento ejecuta `npm.cmd run dev` y abre [el laboratorio local](http://127.0.0.1:1420/tests/lab.html). Selecciona la interfaz sintética e introduce `10.0.0.1-10.0.4.0` **solo en esa página**. Para el ejemplo de diez filas usa `10.0.0.1-10.0.0.10`, modo Completo y la estación sintética `10.0.0.5`. El nombre de prueba para la primera fila es `pc.lab.test`. Su adaptador de prueba no importa el cliente IPC. El build distribuye únicamente la entrada de producción.

## Documentación

- [Estado, comprobaciones y próximos pasos](docs/ESTADO.md)
- [Decisiones, seguridad y evaluación de dependencias](docs/DECISIONES.md)
- [Requisitos](PRD.md), [arquitectura objetivo](ARQUITECTURA.md) y [fases](PLAN_DESARROLLO.md)
- [Pruebas y aceptación](PRUEBAS.md), [referencias](REFERENCIAS.md) y [avisos de terceros](THIRD_PARTY.txt)

La especificación describe el producto objetivo. Consulta el estado para distinguir el alcance compilado de las funciones pendientes.
