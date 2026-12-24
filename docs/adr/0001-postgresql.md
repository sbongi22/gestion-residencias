# ADR 0001 — PostgreSQL como base de datos

- **Estado:** aceptada
- **Fecha:** 2026-11-24

## Contexto

El sistema maneja entidades muy relacionadas entre sí: personas con varios roles, programas con docentes, inscripciones sucesivas de un mismo residente, evaluaciones atadas a un turno y a una plantilla versionada, y fichas de privilegios que se copian de una matriz. Varias reglas del negocio son restricciones de integridad: una sola inscripción activa por residente, una sola evaluación por inscripción y turno, un solo ciclo lectivo activo.

Se evaluaron PostgreSQL y MongoDB.

## Decisión

Se usa **PostgreSQL**, con **Prisma** como ORM (schema declarativo, migraciones versionadas y cliente tipado).

## Motivos

- Las relaciones son el centro del dominio. En un modelo de documentos habría que duplicar datos (por ejemplo, el residente dentro de cada evaluación) o resolver referencias en la aplicación.
- Las reglas de unicidad quedan garantizadas por la base, incluso ante dos pedidos simultáneos. Las reglas del tipo "solo uno activo" se implementan con **índices únicos parciales** (`WHERE estado = 'ACTIVA'`), declarados en el schema con la función `partialIndexes` de Prisma 7.
- Las operaciones críticas necesitan transacciones sobre varias tablas: el inicio de ciclo lectivo promueve a todos los residentes, cierra el ciclo anterior y copia las matrices de privilegios en una sola operación.
- Los listados del tablero (pendientes por turno, por docente, por programa) son consultas con agrupaciones y uniones, que SQL resuelve de forma directa.

## Consecuencias

- Hay que instalar PostgreSQL en la PC de la demo; el README explica cómo, y ofrece Docker como alternativa.
- Las partes del modelo que varían por especialidad (campos de las plantillas de registro) se resuelven con tablas de valores. Ver [ADR 0002](0002-formulario-dinamico.md).
- La función de índices parciales de Prisma está en _preview_. Si en una versión futura cambiara, los índices se pueden mantener con SQL en una migración manual.
