# Modelo de datos

El esquema completo está en [`backend/prisma/schema.prisma`](../backend/prisma/schema.prisma). Los diagramas muestran las tablas principales y sus relaciones, agrupadas por área; se omiten columnas de control (`creadoEn`, `actualizadoEn`).

## Usuarios, programas e inscripciones

```mermaid
erDiagram
    USUARIO ||--o{ USUARIO_ROL : tiene
    USUARIO ||--o{ PROGRAMA_DOCENTE : "es docente en"
    PROGRAMA ||--o{ PROGRAMA_DOCENTE : tiene
    USUARIO ||--o{ INSCRIPCION : cursa
    PROGRAMA ||--o{ INSCRIPCION : recibe
    PROGRAMA |o--o{ PROGRAMA : "programa base de"
    CICLO_LECTIVO |o--o{ INSCRIPCION : "ciclo de ingreso"
    USUARIO ||--o{ TOKEN_ACCESO : "activación / recuperación"

    USUARIO {
        int id PK
        string numeroDocumento UK "usuario de ingreso"
        string apellidos
        string nombres
        string tratamiento "Dr. Dra. Lic. Bq."
        string matriculaNacional
        string numeroProfesional "PF"
        boolean activo
        string passwordHash "null hasta activar"
        Rol ultimoRolActivo
    }
    USUARIO_ROL {
        int usuarioId FK
        Rol rol "ADMIN DOCENTE RESIDENTE"
        boolean esPrincipal
    }
    PROGRAMA {
        int id PK
        string nombre
        TipoPrograma tipo "básica, postbásica, fellowship"
        int duracionAnios
        boolean tieneJefeResidentes
        int programaBaseId FK "ej. Cardiología -> Clínica Médica"
        int aniosEnProgramaBase
        int plantillaRegistroId FK
    }
    INSCRIPCION {
        int id PK
        int residenteId FK
        int programaId FK
        string anioActual "1..n o JR"
        date fechaInicio
        date fechaFinPrevista
        date fechaFinReal
        EstadoInscripcion estado "ACTIVA EGRESADO BAJA"
        boolean proximoJR
    }
    CICLO_LECTIVO {
        int id PK
        string nombre "2026-2027"
        date fechaInicio
        date fechaFin
        EstadoCiclo estado "EN_PREPARACION ACTIVO CERRADO"
    }
```

Reglas que garantiza la base: un solo rol principal por usuario, una sola inscripción **activa** por residente y un solo ciclo **activo** (índices únicos parciales).

## Registro de procedimientos

```mermaid
erDiagram
    PLANTILLA_REGISTRO ||--o{ SECCION_REGISTRO : tiene
    SECCION_REGISTRO ||--o{ CAMPO_REGISTRO : tiene
    CAMPO_REGISTRO |o--o{ CAMPO_REGISTRO : "se muestra según"
    PLANTILLA_REGISTRO |o--o{ PROGRAMA : "la usan"
    INSCRIPCION ||--o{ REGISTRO_PROCEDIMIENTO : tiene
    PLANTILLA_REGISTRO ||--o{ REGISTRO_PROCEDIMIENTO : "se cargó con"
    REGISTRO_PROCEDIMIENTO ||--o{ VALOR_REGISTRO : guarda
    CAMPO_REGISTRO ||--o{ VALOR_REGISTRO : "valor de"

    CAMPO_REGISTRO {
        int id PK
        string clave
        string etiqueta
        TipoCampo tipo "NUMERO TEXTO TEXTO_LARGO DESPLEGABLE SI_NO"
        boolean obligatorio
        boolean sensible "datos del paciente"
        boolean esProcedimiento
        json opciones
        boolean activo "versionado"
        int condicionCampoId FK
        string_array condicionValores
    }
    REGISTRO_PROCEDIMIENTO {
        int id PK
        int residenteId FK
        int numero "correlativo por residente"
        int programaResponsableId FK "foto del momento"
        string anioCursado
        date fechaDesde
        date fechaHasta
        EstadoRegistro estado "PENDIENTE VALIDADO"
        int revisadoPorId FK
    }
    VALOR_REGISTRO {
        int registroId FK
        int campoId FK
        string valor
    }
```

El formulario es dinámico: los campos son filas de `campo_registro` y los valores, filas de `valor_registro` ([ADR 0002](adr/0002-formulario-dinamico.md)). Un campo que ya tiene valores no se borra: se desactiva.

