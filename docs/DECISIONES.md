## ADR — Evolución modular de los mecanismos de inventario

### Estado

Propuesta para evaluación técnica.

### Contexto

NetInventory dispone de mecanismos de descubrimiento, inventario local, consultas administrativas remotas, importación de registros, consolidación por sede y exportación.

La dependencia de un único mecanismo administrativo puede limitar su compatibilidad con diferentes entornos Windows.

### Decisión

Adoptar una arquitectura extensible de proveedores administrativos, manteniendo los componentes existentes.

Evaluar WMI, CIM, WinRM, DCOM, RPC, SCM, Remote Registry, PowerShell y fuentes institucionales de inventario.

Las herramientas administrativas adicionales deberán evaluarse según su impacto, permisos, alcance autorizado y utilidad.

### Consecuencias

- Mayor flexibilidad tecnológica.
- Menor dependencia de un proveedor.
- Reutilización del motor de clasificación.
- Posibilidad de incorporar fuentes adicionales.
- Necesidad de validar individualmente cada mecanismo.
- Conservación de la identidad y trazabilidad de las consultas.

### Controles

No reducir los controles de autenticación, alcance, autorización, protección de credenciales o validación de identidad para incorporar nuevos proveedores.

Las pruebas de laboratorio no acreditan automáticamente la aceptación institucional.

### Prioridad

Resolver la obtención y validación de información antes de ampliar los componentes visuales y estadísticos.