# ADR 0004 — Datos de pacientes en el registro de procedimientos (Ley 25.326)

- **Estado:** aceptada
- **Fecha:** 2026-11-25

## Contexto

El registro guarda el apellido y nombre del paciente porque los docentes lo necesitan para validar lo que cargó el residente. Es un dato de salud y, por la Ley 25.326 de Protección de Datos Personales, un dato sensible. Hay que conservarlo, pero con medidas de protección.

## Decisión

- El campo **Paciente** se sigue cargando y se marca en la plantilla como **dato sensible** (`CampoRegistro.sensible = true`). Cualquier campo de cualquier plantilla se puede marcar así desde el editor.
- **Quién lo ve:** el residente que lo cargó, los docentes del programa responsable del registro y Docencia (admin). Un docente de otro programa recibe 403, y nadie ve registros ajenos de otro residente.
- **Listados y exportaciones:** los listados de registros (residente, bandeja docente, listado del admin) no muestran el contenido del registro, que se abre con "Ver" (desde la v0.6.6). La exportación CSV nunca incluye los campos sensibles.
- **Impresión:** el PDF individual incluye el paciente, como en los formularios en papel. En la impresión de varios registros juntos se excluye, salvo que el admin tilde "Incluir datos de pacientes".
- **Auditoría:** queda registrada cada consulta del detalle con dato sensible hecha por un docente o por el admin (`REGISTRO_DATO_SENSIBLE_CONSULTADO`), cada PDF individual que lo imprime (`REGISTRO_DATO_SENSIBLE_IMPRESO`) y toda exportación masiva con sus filtros y si incluyó pacientes (`REGISTROS_EXPORTADOS`). La consulta del propio residente no se audita: es su propio registro.
- **Datos de prueba:** todos los pacientes del seed son nombres ficticios ("Paciente Demo, …").

## Alternativas descartadas

- **No guardar el paciente:** los docentes pidieron mantenerlo para poder validar.
- **Guardar solo iniciales o un número de historia clínica:** no es lo que usa hoy el servicio y obligaría a otro sistema para cruzar el dato.
- **Cifrar la columna en la base:** agrega manejo de claves sin cambiar quién lo puede ver en la aplicación. Queda como mejora posible si el hospital lo requiere.

## Consecuencias

- La regla "el sensible no sale en exportaciones masivas" vive en un solo lugar del backend (las funciones de presentación del registro), así que vale para todas las pantallas y exportaciones.
- El dueño de los datos (el hospital) puede revisar en la auditoría quién vio o imprimió datos de pacientes.
