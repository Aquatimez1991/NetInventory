# Cobertura de Cortex y antivirus · v1

La vista usa dos listas independientes. **Escaneo** toma la última lectura de inventario de cada IP examinada. Si se repite una consulta y falla, se descarta la evidencia anterior. **Importadas** contiene observaciones de archivos elegidos por el operador. La aplicación no inicia autenticaciones al cambiar de pestaña, abrir un archivo o aplicar un filtro.

### Consultar productos de varias estaciones

En cada Windows autorizado, **Este equipo → Seguridad** permite elegir la dirección de la ficha antes de **Revisar este equipo** y **Guardar ficha JSON…**. En la estación del analista, usa **Cobertura → Importar datos…** y elige las fichas juntas. **Productos registrados** muestra los nombres disponibles. Puedes hacerlo después de un escaneo Rápido sin repetirlo. Las fichas locales son de seguridad incluso cuando la lectura local haya sido de tipo Completo.

En Seguridad y Completo puedes adjuntar un lote al confirmar el rango. Cambiar el archivo exige confirmar otra vez. Solo se sustituye el lote al iniciar correctamente. El lote de Cobertura es compartido y al quitarlo también se retiran las referencias de la tabla de red. La columna **Ficha · Archivo** presenta las fichas que coinciden con una IP examinada. No usa nombres de archivo para autenticar equipos ni incorpora registros de archivo al recuento directo de Windows. Confirma la identidad y la vigencia en la fuente antes de decidir. Un CSV con solo IP y nombre no permite saber qué antivirus está instalado.

![Datos ampliados de archivo independientes de la lectura directa en el laboratorio](images/ficha-segmento-041.png)

## Redes de dominio, grupos de trabajo y equipos sin conexión

| Situación | Procedimiento disponible |
|---|---|
| Equipo de dominio con los permisos y el transporte previstos | Consultar la fila con la sesión de Windows y nombre validado. La lectura remota sigue siendo individual. |
| Estación fuera del dominio, equipo aislado o sin transporte autorizado | El responsable local puede usar **Este equipo** para guardar una ficha de seguridad y entregarla por un canal autorizado. No necesita indicar dominio. |
| Varios equipos de un segmento, con o sin dominio | Seleccionar varias fichas juntas o importar un lote preparado por TI. Las fichas pueden consultarse sin escaneo. Si hay un alcance aprobado, marcar **Solo IP del alcance actual** para restringir el lote a esas direcciones. |

El filtro compara con todas las IP del alcance confirmado, incluidas las pendientes tras una cancelación. El contador usa direcciones distintas. Una ficha sin IP queda fuera de ese filtro. Las fichas de fechas diferentes se mantienen separadas aunque compartan IP. Comprueba la identidad y la fecha antes de concluir que la observación sigue vigente. Los archivos no se incorporan a los informes de red.

## Revisar un segmento de un archivo

En **Cobertura → Importadas**, escribe una IP privada, un CIDR alineado o un intervalo. Si llegaste desde **Ver en Cobertura**, el campo ya contiene el rango. Se cuentan direcciones distintas con ficha y, por separado, fichas con al menos un antivirus registrado. Estos totales corresponden al segmento completo. La búsqueda y el filtro de estado reducen las filas visibles. Un rango inválido deja la tabla vacía hasta corregirlo. Borrar el campo muestra el lote completo, incluidas las fichas sin IP.

Una red /24 tiene 254 direcciones de host. Si solo hay dos IP con ficha, quedan 252 sin información en ese archivo. No se puede deducir cuántos equipos hay en servicio o cuántos carecen de antivirus. El filtro **Solo IP del alcance actual** usa las direcciones exactas aprobadas para el escaneo y suspende el filtro manual mientras esté marcado.

### Tabla CSV o TSV

En **Importar datos…**, selecciona una sola tabla con encabezados, hasta 1024 filas de datos y 8 MiB. Para probar el formato abre el [ejemplo de dos segmentos sintéticos](../tests/segment-synthetic.csv). En Excel puedes guardar una copia en CSV UTF-8. Los libros XLSX y las fotografías quedan fuera del lector. Se admiten coma, punto y coma o tabulador, UTF-8 y UTF-16 LE con marca de orden de bytes. Si el texto contiene el delimitador, enciérralo entre comillas dobles y duplica las comillas internas. Cada registro ocupa una sola línea.

| Columna | Interpretación |
|---|---|
| IP | Obligatoria. Una IPv4 privada por fila, sin duplicados. |
| Nombre o Equipo | Encabezado obligatorio. Si la celda está vacía se muestra una raya. |
| Estado, Fabricante, Dirección MAC, SO | Opcionales. Figuran en el detalle como datos declarados por la tabla. |
| Modelo, Procesador, RAM, Discos, Programas, Servicios, Actualizaciones | Opcionales. Hasta 256 caracteres por campo. Se muestran en Cobertura y en las fichas del modo Completo. Ver [ejemplo sintético](../tests/inventory-segment-synthetic.csv). |
| Productos registrados | Opcional. Nombres de antivirus separados por `|`. Déjalo vacío si solo dispones de datos de red. |
| Producto de seguridad, Versión, Estado del servicio | Opcionales. Valores separados por `|`. Requieren Fuente y Fecha UTC. Se muestran en las columnas de la tabla sin emitir un dictamen concluyente. |
| Estado consulta | Opcional. Texto descriptivo del estado de consulta declarado (por ejemplo `Acceso denegado` o `Lectura completa`). |
| Fuente y Fecha | Obligatorias al informar productos, campos de seguridad o datos ampliados. Fecha UTC con segundos, por ejemplo `2025-01-04T13:00:00Z`. Se rechazan fechas futuras. |