## Evaluaciones de desempeño

```mermaid
erDiagram
    PLANTILLA_EVALUACION ||--o{ CRITERIO_EVALUACION : tiene
    CRITERIO_EVALUACION ||--o{ OPCION_CRITERIO : "A a E"
    PERIODO_EVALUACION ||--o{ EVALUACION : agrupa
    INSCRIPCION ||--o{ EVALUACION : recibe
    EVALUACION ||--o{ RESPUESTA_CRITERIO : tiene
    EVALUACION ||--o{ REAPERTURA_EVALUACION : historial

    PERIODO_EVALUACION {
        int id PK
        string nombre "Turno Noviembre 2026 - Residentes"
        AlcanceTurno alcance "RESIDENCIAS FELLOWSHIPS"
        int mes
        date fechaInicio
    }
    EVALUACION {
        int id PK
        int inscripcionId FK
        int periodoId FK
        int programaResponsableId FK
        int evaluadorId FK
        string anioCursado
        int puntajeTotal "máx. 40"
        string observacionResidente "conformidad"
        EstadoEvaluacion estado
        datetime fechaEnvio
        datetime fechaConformidad
    }
```

Una sola evaluación por inscripción y turno (`@@unique([inscripcionId, periodoId])`).

## Privilegios

```mermaid
erDiagram
    PROGRAMA ||--o{ MATRIZ_PRIVILEGIOS : "versiones"
    MATRIZ_PRIVILEGIOS ||--o{ SECCION_PRIVILEGIOS : tiene
    SECCION_PRIVILEGIOS ||--o{ PRIVILEGIO : tiene
    PRIVILEGIO ||--o{ NIVEL_PRIVILEGIO : "un nivel por año"
    INSCRIPCION ||--o{ FICHA_PRIVILEGIOS : "una por ciclo"
    CICLO_LECTIVO ||--o{ FICHA_PRIVILEGIOS : agrupa
    MATRIZ_PRIVILEGIOS ||--o{ FICHA_PRIVILEGIOS : origen
    FICHA_PRIVILEGIOS ||--o{ ITEM_FICHA_PRIVILEGIOS : "copia fija"
    FICHA_PRIVILEGIOS |o--o| FICHA_PRIVILEGIOS : reemplaza

    MATRIZ_PRIVILEGIOS {
        int id PK
        int programaId FK
        int version
        EstadoMatriz estado "BORRADOR VALIDADA"
        string_array anios "columnas"
        int validadaPorId FK
    }
    NIVEL_PRIVILEGIO {
        int privilegioId FK
        string anio "1..n o JR"
        string valor "1 a 4, rango o -"
    }
    FICHA_PRIVILEGIOS {
        int id PK
        int inscripcionId FK
        int cicloId FK
        string anioCursado
        int version
        EstadoFicha estado
        datetime fechaFirma
    }
    ITEM_FICHA_PRIVILEGIOS {
        string seccion
        string texto
        string nivel
        string nivelGeneral
    }
```

## Constancias, avisos y auditoría

```mermaid
erDiagram
    INSCRIPCION ||--o{ CONSTANCIA : "se emite de"
    INSCRIPCION ||--o{ ACTIVIDAD_ACADEMICA : registra
    TIPO_ACTIVIDAD ||--o{ ACTIVIDAD_ACADEMICA : clasifica
    TIPO_ASISTENCIA ||--o{ ACTIVIDAD_ACADEMICA : clasifica
    USUARIO ||--o{ AVISO : recibe
    USUARIO |o--o{ AUDITORIA : "hizo"
    USUARIO |o--o{ CORREO_ENVIADO : destinatario

    CONSTANCIA {
        int id PK
        int numero "correlativo por residente"
        string contenido "texto final (foto fija)"
        string firmante
        string cargoFirmante
        datetime fechaEmision
    }
    AUDITORIA {
        bigint id PK
        int usuarioId FK
        Rol rolActivo
        string accion "LOGIN, REGISTRO_VALIDADO, FICHA_FIRMADA..."
        string entidad
        string entidadId
        json detalle
        string ip
        datetime fecha
    }
    CONFIGURACION_INSTITUCIONAL {
        int id PK "siempre 1"
        string nombreJefeDocencia
        string plantillaConstancia "texto con variables"
        FormatoFecha formatoFechaConstancia
    }
```
