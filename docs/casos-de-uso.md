# Casos de uso por rol

Un usuario puede tener más de un rol (por ejemplo, un jefe de residentes que también es docente) y elige con cuál trabajar desde el encabezado. Cada rol entra a una pantalla de inicio con tarjetas; las que tienen tareas pendientes muestran un círculo rojo con la cantidad.

```mermaid
flowchart LR
    R(["Residente / fellow"])
    D(["Docente"])
    A(["Admin<br/>(Docencia)"])

    subgraph Sistema
        R1["Cargar registros de procedimientos"]
        R2["Dar conformidad a evaluaciones"]
        R3["Firmar la ficha de privilegios"]
        R4["Registrar actividades académicas"]
        R5["Generar constancias"]
        D1["Validar registros"]
        D2["Cargar y enviar evaluaciones"]
        D3["Validar la matriz de privilegios"]
        A1["Usuarios, programas e inscripciones"]
        A2["Plantillas, turnos y ciclo lectivo"]
        A3["Listados, impresión y exportación"]
        A4["Tablero de seguimiento"]
        A5["Avisos a residentes y docentes"]
    end

    R --- R1 & R2 & R3 & R4 & R5
    D --- D1 & D2 & D3
    A --- A1 & A2 & A3 & A4 & A5
```

## Todos los roles

| Nº    | Caso de uso             | Descripción                                                                                                  |
| ----- | ----------------------- | ------------------------------------------------------------------------------------------------------------ |
| CU-01 | Activar la cuenta       | Desde el enlace del correo, la persona define su contraseña. El enlace es de un solo uso y vence.            |
| CU-02 | Ingresar                | Con el número de documento y la contraseña. Después de varios intentos fallidos se bloquea por unos minutos. |
| CU-03 | Recuperar la contraseña | Recibe un enlace por correo para definir una nueva.                                                          |
| CU-04 | Cambiar de perfil       | Quien tiene dos roles elige con cuál trabajar; el sistema recuerda el último en cualquier dispositivo.       |

## Residente o fellow

| Nº     | Caso de uso                                   | Descripción                                                                                                           | Resultado                              |
| ------ | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| CU-10  | Cargar un registro de procedimientos          | Completa el formulario de su especialidad (la plantilla del programa responsable de su año) para un día o un período. | Queda "A validar por docente".         |
| CU-10b | Descargar un registro o una evaluación en PDF | Desde el listado (botón PDF al lado de Ver) o el detalle. Las evaluaciones, una vez cerradas.                         | El mismo PDF que imprime Docencia.     |
| CU-11  | Editar un registro                            | Mientras no esté validado.                                                                                            | Sigue a validar.                       |
| CU-12  | Consultar programas anteriores                | Elige el programa en el encabezado y ve sus datos en solo lectura.                                                    | —                                      |
| CU-13  | Dar conformidad a una evaluación              | Lee la evaluación enviada, escribe su observación y confirma, de la más vieja a la más nueva.                         | La evaluación queda cerrada.           |
| CU-14  | Firmar la ficha de privilegios                | Lee su ficha del año y acepta los privilegios asignados.                                                              | Queda firmada; puede descargar el PDF. |
| CU-15  | Registrar una actividad académica             | Congresos, ateneos, cursos, clases, trabajos de investigación. Puede corregirla o borrarla.                           | —                                      |
| CU-16  | Generar una constancia de residencia          | De un programa en curso o terminado, al instante.                                                                     | PDF numerado, queda en el historial.   |

## Docente

