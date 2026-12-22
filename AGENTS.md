# AGENTS.md — NetInventory

## 1. Objetivo del proyecto

NetInventory es una aplicación de escritorio Windows destinada al descubrimiento de dispositivos, inventario de activos informáticos y gestión de cobertura de seguridad en redes institucionales autorizadas.

Las referencias funcionales son Advanced IP Scanner y Lansweeper.

La aplicación debe facilitar la identificación de equipos, productos instalados, antivirus, versiones y servicios de Windows mediante mecanismos administrativos autorizados.

## 2. Stack tecnológico

- Rust.
- Tauri 2.
- React.
- TypeScript.
- Vite.
- PowerShell.
- SQLite, cuando corresponda.
- API nativas de Windows.

Se permite evaluar e incorporar nuevas dependencias cuando aporten una mejora funcional justificada.

Las decisiones tecnológicas anteriores no son definitivas y pueden revisarse según los requerimientos del proyecto.

## 3. Mecanismos administrativos

Evaluar las tecnologías disponibles según su compatibilidad, permisos, impacto operativo y utilidad:

- WMI.
- CIM.
- WinRM.
- DCOM.
- RPC.
- Service Control Manager.
- Remote Registry.
- PowerShell.
- Herramientas Microsoft Sysinternals, incluyendo PsService y PsExec para validaciones administrativas individuales autorizadas.
- Active Directory.
- DNS.

No depender obligatoriamente de un único proveedor.

Mantener una arquitectura modular que permita incorporar mecanismos administrativos compatibles con las políticas de TI.

## 4. Prioridades funcionales

Priorizar las funcionalidades que resuelvan las necesidades operativas del usuario.

- Descubrimiento de dispositivos.
- Inventario administrativo.
- Identificación de productos de seguridad y versiones.
- Consolidación de información por segmento y sede.
- Manejo de errores.
- Exportación de resultados.
- Rendimiento y estabilidad.

No priorizar dashboards, estadísticas o mejoras visuales cuando existan funcionalidades principales pendientes.

## 5. Metodología de desarrollo

- Revisar el código existente antes de modificarlo.
- Reutilizar los componentes disponibles.
- Evitar reconstruir funcionalidades que ya operan correctamente.
- Permitir el desarrollo paralelo de componentes independientes.
- No bloquear todo el desarrollo por una prueba pendiente.
- Revisar decisiones técnicas anteriores cuando existan alternativas justificadas.
- Implementar funcionalidades reales, no únicamente prototipos.
- Documentar las limitaciones técnicas comprobadas.

## 6. Seguridad y autenticación

Trabajar exclusivamente sobre equipos y redes autorizados.

Priorizar la autenticación integrada de Windows y los permisos asignados al operador.

No almacenar contraseñas en texto plano, publicar información institucional ni modificar controles de seguridad para obtener acceso.

Las consultas administrativas deben limitarse a las fuentes y operaciones aprobadas.

Mantener separados los resultados de instalación, funcionamiento, disponibilidad y permisos.

No interpretar una consulta fallida como ausencia de un producto.

## 7. Documentación de referencia

Revisar los siguientes documentos según corresponda:

- PRD.md
- ARQUITECTURA.md
- PLAN_DESARROLLO.md
- PRUEBAS.md
- REFERENCIAS.md
- docs/DECISIONES.md
- docs/ESTADO.md

Estos documentos describen el estado y las decisiones del proyecto. Pueden actualizarse cuando existan cambios funcionales o técnicos justificados, conservando la trazabilidad.

## 8. Pruebas y calidad

Realizar las comprobaciones correspondientes a los componentes modificados:

- Cargo fmt.
- Cargo clippy.
- Cargo test.
- TypeScript typecheck.
- Pruebas de frontend.
- Compilación Tauri.

Diferenciar las pruebas sintéticas de las pruebas realizadas en equipos reales autorizados.

No declarar completada una funcionalidad que todavía no ha sido validada.

## 9. Entrega

Al finalizar cada intervención, indicar:

- Funcionalidades implementadas.
- Archivos modificados.
- Pruebas ejecutadas.
- Resultados obtenidos.
- Limitaciones pendientes.
- Estado de compilación.

El objetivo principal es entregar una aplicación funcional, estable, mantenible y útil para la gestión institucional de activos informáticos.