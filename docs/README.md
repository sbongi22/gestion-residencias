# Documentación

| Documento                                 | Contenido                                                                        |
| ----------------------------------------- | -------------------------------------------------------------------------------- |
| [Arquitectura](arquitectura.md)           | Vista general, capas del backend, módulos, patrones y frontend                   |
| [Modelo de datos](modelo-de-datos.md)     | Diagramas entidad-relación por área                                              |
| [Estados](estados.md)                     | Registro, evaluación, matriz y ficha de privilegios, ciclo lectivo e inscripción |
| [Casos de uso](casos-de-uso.md)           | Qué hace cada rol y los circuitos completos                                      |
| [Funcionalidades](funcionalidades.md)     | Detalle de cada módulo por rol                                                   |
| [Instalación local](instalacion-local.md) | Requisitos, instalación, comandos y problemas frecuentes                         |
| [Deploy](deploy.md)                       | Publicar la demo en Render + Neon                                                |
| [Guía de la demo](../GUIA_DEMO.md)        | Recorrido sugerido para presentar el sistema                                     |
| API                                       | Swagger UI en http://localhost:3000/api/docs con el sistema levantado            |

## Decisiones de arquitectura (ADR)

| Nº   | Decisión                                                                                | Fase |
| ---- | --------------------------------------------------------------------------------------- | ---- |
| 0001 | [PostgreSQL como base de datos](adr/0001-postgresql.md)                                 | 0    |
| 0002 | [Formulario dinámico con tablas de valores](adr/0002-formulario-dinamico.md)            | 0    |
| 0003 | [Autenticación con JWT y rol activo](adr/0003-autenticacion-jwt.md)                     | 1    |
| 0004 | [Datos de pacientes en el registro (Ley 25.326)](adr/0004-datos-de-pacientes.md)        | 2    |
| 0005 | [Generación de PDF en el backend](adr/0005-pdf-en-backend.md)                           | 2    |
| 0006 | [Tablero calculado al momento y auditoría por eventos](adr/0006-tablero-y-auditoria.md) | 6    |

## Decisiones de modelado de la Fase 0

- **Año de cursada como texto** (`"1"`…`"n"` o `"JR"`), igual que en `privilegios.json`. El JR es un año más después del último, solo en los programas que lo tienen (`tieneJefeResidentes`).
- **Programa responsable**: se calcula en un único lugar (`shared/domain/programa-responsable.ts`). Cada registro y cada evaluación guardan qué programa era responsable en ese momento, para que el historial no cambie cuando el residente pasa de año.
- **Copias fijas**: la constancia guarda su texto final y la ficha de privilegios guarda sus ítems, sin depender de cambios posteriores en la plantilla o en la matriz.
- **Numeración por residente**: el "Registro Nº" y el número de constancia son correlativos por residente (1, 2, 3…), con restricción única `(residenteId, numero)`.
- **Corrección de datos de origen**: si `privilegios.json` trae un valor fuera de escala, el seed lo corrige según la lista `CORRECCIONES` y lo deja registrado en las notas de importación de la matriz.

## Decisiones de la Fase 1

- **Capas y dependencias:** cada módulo tiene `routes → controller → service → repository`. Los services reciben sus repositorios por constructor y no conocen Prisma, por eso se prueban con repositorios simulados. La composición de todo se hace en un solo lugar (`src/app.ts`).
- **Strategy para el correo:** `MailSender` con dos implementaciones, `DemoMailSender` (base y consola) y `SmtpMailSender` (nodemailer). Se elige con `MAIL_TRANSPORTE`.
- **Observer para la auditoría:** los services emiten `accion.auditable` y un suscriptor la guarda. Las inscripciones emiten además `inscripcion.creada` e `inscripcion.anioCambiado`, que en la Fase 5 van a generar las fichas de privilegios.
- **Alta de residentes con su programa:** el usuario y su primera inscripción se crean en una sola operación; si el programa o el año no son válidos, no se crea nada. Los programas siguientes (postbásica, fellowship) se agregan desde el detalle del usuario, que es también donde se registra el egreso o la baja.
- **Sin cambio de año individual:** la promoción de año es automática para todos al iniciar el ciclo lectivo (Fase 5).
- **Último perfil elegido en la base** (`Usuario.ultimoRolActivo`), no en el navegador, para que se recuerde en cualquier dispositivo.
- **Importación de la nómina:** el archivo se analiza en el servidor (vista previa sin guardar) y se vuelve a analizar al confirmar, así nunca se confía en lo que manda el navegador. Las filas listas se crean en una sola transacción. La lectura del CSV y las reglas de cada columna son funciones puras (`modules/importacion/nomina.ts`), probadas por separado.
- **Strategy para los avisos:** cada tipo (activación, evaluaciones, privilegios) es una estrategia que sabe a quién le corresponde y qué correo mandar; el service común controla el "un aviso por día" y el historial.
- **Tests de integración contra PostgreSQL real**, en una base `residencias_test` que se prepara sola (crear, migrar, sembrar) antes de cada corrida.

