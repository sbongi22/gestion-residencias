# Gestión de Residencias y Fellowships

Sistema web para el departamento de docencia de un hospital: acompaña a residentes y fellows desde que ingresan hasta que egresan. Cubre el registro de procedimientos, las evaluaciones de desempeño, las constancias, las actividades académicas, los privilegios (niveles de autonomía por año) y el cambio de ciclo lectivo, con un tablero para que el área administrativa sepa qué falta en cada programa.

**Demo online:** https://gestion-residencias.onrender.com/ · No hace falta usuario: en la pantalla de ingreso se elige con qué persona entrar, y arriba hay una barra para cambiar de persona en cualquier momento.

> Proyecto de portfolio. La institución, las personas, los documentos y los pacientes son **ficticios**.

![Tablero de seguimiento](docs/capturas/tablero.png)

## Qué resuelve

El proyecto parte de un problema concreto que conozco por mi trabajo en un departamento de docencia: la información de los residentes queda repartida entre un sistema académico genérico, planillas, documentos de Word y correos. Este sistema la reúne en un solo lugar, con tres perfiles:

- **Residente:** carga sus procedimientos, da conformidad a sus evaluaciones, firma su ficha de privilegios del año, registra actividades académicas y descarga sus constancias y PDF.
- **Docente:** valida los registros de sus residentes, completa las evaluaciones de cada turno y valida la matriz de privilegios de su programa. Una persona puede tener más de un perfil (por ejemplo, un jefe de residentes que también evalúa) y cambia de uno a otro sin volver a entrar.
- **Administración:** usuarios (con importación de la nómina desde CSV), programas, plantillas de registro armadas sin programar, turnos de evaluación, matrices de privilegios con versiones, constancias, avisos por correo, impresión para el legajo y tablero de seguimiento.

El detalle de cada módulo está en [docs/funcionalidades.md](docs/funcionalidades.md) y el recorrido sugerido para mostrarlo, en la [guía de la demo](GUIA_DEMO.md).

<p align="center">
  <img src="docs/capturas/movil-inicio.png" alt="Inicio del residente en el celular" width="260" />
</p>

## Stack

| Capa          | Tecnología                                                           |
| ------------- | -------------------------------------------------------------------- |
| Frontend      | Angular 22: componentes standalone, signals, CSS propio mobile first |
| Backend       | Node.js + Express 5 + TypeScript, arquitectura en capas              |
| Base de datos | PostgreSQL con Prisma 7 (schema, migraciones y seed)                 |
| Validación    | zod en todas las entradas de la API                                  |
| PDF           | PDFKit, generados en el servidor                                     |
| Testing       | Jest + Supertest contra PostgreSQL real (backend), Vitest (frontend) |
| Calidad       | ESLint, Prettier, husky + lint-staged y GitHub Actions               |
| API           | Documentada con OpenAPI / Swagger UI                                 |
| Deploy        | Render (un solo servicio web) + Neon (PostgreSQL)                    |

## Decisiones técnicas que vale la pena mirar

- **Capas con inyección por constructor:** cada módulo va de `routes → controller → service → repository`. Los services no conocen Prisma y se prueban con repositorios simulados; toda la composición está en un único archivo (`backend/src/app.ts`).
- **Formularios dinámicos:** las plantillas de registro se arman desde la pantalla (secciones, campos, desplegables, campos que aparecen según otro) y se guardan como tablas de valores, no como JSON suelto ([ADR 0002](docs/adr/0002-formulario-dinamico.md)).
- **Patrones donde aportan:** _State_ para los estados de evaluaciones y registros, _Strategy_ para los tipos de campo y para los avisos por correo, _Observer_ (bus de eventos) para la auditoría y para generar las fichas de privilegios cuando cambia una inscripción.
- **Reglas de negocio puras y probadas:** puntaje, año de cursada, programa responsable, niveles de autonomía y textos de constancias viven en funciones sin base de datos.
- **Datos sensibles:** el nombre del paciente no sale en listados ni en exportaciones y cada consulta queda auditada ([ADR 0004](docs/adr/0004-datos-de-pacientes.md)).
- **Seguridad:** JWT con el perfil activo validado en el servidor, contraseñas con bcrypt, enlaces de activación de un solo uso guardados como hash, límite de intentos de ingreso y cabeceras con helmet.
- **Responsive real:** todas las pantallas se revisaron a 360, 768, 1024 y 1280 px; en el celular las tablas pasan a tarjetas.

Más detalle en [docs/](docs/README.md): arquitectura, modelo de datos con diagramas, estados, casos de uso y las decisiones de arquitectura (ADR).

## Probarlo en la PC

Requisitos: Node.js 24 (o 22.22.3 en adelante) y PostgreSQL 16 o superior.

```bash
cp backend/.env.example backend/.env   # y poner la contraseña de PostgreSQL en DATABASE_URL
npm run setup                          # dependencias, base, migraciones y datos de prueba
npm run dev                            # http://localhost:4200
```

En Windows, el primer paso es `copy backend\.env.example backend\.env`. La guía completa, con los usuarios de prueba y los problemas frecuentes, está en [docs/instalacion-local.md](docs/instalacion-local.md). También se puede abrir en GitHub Codespaces sin instalar nada ([GUIA_CODESPACES.md](GUIA_CODESPACES.md)).

```bash
npm test        # 306 tests de backend (unitarios e integración) y 35 de frontend
npm run lint
```

## Publicarlo

El repositorio trae un `render.yaml` para crear el servicio en Render con un clic; la base va en Neon. Los pasos están en [docs/deploy.md](docs/deploy.md).

## Autoría

Desarrollado por **Santiago Bongiorno**. El relevamiento, el análisis funcional, las reglas de negocio, el diseño de las pantallas y las pruebas son trabajo mío, a partir de cómo funciona el día a día de un departamento de docencia. El código se escribió con asistencia de IA (Claude); cada funcionalidad la probé y ajusté antes de darla por terminada.