| Nº    | Caso de uso                      | Descripción                                                                                                                                     | Resultado                                             |
| ----- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| CU-20 | Validar registros                | Ve a los residentes de sus programas con lo que falta validar y valida varios a la vez o de a uno. El jefe de residentes no valida.             | Registros validados; queda en auditoría.              |
| CU-21 | Cargar una evaluación            | Elige el turno y el residente, completa los criterios A–E (puntaje en vivo), fortalezas, debilidades y plan de mejoras. Puede guardar borrador. | —                                                     |
| CU-22 | Enviar una evaluación            | Al enviarla queda bloqueada para el docente.                                                                                                    | El residente recibe un mail para dar su conformidad.  |
| CU-23 | Validar la matriz de privilegios | Revisa la matriz general de su programa, con la referencia de autonomía, y la valida. No la edita: los cambios se piden a Docencia.             | Se generan o actualizan las fichas de los residentes. |

## Admin (Departamento de Docencia)

| Nº    | Caso de uso                              | Descripción                                                                                                                                                                               |
| ----- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CU-30 | Dar de alta un usuario                   | Datos personales, roles, programa que cursa (residentes) o programas donde es docente.                                                                                                    |
| CU-31 | Importar la nómina                       | CSV o pegado desde Excel, con vista previa fila por fila antes de crear.                                                                                                                  |
| CU-32 | Gestionar la trayectoria                 | Agregar un programa nuevo, registrar egresos (de a uno o varios juntos) o bajas, marcar el próximo JR.                                                                                    |
| CU-33 | Gestionar programas                      | Duración, jefe de residentes, programa base del primer año, servicio y denominación para la constancia.                                                                                   |
| CU-34 | Enviar avisos                            | A residentes (activación, evaluaciones, privilegios) y a docentes (evaluaciones sin cargar, registros a validar, privilegios generales sin firmar), como máximo uno por día de cada tipo. |
| CU-35 | Armar plantillas de registro             | Secciones, campos, desplegables, ayuda, campos condicionales, vista previa, duplicado y vinculación con programas.                                                                        |
| CU-36 | Abrir turnos de evaluación               | De a uno, desde el día 1 de su mes; no se cierran.                                                                                                                                        |
| CU-37 | Habilitar la reedición de una evaluación | Solo si está enviada y sin conformidad, con motivo.                                                                                                                                       |
| CU-38 | Listar e imprimir                        | Registros (PDF y CSV), evaluaciones (PDF, de a una o varias; las cerradas quedan marcadas como impresas para el legajo) y actividades académicas (CSV).                                   |
| CU-39 | Emitir constancias y configurarlas       | Texto con variables, firmante, firma, formato de fecha y pie.                                                                                                                             |
| CU-40 | Mantener las matrices de privilegios     | Editor tipo planilla; para corregir una validada se crea una versión nueva. PDF de matrices y fichas, de a una o por programa.                                                            |
| CU-41 | Cargar el próximo ciclo lectivo          | Fechas del ciclo siguiente; ese día todos pasan de año solos.                                                                                                                             |
| CU-42 | Seguir lo pendiente                      | Tablero por turno, programa y docente: evaluaciones sin cargar o sin conformidad, registros a validar, fichas sin firmar y matrices sin validar.                                          |

## Circuitos completos

```mermaid
sequenceDiagram
    actor A as Admin
    actor R as Residente
    actor D as Docente
    A->>R: Alta (o importación) y aviso de activación
    R->>R: Activa la cuenta e ingresa
    R->>D: Carga un registro de procedimientos
    D->>R: Valida el registro
    D->>R: Envía la evaluación del turno (mail)
    R->>D: Da su conformidad (queda cerrada)
    A->>A: Imprime la evaluación y los registros
    R->>R: Genera su constancia en PDF
```

```mermaid
sequenceDiagram
    actor A as Admin
    actor D as Docente
    actor R as Residente
    A->>D: Carga la matriz del programa (borrador)
    D->>A: Valida la matriz
    Note over A,R: Se generan las fichas del año de cada residente
    R->>R: Firma su ficha y descarga el PDF
    A->>D: Corrige la matriz: versión nueva en borrador
    D->>A: Valida la versión nueva
    Note over R: La ficha se actualiza y conserva la firma
```