## Decisiones de la Fase 2

- **Solo validación, sin rechazo:** un registro está "a validar por docente" (`PENDIENTE`) o validado. Mientras no está validado, el residente lo puede editar; validado, no se modifica más. Las transiciones están en un solo archivo (patrón _State_, `modules/registros/dominio/estado-registro.ts`). La migración `registros_sin_rechazo` pasó a "a validar" los rechazados que hubiera y quitó el motivo de rechazo.
- **El jefe de residentes no valida registros:** tiene perfil docente (para las evaluaciones), pero la bandeja de validación le responde 403, no se le cuentan registros pendientes y no ve esa tarjeta. Se reconoce porque, además de docente, cursa un programa.
- **Strategy para los tipos de campo:** número, texto, texto largo, desplegable y sí/no saben normalizar, validar y mostrar su valor (`dominio/tipos-campo.ts`). El motor del formulario (visibilidad condicional encadenada, obligatorios y "al menos un procedimiento") es una función pura probada por separado; el frontend repite la regla de visibilidad solo para mostrar u ocultar campos al instante.
- **Plantilla del programa responsable:** el residente carga con la plantilla del programa que responde por él ese año (un R1 de Cardiología usa la de Clínica Médica y lo validan sus docentes). Cada registro guarda la plantilla y el programa responsable con que se cargó.
- **Período:** la fecha "hasta" es opcional; sin ella, el registro es de un día. Las fechas no pueden ser futuras y tienen que caer dentro de la inscripción.
- **Bandeja docente:** muestra a los residentes que hoy responden a sus programas y a quien tenga algo a validar en ellos, con una sola columna de contador: "Falta validar". "Validar seleccionados" es todo o nada, y si otro docente validó un registro en el medio se avisa con un conflicto.
- **Versionado de plantillas:** quitar un campo que ya tiene registros lo desactiva (sigue en los registros viejos, en pantalla y en el PDF); su tipo no se puede cambiar. Los campos sin registros se borran.
- **Plantillas sin "estilo":** la forma de mostrar un registro sale de los campos y no de un tipo de plantilla. Una sección con varios campos numéricos (y a lo sumo textos largos, como Observaciones) se dibuja en dos columnas; las cantidades en cero o vacías no aparecen en el detalle ni en el PDF. Toda plantilla nueva arranca con un procedimiento de texto. Duplicar una plantilla copia también su descripción, sin dejar marca de que es una copia. Migración `plantilla_sin_estilo`.
- **Paciente sin avisos:** el residente y el docente ya no ven la leyenda "dato sensible" en el campo Paciente; la protección no cambia (no va al resumen ni al CSV, sale en el PDF masivo solo si se pide, y su consulta queda auditada). La marca se configura en el editor de plantillas. Migración `paciente_sin_aviso` para la ayuda del campo.
- **Listados sin columna "Detalle":** las tablas de registros (residente, docente y admin) muestran número, fecha y estado; el contenido se ve con "Ver". Se quitó la marca "Columna en listados" de los campos (migración `campo_sin_columna_listado`). El CSV lleva todos los datos cargados, sin los del paciente.
- **Observer:** cada validación emite `registro.validado` (y queda en auditoría). No se manda mail al residente para no saturar la casilla.
- **Impresión solo para Docencia:** el docente no imprime; los listados, el PDF y la exportación CSV están en el perfil admin.