Las demás columnas se descartan. Revisa los encabezados antes de importar. Una tabla sin productos mantiene el antivirus sin datos suficientes. Una celda vacía no expresa un dictamen negativo. Los dictámenes completos de TI requieren el formato JSON v1. Si hay un error se conserva el lote anterior. El lector trata los campos como texto, sin ejecutar fórmulas ni usar las filas como destinos de red.

### Formato de intercambio JSON

Abre el [ejemplo sintético de siete observaciones](../tests/coverage-synthetic.json) para conocer la estructura. El ejemplo es material de prueba, ajeno a la distribución. Los JSON se codifican en UTF-8 y contienen exactamente dos propiedades, `format` igual a `netinventory.coverage/1` y `records`, una lista no vacía. Cada registro tiene nueve campos obligatorios.

| Campo | Contenido |
|---|---|
| `device` | Nombre del equipo, hasta 256 unidades UTF-16. Usa un identificador de inventario si el nombre no es único. |
| `ip` | IPv4 privada decimal o `null`. La ficha local omite la dirección de forma predeterminada. |
| `at` | Instante del inventario en milisegundos desde el inicio de la época Unix, entero positivo. Se rechazan fechas futuras según el reloj del lector. |
| `source` | Fuente de la observación, hasta 256 unidades UTF-16. |
| `cortex` | `indications` para indicios, `unknown` sin dictamen. TI puede declarar `installed` o `notDetected` si cuenta con verificación completa. |
| `antivirus` | `registered` para productos registrados, `empty` para fuente consultada sin registros, `unknown` para datos insuficientes. TI puede declarar `notDetected` tras verificación completa. |
| `products` | Lista de hasta 64 nombres de antivirus de 256 unidades UTF-16 cada uno. Debe llevar nombres solo cuando el estado es `registered`. |
| `evidence` | Fundamento del estado, hasta 512 unidades UTF-16. Documentar fuentes y alcance. No incluir secretos. |
| `complete` | Booleano. Solo TI puede declarar su revisión completa en un inventario externo. Es necesario para los dictámenes explícitos de instalación de Cortex o falta de detección. NetInventory genera `false`. |

Límite de 1024 registros y 8 MiB combinados. Se rechazan textos vacíos, caracteres de control o formato, versiones incompatibles, columnas adicionales y observaciones repetidas con el mismo nombre, IP, origen e instante. Un error conserva el lote anterior. Una lectura correcta lo reemplaza. **Quitar lote** elimina la copia en memoria, los archivos originales permanecen en disco.

**Confianza.** La validación de estructura no autentica el origen. Los estados de TI son afirmaciones externas y se rotulan en la tabla. Usa solo inventarios obtenidos por canales de confianza y revisa la evidencia de cada fila. Un inventario antiguo puede dejar de representar al equipo. La presencia de un producto en Security Center no acredita protección activa. Una lectura vacía o un equipo inaccesible no acreditan ausencia.

## Firma de la aplicación

La aplicación funciona localmente. No necesita introducir certificados de enlaces de Internet en su almacén ni en el de Windows. Los certificados de autoridad de autenticación TLS no sustituyen la identidad de firma de un editor.

El responsable de distribución debe disponer de una identidad de firma de código autorizada y de su clave privada protegida, asociada al certificado en el almacén personal del usuario de compilación. Para distribución interna, TI debe gestionar la confianza en el editor según la política de los equipos de destino. No adjuntar contraseñas, claves o PFX al repositorio. No se modifica la política de ejecución de PowerShell.

En un puesto de compilación autorizado, [Build-Signed.ps1](../scripts/Build-Signed.ps1) sin argumentos solo cuenta certificados de firma vigentes con clave asociada. Para generar una distribución firmada requiere la opción explícita `-Build`, la huella del certificado seleccionado en `-Thumbprint` y una dirección HTTPS aprobada para sello de tiempo RFC 3161 en `-TimestampUrl`. Este flujo usa el mecanismo de [firma de Windows de Tauri](https://v2.tauri.app/reference/config/#windowsconfig) y requiere que el proveedor sea compatible con el almacén de Windows y [SignTool](https://learn.microsoft.com/en-us/windows/win32/seccrypto/signtool). La huella identifica el certificado. El resumen de la firma es SHA-256.

El sellado de tiempo y la validación de confianza pueden requerir red en el puesto de compilación. La salida de distribución solo se copia después de comprobar la firma Authenticode, la identidad elegida y la presencia de sello en el ejecutable y el instalador. No distribuir artefactos intermedios de `target` ante un fallo. El procedimiento de firma queda pendiente de ensayo con la identidad válida de TI. Verificar el paquete en una estación de referencia antes de su publicación.
