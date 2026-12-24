# Funcionalidades por módulo

Detalle de lo que hace cada rol en cada módulo. Los documentos de ejemplo corresponden a las personas ficticias del seed (ver [usuarios demo](instalacion-local.md#usuarios-demo)).

## Importar la nómina de residentes (CSV)

En **Usuarios → Importar CSV**. El archivo usa estas columnas:

`ESPECIALIDAD · CARGO · APELLIDOS Y NOMBRES · DNI · MN · PF · CUIL · FECHA DE NACIMIENTO · CORREO ELECTRÓNICO · TELÉFONO · GÉNERO`

- Se puede guardar desde Excel como CSV (separador ";") o copiar las filas y pegarlas. Hay una plantilla para descargar.
- **CARGO:** R1, R2, R3, R4 o JR en residencias; 1°, 2°, 3° en fellowships.
- **APELLIDOS Y NOMBRES:** "Apellido, Nombre". **GÉNERO:** F o M (define "Dr." o "Dra." en la constancia).
- La especialidad se reconoce por nombre, sin importar mayúsculas ni tildes. Si no coincide, o coincide con más de un programa (por ejemplo, una residencia básica y una postbásica con el mismo nombre), la vista previa pide elegir el programa una sola vez para todas sus filas.
- Las fechas de inicio y de fin se calculan con el cargo y el ciclo lectivo activo.
- Primero se ve una vista previa fila por fila (lista, con error o ya existente) y no se guarda nada hasta confirmar. Se crean solo las filas listas; si un DNI ya existe, no se duplica.
- La importación no envía correos: la activación se manda desde **Avisos**.

## Avisos

En **Avisos**, recordatorios por correo agrupados por destinatario.

Residentes:

- **Activar cuenta:** quienes nunca ingresaron (reciben un enlace nuevo).
- **Evaluaciones:** quienes tienen evaluaciones esperando su conformidad.
- **Privilegios:** quienes tienen la ficha de privilegios sin firmar.

Docentes (los que ya activaron su cuenta):

- **Evaluaciones sin cargar:** de los turnos abiertos, con la cantidad por programa.
- **Registros a validar:** con la cantidad por programa. El JR no lo recibe.
- **Privilegios generales sin firmar:** la matriz de su programa espera su validación. El JR no lo recibe.

Antes de enviar se ve la lista (todos tildados) con un buscador y un filtro por especialidad o programa; el aviso se manda solo a los tildados que se ven con el filtro puesto. Cada persona recibe como máximo un aviso de cada tipo por día, y queda el historial de lo enviado. Desde el **Tablero de seguimiento**, en la vista por docente, el enlace "Recordar" abre el aviso con ese docente ya elegido.

## Registro de procedimientos

- **Residente** (Registro de procedimientos): carga un registro por día o por período (fecha "hasta"), con el formulario de su especialidad. Ve el estado de cada uno ("A validar por docente" o "Validado") y puede editarlo mientras no esté validado. Los programas finalizados se consultan en solo lectura desde el selector de programa.
- **Docente** (Validación de registros): ve a los residentes de sus programas con cuántos registros les falta validar, entra a cada uno y valida varios a la vez o de a uno. No hay rechazo: los registros solo se validan. El jefe de residentes, aunque tenga perfil docente, no valida registros.
- **Admin**: en **Plantillas de registro** arma los formularios sin programar (duplicar, secciones, campos, desplegables, ayuda, campos que aparecen según otro, vista previa y asignación a programas). En **Registros de procedimientos** filtra, ve el detalle e imprime en PDF (uno o varios) o exporta a Excel (CSV).

Para probar el circuito: entrar como Herrera (`90000034`) y cargar un registro → entrar como Sosa (`90000011`) y validarlo → volver como Herrera y ver que quedó validado. El paciente es un dato sensible: no aparece en los listados y su consulta queda auditada ([ADR 0004](adr/0004-datos-de-pacientes.md)).

## Evaluaciones de desempeño

- **Docente** (Evaluaciones): arriba ve si tiene todo cargado o cuántas evaluaciones le faltan y por qué turno empezar. Elige el turno (del más nuevo al más viejo, cada uno con "completo" o cuántas faltan) y ve a los residentes con Nº de documento, puntaje, conformidad (✓/✗) y estado. Los turnos no se cierran: lo adeudado se carga de la más vieja a la más nueva. El formulario tiene un panel por criterio con "Seleccione una respuesta", Fortalezas, Debilidades y Plan de mejoras (obligatorios para enviar) y el puntaje total en vivo. Puede guardar borrador; al enviar la evaluación queda bloqueada para él y el residente recibe un mail. El jefe de residentes evalúa a los de su programa, nunca a sí mismo.
- **Residente** (Evaluaciones de desempeño): ve las evaluaciones enviadas (nunca los borradores) y, en las que esperan su conformidad, escribe su observación obligatoria y confirma, de la más vieja a la más nueva. Ahí la evaluación queda cerrada para siempre.
- **Admin**: en **Turnos de evaluación** abre de a uno los turnos fijos (residencias: febrero, mayo, agosto y noviembre; fellowships: febrero y julio) desde el día 1 de su mes; no se cierran ni se borran. En la demo queda sin abrir el "Turno Julio 2026 - Fellows" para probarlo. Ahí también ve la plantilla vigente. En **Evaluaciones de desempeño** filtra por turno, servicio y estado, ve el detalle, habilita la reedición de una enviada sin conformidad (con motivo, queda en auditoría) e imprime en PDF con formato institucional, de a una o varias juntas. Las **cerradas** que imprime Docencia quedan marcadas como impresas (columna **Impresa** con fecha y hora); el filtro **Sin imprimir** muestra las que faltan para el legajo y "Imprimir las que faltan" las saca todas juntas. Si una hoja se pierde, "Desmarcar" la vuelve a "Sin imprimir". Lo que descarga el residente no la marca.

Para probar el circuito: entrar como Sosa (`90000011`), completar y enviar la evaluación de Herrera del turno de noviembre → entrar como Herrera (`90000034`) y dar la conformidad → entrar como admin y descargar el PDF.

## Actividades académicas y constancias

- **Residente** (Actividades académicas): registra congresos, ateneos, jornadas, cursos, clases y trabajos de investigación con un formulario único. Nadie las valida; las puede corregir o borrar mientras el programa esté en curso. La fecha no puede ser futura ni anterior al inicio del programa.
- **Residente** (Constancias): genera la constancia de residencia de cualquiera de sus programas (en curso o terminado) con un botón y la descarga en PDF al instante, sin aprobación ni vencimiento. Ve el historial de las que se emitieron.
- **Admin**: en **Constancias** busca al residente (DNI, apellido o nombre), la emite y descarga, y consulta todas las emitidas; desde el detalle del usuario hay un acceso directo. En **Actividades académicas** ve las de todos con filtros y exporta a Excel (CSV). Cada módulo tiene su configuración adentro: en Constancias, **Configurar constancia** (texto con variables, jefe/a que firma, ciudad, formato de fecha, pie de página e imagen de la firma, con vista previa en PDF); en Actividades académicas, **Tipos de actividad** (tipos de actividad y de asistencia).

Para probar: entrar como Giménez (`90000036`), que tiene una residencia terminada y otra en curso, y generar las dos constancias ("llevó a cabo" / "se encuentra llevando a cabo").

## Privilegios y ciclo lectivo

- **Residente** (Mis privilegios): ve su ficha del año (la columna de su año de la matriz del programa; en R1 con programa base, la del programa base), firma su conformidad con "Leí y acepto los privilegios asignados para mi año" y después puede descargar el PDF y consulta las fichas anteriores.
- **Docente** (Privilegios): revisa la matriz de su programa y la **valida**; ahí se generan las fichas de sus residentes. No la edita: los cambios se piden a Docencia. El jefe de residentes no valida matrices.
- **Admin** (Privilegios): la matriz general de cada programa (se carga una vez, no depende del ciclo) y las fichas de los residentes por ciclo. Editor tipo planilla (los subgrupos solo se usan en Cirugía General). Para corregir una matriz validada se crea una versión nueva que el docente vuelve a validar; las fichas se actualizan solas y, si ya estaban firmadas, conservan la firma. PDF de la matriz, de cada ficha y de varias juntas (ej. todas las firmadas de una residencia).
- **Admin** (Ciclo lectivo): se cargan las fechas del próximo ciclo (por defecto del 1/9 al 31/8; si el inicio cambia, se edita la fecha). **Ese día todos pasan de año solos** y se generan las fichas del año. Nadie repite de año; el **Próximo JR** se marca desde el detalle del usuario (pasa a jefe de residentes con perfil docente). Los del último año y el JR siguen igual hasta su egreso: **Egresar residentes** registra el de varios juntos.

Para probar: entrar como Herrera (`90000034`) y firmar la ficha → entrar como Varela (`90000013`) y validar la matriz de Oftalmología (se genera la ficha de Fernández, `90000035`) → como admin, ver las fichas en Privilegios y las fechas del ciclo 2027-2028 en Ciclo lectivo.

## Tablero de seguimiento

- **Tablero de seguimiento** (admin): agrupado en evaluaciones de desempeño (sin cargar, docente cargó evaluación, cerradas), registros a validar y privilegios (fichas sin firmar, privilegios generales sin firmar), con un sombreado por grupo en las tarjetas y en la grilla. Se ve el total, el detalle **por programa** (con sus docentes) y **por docente**. Sin turno elegido suma todos los turnos abiertos, con los mismos números que la tarjeta de inicio; se puede elegir un turno. Todo se cuenta en el programa responsable (un R1 de Cardiología suma en Clínica Médica).
- **Auditoría:** el sistema registra quién hizo qué y cuándo (ingresos, altas, validaciones, envíos, conformidades, firmas, constancias, cambios de ciclo y consultas de datos de pacientes). No tiene pantalla: se consulta en la API (`GET /api/auditoria`, ver Swagger). El seed carga el historial de la actividad de prueba.

## Correos en la demo

Sin servidor de correo, los mails de activación y de recuperación de contraseña se imprimen en la **consola del backend** (la ventana donde corre `npm run dev`), con el enlace listo para copiar y abrir. También quedan guardados en la tabla `correo_enviado`.

Para enviarlos de verdad, configurar `MAIL_TRANSPORTE="SMTP"` y los datos `SMTP_*` en `backend/.env`.

Circuito de alta para mostrar: entrar como admin → Usuarios → Nuevo usuario o Importar CSV → Avisos → Activar cuenta → copiar el enlace de la consola del backend → abrirlo en otra ventana o en el celular → definir la contraseña → ingresar con el DNI.