## Decisiones de la Fase 3

- **State para las evaluaciones:** `NO_CARGADA` → `DOCENTE_CARGO_EVALUACION` (el docente la envía completa) → `EVALUACION_CERRADA` (el residente da conformidad). Solo Docencia puede volver una enviada a `NO_CARGADA`, con motivo (`ReaperturaEvaluacion` + auditoría); una cerrada no se reabre nunca. Las transiciones están en `modules/evaluaciones/dominio/estado-evaluacion.ts`.
- **Puntaje en el backend:** la pantalla suma en vivo, pero lo que se guarda lo calcula `dominio/puntaje.ts` (A=1 … E=5 en los criterios 1 a 8; 9 y 9.1 no suman). Cualquier puntaje que mande el cliente se ignora.
- **Turnos fijos que no se cierran:** residencias en febrero, mayo, agosto y noviembre; fellowships en febrero y julio, con el nombre de siempre ("Turno Noviembre 2026 - Residentes"). Docencia los abre de a uno (solo los fijos y desde el día 1 de su mes) y quedan abiertos siempre, porque hay docentes que cargan con mucho atraso; no se editan ni se borran (migración `turnos_fijos`).
- **A quién evalúa cada docente:** por cada turno ya iniciado, las inscripciones activas o egresadas (hasta su egreso) de ese tipo de programa, con el año que cursaban en ese turno (el año actual menos los ciclos lectivos que empezaron después) y el programa responsable de ese momento (`shared/domain/turnos.ts`, la misma regla que usan los contadores del inicio).
- **Orden de carga:** de cada residente, el docente carga primero la evaluación más vieja que falta; las siguientes quedan bloqueadas hasta enviarla. El residente da su conformidad en el mismo orden.
- **Qué falta cargar:** el docente ve arriba cuántas evaluaciones le faltan en total y por qué turno empezar, y cada turno del desplegable (del más nuevo al más viejo) dice "completo" o cuántas faltan.
- **Textos obligatorios:** para enviar, además de los 10 criterios, hay que completar Fortalezas, Debilidades y Plan de mejoras.
- **Concurrencia:** si dos docentes del programa trabajan sobre la misma evaluación, el guardado solo se aplica mientras siga sin enviar; si otro la envió, se avisa con un conflicto.
- **Impresión:** el PDF (PDFKit, como el registro) sale con los datos y el puntaje arriba, una tabla con la opción elegida en cada criterio, la devolución y las firmas (con la del Jefe/a de Docencia). Como el docente no imprime, la impresión está en el perfil admin.
- **Observer:** al enviar, el residente recibe un mail para leerla y dar conformidad.

## Decisiones de la Fase 4

- **Constancias al instante:** se emiten sin aprobación ni vencimiento, de un programa en curso ("se encuentra llevando a cabo", hasta el fin previsto) o terminado ("llevó a cabo", hasta la fecha real de egreso). De un programa dado de baja no se emiten. Se numeran por residente (max + 1 con el residente bloqueado, como los registros).
- **Foto fija:** cada constancia guarda el texto ya armado y el firmante y su cargo de ese momento (migración `constancia_firmante`), así se re-imprime igual aunque después cambie la plantilla o el jefe/a. La imagen de la firma es la vigente.
- **Plantilla editable:** el texto vive en `ConfiguracionInstitucional` con variables (`{apellidos}`, `{verbo}`, `{denominacion}`…). Al guardar se rechazan las variables que no existen, y hay vista previa en PDF con datos de ejemplo antes de guardar. La denominación se edita en cada programa.
- **Firma:** se sube como PNG o JPG de hasta 500 KB (se verifica que el archivo sea realmente una imagen) y se guarda en `backend/assets/subidos/`, fuera del repositorio. Los logos quedan fijos.
- **Actividades sin validación:** el residente las registra, corrige o borra mientras el programa esté en curso; las de programas terminados son de solo lectura. Altas, cambios y bajas quedan en la auditoría.
- **Catálogos administrables:** los tipos de actividad y de asistencia se agregan, renombran o desactivan (no se borran, porque hay actividades que los usan). Hay un solo valor de asistencia por defecto ("No aplica"), que no se puede desactivar.
- **Quién ve qué:** el docente no ve actividades ni constancias (el docente nunca imprime). Docencia tiene el listado de actividades con exportación CSV y el historial de constancias.

