# ADR 0002 — Formulario dinámico de registro con tablas de valores

- **Estado:** aceptada
- **Fecha:** 2026-11-24

## Contexto

Cada especialidad registra cosas distintas. Terapia Intensiva usa una planilla con una cantidad por procedimiento; Oftalmología registra un procedimiento por vez, con campos que aparecen según el tipo elegido. Docencia tiene que poder crear y modificar estas plantillas desde la aplicación, sin programar, y los cambios no pueden romper los registros ya cargados.

Opciones consideradas:

1. Una columna por campo en la tabla de registros.
2. Guardar las respuestas de cada registro en una columna JSON.
3. Plantilla definida en tablas (secciones y campos) y respuestas en una tabla de valores (`ValorRegistro`: registro, campo, valor).

## Decisión

Se adopta la **opción 3**.

- `PlantillaRegistro` → `SeccionRegistro` → `CampoRegistro` describen el formulario: tipo de campo, obligatoriedad, opciones, ayuda, si es un dato sensible y la condición de visibilidad (`condicionCampoId` + `condicionValores`).
- `RegistroProcedimiento` guarda los datos comunes (fechas, estado, quién validó) y `ValorRegistro` una fila por cada campo completado.
- El valor se guarda como texto y se interpreta según el tipo del campo. Cada tipo tiene su estrategia de validación y de presentación (patrón _Strategy_).

## Motivos

- La opción 1 obliga a migrar la base cada vez que se agrega un campo, que es justo lo que se quiere evitar.
- Con JSON (opción 2) no hay integridad referencial entre la respuesta y el campo, y es más difícil desactivar un campo sin perder cómo se mostraba en registros viejos.
- Con tablas de valores, quitar un campo es **desactivarlo** (`activo = false`): deja de aparecer en los registros nuevos, pero sigue existiendo y se muestra e imprime en los registros que lo usaron.
- El campo `sensible` permite excluir el nombre del paciente de listados y exportaciones y auditar cada consulta del detalle.

## Consecuencias

- Para mostrar un registro hay que unir registro, valores y campos. El volumen esperado (cientos de registros por residente) no lo hace un problema.
- Las validaciones por tipo de campo viven en el backend, en un único lugar, y el frontend las repite solo para dar respuesta inmediata al usuario.
- Cada registro guarda la plantilla con la que se cargó, así que la misma plantilla puede seguir evolucionando.
