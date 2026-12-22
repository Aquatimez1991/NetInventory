# Plan de continuidad funcional de NetInventory

## Metodología

Desarrollo incremental basado en funcionalidades operativas.

Las actividades independientes podrán desarrollarse en paralelo. Una validación pendiente no debe impedir el avance de componentes que no dependan de ella.

## P0 — Inventario administrativo

- Revisar los proveedores existentes.
- Validar WMI/CIM.
- Validar WinRM y DCOM.
- Evaluar mecanismos administrativos complementarios.
- Revisar consultas PowerShell.
- Verificar productos y versiones.
- Mejorar la identificación de errores.
- Contrastar evidencias en laboratorio autorizado.

## P1 — Consolidación operativa

- Consolidar los registros disponibles por segmento.
- Reducir operaciones manuales.
- Mostrar productos, versiones y servicios directamente en la tabla.
- Mantener la identificación de fuentes.
- Conservar los resultados parciales.
- Validar el flujo de consulta y exportación.

## P2 — Compatibilidad institucional

- Evaluar los requisitos de segmentos enrutados.
- Evaluar equipos de dominio.
- Evaluar equipos fuera del dominio.
- Revisar los permisos administrativos requeridos.
- Documentar los mecanismos compatibles con cada entorno.

## P3 — Persistencia

- Implementar SQLite.
- Historial de evaluaciones.
- Perfiles de configuración.
- Comparación de registros históricos.
- Políticas de conservación de información.

## P4 — Calidad y distribución

- Pruebas unitarias.
- Pruebas de integración.
- Pruebas de interfaz.
- Validaciones en Windows.
- Compilación release.
- Instalador NSIS.
- Firma institucional cuando corresponda.

## P5 — Mejoras complementarias

- Optimización visual.
- Dashboards.
- Indicadores adicionales.
- Nuevos informes.
- Personalización de tablas.

## Prioridad actual

Concentrar el desarrollo en P0 y P1.

No ampliar dashboards ni informes mientras existan problemas fundamentales relacionados con la disponibilidad y calidad de los datos.

## Definición de terminado

Una funcionalidad se considera completada cuando dispone de código operativo, pruebas correspondientes, documentación y resultados verificables.

Las funcionalidades pendientes de validación real deben identificarse expresamente.