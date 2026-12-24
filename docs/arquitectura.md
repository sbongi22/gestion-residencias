# Arquitectura

El sistema es un monorepo con dos aplicaciones: una SPA en Angular y una API REST en Express, sobre una base PostgreSQL. En desarrollo se levantan juntas con `npm run dev`; en producción (la demo publicada) la API sirve también el frontend compilado, así que es un solo servicio.

## Vista general

```mermaid
flowchart LR
    subgraph Cliente["Navegador (PC o celular)"]
        SPA["Angular 22<br/>componentes standalone + signals"]
    end
    subgraph Servidor["Servidor"]
        API["API Express 5 + TypeScript<br/>/api"]
        PDF["PDFKit<br/>(constancias, evaluaciones,<br/>registros, privilegios)"]
        MAIL["Correo<br/>Demo (consola) o SMTP"]
        DB[("PostgreSQL 16<br/>Prisma 7")]
    end
    SPA -- "HTTP JSON + JWT<br/>cabecera X-Rol-Activo" --> API
    API --> DB
    API --> PDF
    API --> MAIL
```

- El navegador habla siempre con un solo origen: en desarrollo, el proxy de Angular reenvía `/api` al backend; en producción, Express sirve el build de Angular y responde `index.html` en las rutas del frontend.
- La sesión es un JWT. El perfil con el que se trabaja viaja en la cabecera `X-Rol-Activo` y el backend comprueba que el usuario lo tenga ([ADR 0003](adr/0003-autenticacion-jwt.md)).
- Los PDF se generan en el backend ([ADR 0005](adr/0005-pdf-en-backend.md)): el residente descarga siempre el mismo documento que imprime Docencia.

## Backend en capas

Cada módulo de `backend/src/modules` sigue el mismo recorrido. Las reglas de negocio puras (sin base de datos) están en `shared/domain` y en las carpetas `dominio/` de cada módulo.

```mermaid
flowchart TB
    R["routes<br/>(Express Router)"] --> C["controller<br/>valida la entrada con zod"]
    C --> S["service<br/>reglas de negocio, permisos por programa"]
    S --> D["dominio<br/>funciones puras, State, Strategy"]
    S --> P["repository<br/>(interfaz)"]
    P --> PR["Prisma repository<br/>(implementación)"]
    PR --> DB[("PostgreSQL")]
    S -. "emite eventos" .-> B(("BusEventos<br/>Observer"))
    B -.-> AU["Auditoría"]
    B -.-> FI["Fichas de privilegios"]
```

- **Raíz de composición:** `src/app.ts` crea repositorios, services y controllers y los conecta por constructor. Los services no conocen Prisma: los tests unitarios les pasan repositorios simulados.
- **Errores:** los services lanzan `AppError` (400, 401, 403, 404, 409, 422) y un único middleware los convierte en `{ error: { codigo, mensaje } }`.
- **Seguridad:** helmet, CORS con lista de orígenes, límite de intentos en login y recuperación, bcrypt, tokens de activación hasheados y de un solo uso, y control de pertenencia al programa en cada endpoint de docente y residente.

### Módulos

| Módulo                                                  | Qué resuelve                                                                                         |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `auth`, `me`                                            | Login, activación, recuperación, perfil, último perfil elegido y contadores de la pantalla de inicio |
| `usuarios`, `programas`, `inscripciones`, `importacion` | ABM de usuarios y programas, trayectoria de cada residente, importación de la nómina CSV             |
| `avisos`, `correo`                                      | Recordatorios a residentes (activación, evaluaciones, privilegios) y envío de correos                |
| `registros`                                             | Plantillas dinámicas, carga del residente, validación del docente, listados, PDF y CSV               |
| `evaluaciones`                                          | Turnos, formulario del docente, conformidad del residente, reedición y PDF                           |
| `actividades`, `constancias`                            | Actividades académicas y constancias de residencia con su configuración                              |
| `privilegios`, `ciclo-lectivo`                          | Matrices por programa, fichas por año, firma del residente y cambio de año automático                |
| `tablero`, `auditoria`                                  | Tablero de seguimiento del admin y consulta de auditoría (API)                                       |
| `referencias`, `salud`                                  | Listas para los formularios y estado de la API                                                       |
| `demo`                                                  | Demo pública (`DEMO_PUBLICA=true`): lista de personas del seed e ingreso sin contraseña              |

## Patrones de diseño

| Patrón                    | Dónde                                                                               | Para qué                                                                                       |
| ------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Repository                | todos los módulos                                                                   | Separar las reglas de negocio del acceso a datos y poder probarlas sin base                    |
| Inyección por constructor | `src/app.ts`                                                                        | Un único lugar donde se arma la aplicación                                                     |
| Observer                  | `shared/events/bus-eventos.ts`                                                      | Auditoría de cada acción y generación de fichas cuando se crea una inscripción o cambia el año |
| State                     | `registros/dominio/estado-registro.ts`, `evaluaciones/dominio/estado-evaluacion.ts` | Transiciones válidas de registros y evaluaciones en un solo lugar                              |
| Strategy                  | tipos de campo, exportadores (PDF y CSV), avisos, transporte de correo              | Agregar una variante sin tocar el código que la usa                                            |

## Frontend

```mermaid
flowchart TB
    subgraph core
        SES["Sesión (signals)<br/>token, perfil, rol activo"]
        API2["Servicios de API<br/>HttpClient"]
        INT["Interceptor<br/>JWT + X-Rol-Activo"]
        GU["Guards<br/>auth, rol, invitado"]
    end
    subgraph features
        ADM["admin/*"]
        DOC["docente/*"]
        RES["residente/*"]
    end
    subgraph shared
        CMP["formulario dinámico, tabla de matriz,<br/>vista de ficha, pipes, íconos"]
    end
    features --> core
    features --> shared
```

- Componentes standalone con `ChangeDetectionStrategy.OnPush`, estado en signals y datos con `rxResource`.
- Rutas con carga diferida. Las que comparten dirección entre roles (por ejemplo `/evaluaciones`) eligen el componente según el rol activo.
- CSS propio, mobile first: en pantallas chicas las tablas pasan a tarjetas (`.tabla-responsive`) y el menú lateral se abre con el botón de la izquierda.
