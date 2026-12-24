# Diagramas de estados

Las transiciones de registros y evaluaciones están centralizadas con el patrón _State_ (`registros/dominio/estado-registro.ts` y `evaluaciones/dominio/estado-evaluacion.ts`): cualquier otra transición responde 422 con un mensaje claro.

## Registro de procedimientos

No hay rechazo: los registros solo se validan.

```mermaid
stateDiagram-v2
    [*] --> PENDIENTE: el residente lo carga
    PENDIENTE --> PENDIENTE: el residente lo edita
    PENDIENTE --> VALIDADO: un docente del programa responsable lo valida
    VALIDADO --> [*]
    note right of PENDIENTE: En pantalla, "A validar por docente".<br/>El jefe de residentes no valida.
    note right of VALIDADO: No se modifica más.
```

## Evaluación de desempeño

```mermaid
stateDiagram-v2
    [*] --> NO_CARGADA: el turno abre para el residente
    NO_CARGADA --> NO_CARGADA: el docente guarda un borrador
    NO_CARGADA --> DOCENTE_CARGO_EVALUACION: el docente la envía (mail al residente)
    DOCENTE_CARGO_EVALUACION --> NO_CARGADA: Docencia habilita la reedición (con motivo)
    DOCENTE_CARGO_EVALUACION --> EVALUACION_CERRADA: el residente da su conformidad
    EVALUACION_CERRADA --> [*]
    note right of EVALUACION_CERRADA: Nadie la reabre.
```

- Los borradores no los ve el residente.
- Una evaluación por residente y turno; los turnos no se cierran, y lo adeudado se carga de la más vieja a la más nueva.

## Matriz de privilegios generales

Una matriz por programa, con versiones; no depende del ciclo lectivo.

```mermaid
stateDiagram-v2
    [*] --> BORRADOR: Docencia la carga
    BORRADOR --> BORRADOR: Docencia la edita
    BORRADOR --> VALIDADA: el docente del programa la valida (se generan o actualizan las fichas)
    VALIDADA --> NuevaVersion: Docencia necesita corregirla
    state NuevaVersion {
        [*] --> BORRADOR_v2: copia en borrador
        BORRADOR_v2 --> VALIDADA_v2: el docente la vuelve a validar
    }
    note right of VALIDADA: No se edita. Sigue vigente hasta que se valida la versión nueva.
```

## Ficha de privilegios del residente

Una por inscripción, año cursado y ciclo lectivo. Es una copia fija de la columna de su año en la matriz validada.

```mermaid
stateDiagram-v2
    [*] --> PENDIENTE_FIRMA: se genera (matriz validada, inicio de ciclo, alta o cambio de año)
    PENDIENTE_FIRMA --> FIRMADA: el residente acepta "Leí y acepto los privilegios asignados para mi año"
    PENDIENTE_FIRMA --> REEMPLAZADA: se valida una versión nueva de la matriz
    FIRMADA --> REEMPLAZADA: se valida una versión nueva de la matriz
    REEMPLAZADA --> [*]
    note right of FIRMADA: El PDF se descarga recién acá.
    note left of REEMPLAZADA: La ficha nueva conserva la firma si la anterior estaba firmada.
```

## Ciclo lectivo

```mermaid
stateDiagram-v2
    [*] --> EN_PREPARACION: Docencia carga las fechas del próximo ciclo
    EN_PREPARACION --> EN_PREPARACION: se corrigen las fechas (MSAL)
    EN_PREPARACION --> ACTIVO: llega la fecha de inicio (revisión automática cada hora)
    ACTIVO --> CERRADO: empieza el ciclo siguiente
    CERRADO --> [*]
```

Al activarse un ciclo, en una sola transacción: todos pasan de año, el "Próximo JR" pasa a jefe de residentes y el último año y el JR siguen igual hasta su egreso. Después se generan las fichas de privilegios del año.

## Inscripción (residente en un programa)

```mermaid
stateDiagram-v2
    [*] --> ACTIVA: alta del residente o nuevo programa
    ACTIVA --> ACTIVA: cambio de año automático al iniciar el ciclo
    ACTIVA --> EGRESADO: Docencia registra el egreso (de a uno o varios juntos)
    ACTIVA --> BAJA: Docencia da de baja (con motivo)
    EGRESADO --> [*]
    BAJA --> [*]
```

Un residente tiene una sola inscripción activa. Después de una básica puede seguir una postbásica o un fellowship, que es una inscripción nueva.