## Decisiones de la Fase 5

- **Quién hace qué:** Docencia carga y edita las matrices; el docente del programa solo las **valida** (el jefe de residentes no). El docente no ve las fichas de los residentes. No hay fichas personalizadas por residente.
- **La matriz general no depende del ciclo lectivo:** una por programa, con versiones (migración `matriz_sin_ciclo`). La validada no se edita: se crea una versión nueva en borrador que el docente vuelve a validar. Al validarla, las fichas del ciclo se actualizan solas con los cambios marcados; si el residente ya había firmado, la ficha nueva **conserva esa firma** y la anterior queda "reemplazada".
- **Fichas por año cursado:** se copian de la columna del año al validar la matriz, al empezar cada ciclo, o al dar de alta una inscripción o cambiarle el año (Observer sobre `inscripcion.creada` / `inscripcion.anioCambiado`). En R1 con programa base se usa la matriz del programa base. Lo que no aplica en ese año no aparece.
- **Subgrupos:** subtítulos opcionales dentro de una sección (pensados para Cirugía General). El editor muestra la columna si la matriz los usa.
- **Firma:** checkbox obligatorio (sin comentario); queda la fecha y hora y la auditoría (`FICHA_FIRMADA`). El residente descarga el PDF recién después de firmar.
- **PDF en lote:** al bajar varias fichas o evaluaciones juntas, cada una lleva su propia numeración de páginas.
- **Ciclo lectivo automático:** Docencia solo carga las fechas del próximo ciclo; el ciclo actual termina el día anterior. El servidor revisa al arrancar y cada hora: cuando llega la fecha, en una transacción cierra el ciclo, activa el nuevo, pasa a todos de año (nadie repite), el del último año y el JR siguen igual hasta el egreso y el "Próximo JR" pasa a JR (un año más de fin previsto y rol Docente en su programa). Después se generan las fichas del año con las matrices validadas. Los ingresantes ya cargados para el ciclo nuevo no se tocan.
- **Egreso de varios:** se validan todos antes de egresar a ninguno (todo o nada), con la misma fecha.
- **PDF:** matriz con la escala de niveles y una tabla por sección; ficha con los datos del residente y su nivel en cada privilegio; las fichas de un programa se pueden bajar juntas, filtradas por estado.
- **Estilo común de los PDF** (`shared/pdf/estilo-pdf.ts`): todos los documentos comparten encabezado con logo y título, tarjeta de datos, tablas con cabecera de color y filas alternadas, niveles de autonomía como etiquetas de color, firmas y pie con "Página X de Y" (contado dentro de cada documento cuando se bajan varios juntos).

## Usuarios y programas

- **Tratamiento:** se elige de una lista fija (Dr., Dra., Lic., Bq.) porque sale en la constancia ("la Lic.", "la Bq."). Se sugiere según el programa (Bioquímica → Bq.; Enfermería → Lic.; el resto Dr./Dra. por género), también al importar la nómina.
- **Plantilla de registro:** se vincula a los programas solo desde "Plantillas de registro"; el formulario del programa ya no la tiene.

- **Docentes:** los programas donde alguien es docente se eligen solo en el alta o la edición del usuario ("Programas donde es docente"). El programa muestra la lista, pero no la modifica. Si se le quita el rol Docente, deja de ser docente de todos sus programas.
- **PF:** es el número de profesional interno de la institución, no una matrícula (columna `numeroProfesional`, migración `numero_profesional`).
- **Listado de usuarios:** muestra el rol (Residente, Docente, Admin o varios, como el jefe de residentes).

## Definiciones para la Fase 5 (privilegios)

