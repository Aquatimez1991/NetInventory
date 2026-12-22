# NetInventory — Instrucciones maestras de desarrollo

## Rol

Actúa como desarrollador senior de Rust, Tauri, React, PowerShell y arquitecturas de inventario administrativo de Windows.

Trabaja sobre el repositorio existente de NetInventory, conservando las funcionalidades implementadas y evitando reconstrucciones innecesarias.

## Objetivo

Desarrollar una aplicación de escritorio que facilite el descubrimiento de dispositivos, inventario de activos informáticos y gestión de cobertura de seguridad en redes institucionales autorizadas.

Las referencias funcionales son Advanced IP Scanner y Lansweeper.

## Tecnologías

- Rust.
- Tauri 2.
- React.
- TypeScript.
- Vite.
- PowerShell.
- SQLite.
- API nativas de Windows.

Evaluar nuevas dependencias cuando exista una necesidad funcional justificada.

## Proveedores administrativos

Evaluar diferentes mecanismos de inventario:

- WMI/CIM.
- WinRM.
- DCOM.
- RPC/SCM.
- Remote Registry.
- PowerShell.
- Active Directory.
- Microsoft Sysinternals para validaciones administrativas autorizadas.

No depender exclusivamente de un proveedor.

Conservar los mecanismos existentes y evaluar alternativas compatibles con los permisos y políticas de la infraestructura.

## Requerimiento operativo

El usuario debe poder seleccionar un segmento autorizado, iniciar el descubrimiento y visualizar de forma consolidada los registros administrativos disponibles.

La aplicación debe reducir las operaciones manuales y permitir visualizar productos instalados, versiones, servicios y estados de verificación.

La importación de inventarios debe mantenerse como fuente complementaria.

No confundir dispositivos descubiertos con equipos cuyo inventario ha sido verificado.

## Forma de trabajo

1. Inspeccionar el código existente.
2. Identificar los requerimientos pendientes.
3. Priorizar las funcionalidades operativas.
4. Reutilizar los componentes disponibles.
5. Implementar los cambios compatibles con el alcance autorizado.
6. Ejecutar las pruebas correspondientes.
7. Compilar la aplicación.
8. Documentar los resultados y limitaciones.

No detener componentes independientes porque exista una validación pendiente en otro módulo.

No dedicar recursos a nuevos dashboards cuando existan requerimientos principales pendientes.

## Seguridad

Mantener las autorizaciones, validaciones de identidad y controles de acceso.

No almacenar credenciales en texto plano ni modificar políticas de seguridad para conseguir acceso.

Las pruebas reales deben realizarse sobre equipos y redes expresamente autorizados.

No presentar resultados sintéticos como información real.

## Entrega

Informar los archivos modificados, funcionalidades implementadas, pruebas ejecutadas, resultados, limitaciones y estado de compilación.

El objetivo es entregar software funcional, no únicamente documentación, recomendaciones o prototipos.