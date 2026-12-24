# ADR 0006 — Tablero calculado al momento y auditoría por eventos

- **Estado:** aceptada
- **Fecha:** 2026-11-28

## Contexto

Docencia necesita ver qué falta (evaluaciones sin cargar o sin conformidad, registros a validar, fichas sin firmar, matrices sin validar) por turno, por programa y por docente, y poder revisar quién hizo cada acción. Los números del tablero tienen que coincidir con los de la tarjeta de inicio, y la auditoría no puede depender de que cada pantalla se acuerde de registrarse.

## Decisión

- **Tablero sin tablas propias:** se calcula en cada consulta (`modules/tablero`) a partir de los datos vivos. Las evaluaciones que corresponden salen de la misma función de dominio que usan la tarjeta de inicio y la pantalla del docente (`evaluacionesQueCorresponden`), con el año que cursaba cada residente en cada turno y su programa responsable. Sin turno elegido, suma todos los turnos abiertos, igual que la tarjeta.
- **Por docente:** lo pendiente de los programas donde es docente. El jefe de residentes suma evaluaciones pero no registros ni matrices, porque no los valida.
- **Auditoría por eventos (Observer):** los services emiten `accion.auditable` y un suscriptor la guarda con usuario, rol activo, IP, acción, entidad, id y detalle. La consulta (`GET /api/auditoria`) es solo lectura, paginada y con filtros por fechas (días de Buenos Aires), usuario (DNI, apellido o nombre), acción y entidad.
- **Historial de la demo:** el seed genera la auditoría de la actividad de prueba (registros, validaciones, evaluaciones, conformidades, matrices validadas, fichas firmadas, inscripciones y constancias) con la fecha en que "ocurrió", para que la consulta tenga contenido.

## Alternativas descartadas

- **Tablas de resumen actualizadas por eventos:** más rápidas con mucho volumen, pero con riesgo de que el contador se desfase de los datos. Con el tamaño de un departamento de docencia (decenas de residentes por programa) el cálculo al momento responde en milisegundos.
- **Triggers de auditoría en PostgreSQL:** registran cambios de filas, pero no el rol con el que se actuó ni las consultas de datos de pacientes, que no modifican nada.

## Consecuencias

- El tablero y la tarjeta de inicio no pueden mostrar números distintos: hay un test de integración que lo comprueba.
- La auditoría crece sin límite; si hiciera falta, se puede archivar por año sin tocar el código que la consulta.