- **El docente no carga ni modifica privilegios:** las matrices las arma el programa desde que se creó la residencia o el fellowship, y Docencia las sube y las mantiene. El docente solo **valida** la matriz de su programa.
- **Cambios:** si un programa quiere modificar algo, se lo pide a un administrador, que edita la matriz.
- **Sin re-firma:** el residente firma su ficha una vez por año. Un cambio posterior hecho por Docencia no le pide volver a firmar (los privilegios casi no cambian).
- **Egreso manual:** iniciar un ciclo lectivo no egresa a nadie. Los del último año quedan hasta que Docencia registra el egreso, de a uno (detalle del usuario) o desde una pantalla para egresar a varios juntos.
- **Jefe de residentes en dos pasos:** cerca del fin del ciclo se marca al R del último año como "Próximo JR" desde su detalle (no cambia nada todavía). Al iniciar el ciclo nuevo, el asistente lo pasa a JR en la misma inscripción (fin previsto + 1 año) y le agrega el rol Docente en su programa. Al terminar el año de JR, el egreso es manual.
- **Sin fichas personalizadas por residente:** se quitó del seed la ficha "versión modificada por el docente" y el texto correspondiente en Avisos.

## Decisiones de la Fase 6

- **Tablero de seguimiento:** se calcula al momento con las mismas reglas que la tarjeta de inicio ([ADR 0006](adr/0006-tablero-y-auditoria.md)). Sin turno elegido suma todos los turnos abiertos; con un turno, los programas del otro tipo (residencias o fellowships) muestran "No se evalúa en este turno". "Solo con pendientes" no cuenta como pendiente a los programas sin matriz, porque varios fellowships no tienen documento de privilegios.
- **Auditoría:** consulta paginada (25 por página) del más nuevo al más viejo, con filtros por fechas, usuario, acción y entidad. No tiene pantalla; la API (`GET /api/auditoria`) y el registro de cada acción siguen.
- **Tablero:** las tarjetas y la grilla se agrupan con un sombreado: evaluaciones de desempeño (sin cargar, docente cargó evaluación, cerradas) y privilegios (fichas sin firmar, privilegios generales sin firmar). El desplegable de turnos marca el turno elegido.
- **PDF del residente:** descarga sus registros (cualquier estado) y sus evaluaciones cerradas, con el botón PDF al lado de "Ver" y en el detalle; es el mismo documento que imprime Docencia.
- **Historial en la demo:** el seed genera la auditoría de su actividad de prueba con las fechas en que ocurrió.
- **Revisión mobile:** se recorrieron todas las pantallas de los tres roles a 360, 768, 1024 y 1280 px sin desbordes. La matriz de privilegios entra completa en el celular (letra y celdas más chicas) y las tablas usan celdas más compactas entre 768 y 1199 px.
- **Avisos a docentes:** tres tipos nuevos (evaluaciones sin cargar, registros a validar, privilegios generales sin firmar) que salen del mismo cálculo del tablero; el JR solo recibe el de evaluaciones. Una sola clase `AvisoDocente` con una configuración por tipo (Strategy). "Recordar" en el tablero abre Avisos con ese docente elegido.
- **Evaluaciones impresas:** `Evaluacion.fechaImpresion` se completa la primera vez que Docencia imprime una **cerrada** (individual o en tanda); volver a imprimirla conserva la fecha, la descarga del residente no la marca y "Desmarcar" la deja en nulo (queda en auditoría). Filtro `impresion=NO` = cerradas sin imprimir. Migración `avisos_docentes_impresion`; el seed deja impresas las de febrero y mayo.
- **Codespaces:** `.devcontainer/` con una sola máquina Debian (imagen `devcontainers/base:bookworm`), Node.js 24 por la feature oficial y PostgreSQL instalado con apt por `preparar.sh`, que además arma `backend/.env` con la dirección pública del puerto 4200 y corre `npm run setup`; `iniciar-base.sh` prende PostgreSQL en cada arranque. Angular acepta los hosts `*.app.github.dev` y `*..com`.
- **Administrativos sin tratamiento:** solo residentes y docentes llevan Dr./Dra./Lic./Bq.; un usuario solo Admin se guarda sin tratamiento y se muestra con su nombre. Migración `admin_sin_tratamiento`.
- **Fecha y hora:** en todas las pantallas, formato de 24 horas ("16/09/2026 16:00").
- **Versión en `/api/salud`:** se lee de `backend/package.json`.
