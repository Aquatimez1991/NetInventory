## Arquitectura modular de proveedores de inventario

### Objetivo

Separar los mecanismos de obtención de información de la lógica de negocio, clasificación y presentación de resultados.

### Componentes principales

**Frontend**

React y TypeScript.

Responsable de la configuración, presentación, filtros, progreso, consultas y exportación.

**Capa de aplicación**

Tauri.

Responsable de la comunicación entre la interfaz y el motor Rust mediante comandos IPC tipados.

**Motor de descubrimiento**

Responsable de identificar dispositivos y registrar evidencias de conectividad dentro del alcance autorizado.

**Motor de inventario**

Responsable de gestionar las solicitudes administrativas, permisos, tiempos de espera, cancelación y resultados.

**Gestor de proveedores**

Reutilizar el módulo inventory/provider.rs.

Evaluar proveedores independientes:

- WMI local.
- CIM mediante WinRM.
- WMI mediante DCOM.
- Consultas administrativas RPC/SCM.
- Registro de Windows.
- PowerShell.
- Inventarios institucionales autorizados.

Las herramientas Sysinternals podrán evaluarse separadamente en validaciones administrativas individuales de laboratorio.

**Motor de normalización**

Convertir los resultados de los proveedores a una estructura común.

Campos principales:

- Equipo.
- Dirección IP.
- Producto observado.
- Versión.
- Servicio.
- Estado de consulta.
- Fuente.
- Fecha.
- Evidencias.
- Limitaciones.

**Motor de clasificación**

Interpretar las evidencias obtenidas mediante reglas documentadas y verificadas.

No emitir conclusiones de instalación o ausencia a partir de consultas incompletas.

**Persistencia**

SQLite local para historial, perfiles, configuración y resultados cuando se implemente la fase correspondiente.

**Exportación**

CSV, Excel, PDF y Word.

### Requisitos de implementación

- Mantener Rust como motor principal.
- No duplicar la lógica de clasificación en cada proveedor.
- Utilizar contratos de datos comunes.
- Mantener la autenticación independiente del frontend.
- Registrar errores por fuente.
- No realizar conexiones alternativas ante fallos de autenticación o acceso denegado.
- Conservar la validación de identidad y alcance.
- No introducir ejecución arbitraria de comandos.

### Evolución tecnológica

Los proveedores y dependencias podrán revisarse mediante decisiones técnicas documentadas.

La incorporación de una nueva tecnología requiere pruebas, revisión de impacto, compatibilidad con las políticas institucionales y mantenimiento de los controles existentes.