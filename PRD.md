## Actualización de requerimientos operativos

### Objetivo prioritario

Mejorar la capacidad de NetInventory para consolidar información de activos y productos de seguridad mediante fuentes administrativas autorizadas, reduciendo las consultas manuales.

### Modos de operación

**Rápido**

- Descubrimiento de dispositivos.
- Dirección IP.
- Nombre disponible.
- Dirección MAC cuando corresponda.
- Estado de conectividad.
- Tiempo de respuesta.

**Seguridad**

- Productos antivirus registrados.
- Productos de seguridad identificados.
- Versiones observadas.
- Estado de servicios.
- Evidencias de instalación.
- Estado de verificación.
- Fuente y fecha de consulta.

**Completo**

- Información del modo Seguridad.
- Sistema operativo.
- Procesador.
- Memoria RAM.
- Fabricante y modelo.
- Software instalado.
- Servicios disponibles.

### Proveedores

La aplicación debe admitir una arquitectura modular de proveedores administrativos.

Se evaluarán WMI, CIM, WinRM, DCOM, RPC, Remote Registry, PowerShell y herramientas administrativas autorizadas de Windows.

Ningún proveedor debe considerarse obligatorio para todas las infraestructuras.

### Consolidación

La información obtenida desde fuentes autorizadas debe visualizarse en una tabla consolidada por segmento o sede.

No debe ser necesario abrir individualmente cada ficha para visualizar los productos y versiones disponibles.

### Clasificación

Diferenciar:

- Producto identificado.
- Versión observada.
- Servicio en ejecución.
- Servicio detenido.
- Evidencia contradictoria.
- Inventario parcial.
- Sin verificar.
- Acceso denegado.
- Fallo de autenticación.
- Equipo inaccesible.
- Fuente no compatible.

Los dictámenes de ausencia requieren evidencias suficientes y reglas previamente validadas.

### Restricciones funcionales

No integrar la API, consola o Broker de Cortex XDR.

No requerir agentes adicionales como parte obligatoria de la solución.

No modificar controles de seguridad de los equipos.

### Criterios de aceptación

- Información obtenida de fuentes reales autorizadas.
- Presentación consolidada de resultados.
- Identificación de productos y versiones disponibles.
- Errores diferenciados.
- Exportación de información.
- Interfaz estable.
- Trazabilidad de las fuentes.
- Validación sobre equipos de referencia autorizados.