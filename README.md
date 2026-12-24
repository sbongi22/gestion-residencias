# Gestión de Residencias y Fellowships

Sistema web para el departamento de docencia de un hospital: acompaña a residentes y fellows (médicos en formación) desde que ingresan hasta que egresan. Reúne en un solo lugar sus registros de procedimientos, evaluaciones, privilegios, actividades académicas y constancias.

**Demo online:** https://gestion-residencias.onrender.com/ · No hace falta usuario: al ingresar se elige con qué persona entrar, y desde la barra de arriba se puede cambiar en cualquier momento.

> Proyecto de portfolio. La institución, las personas, los documentos y los pacientes son **ficticios**.

![Tablero de seguimiento](docs/capturas/tablero.png)

## Qué hace cada perfil

- **Residente:** carga sus procedimientos, da conformidad a sus evaluaciones, firma su ficha de privilegios, registra actividades académicas y descarga sus constancias.
- **Docente:** valida los registros de sus residentes, completa las evaluaciones de cada turno y valida la matriz de privilegios de su programa.
- **Administración:** gestiona usuarios, programas, formularios de registro, turnos de evaluación, privilegios y constancias, envía avisos por correo y sigue los pendientes desde el tablero.

Una persona puede tener más de un perfil, como un jefe de residentes que también evalúa, y cambia de uno a otro sin volver a entrar.

<p align="center">
  <img src="docs/capturas/movil-inicio.png" alt="Inicio del residente en el celular" width="260" />
</p>

## Cómo funciona

1. **Ingreso:** administración carga a los residentes de a uno o importa la nómina desde un CSV. Cada persona activa su cuenta con un enlace que recibe por correo.
2. **Procedimientos:** el residente completa el formulario de su especialidad y un docente del programa lo valida. Una vez validado, no se modifica más.
3. **Evaluaciones:** en cada turno del año el docente evalúa a sus residentes. El residente la lee, deja su observación y da su conformidad; ahí queda cerrada.
4. **Privilegios:** definen qué puede hacer cada residente, y con qué autonomía, según su año. El docente valida la matriz del programa, el sistema genera una ficha por residente y cada uno firma la suya.
5. **Cambio de ciclo lectivo:** en la fecha configurada, los residentes pasan de año automáticamente y se generan sus fichas nuevas.

El detalle de cada módulo está en [docs/funcionalidades.md](docs/funcionalidades.md). Para recorrer la demo con un orden sugerido, está la [guía de la demo](GUIA_DEMO.md).

## Cómo está hecho

Es un monorepo con una aplicación web en Angular y una API REST en Express, sobre PostgreSQL.

| Capa          | Tecnología                                                           |
| ------------- | -------------------------------------------------------------------- |
| Frontend      | Angular 22: componentes standalone, signals, CSS propio mobile first |
| Backend       | Node.js, Express 5 y TypeScript                                      |
| Base de datos | PostgreSQL con Prisma 7                                              |
| Validación    | zod en las entradas de la API                                        |
| PDF           | PDFKit, generados en el servidor                                     |
| Tests         | Jest y Supertest contra PostgreSQL real (backend), Vitest (frontend) |
| Calidad       | ESLint, Prettier, husky y GitHub Actions                             |
| Documentación | OpenAPI / Swagger UI                                                 |
| Hosting       | Render y Neon (PostgreSQL)                                           |

### Decisiones técnicas para mirar

- **Backend en capas:** los módulos separan rutas, reglas de negocio y acceso a datos. Los services no conocen Prisma, así que se prueban sin base de datos. Todo se conecta en [`backend/src/app.ts`](backend/src/app.ts).
- **Formularios dinámicos:** administración arma los formularios de cada especialidad desde la pantalla, sin programar. Los valores se guardan en tablas y no como JSON suelto ([ADR 0002](docs/adr/0002-formulario-dinamico.md)).
- **Patrones de diseño donde aportan:** _State_ para los estados de registros y evaluaciones, _Strategy_ para los tipos de campo y los avisos, y _Observer_ para la auditoría y la generación de fichas.
- **Datos de pacientes:** el nombre no aparece en los listados ni en la exportación a Excel (CSV), y cada consulta queda auditada ([ADR 0004](docs/adr/0004-datos-de-pacientes.md)).
- **Seguridad:** sesión con JWT y perfil validado en el servidor ([ADR 0003](docs/adr/0003-autenticacion-jwt.md)), contraseñas con bcrypt, enlaces de activación de un solo uso y límite de intentos de ingreso.

La [documentación](docs/README.md) incluye la arquitectura, el modelo de datos con diagramas, los casos de uso y las demás decisiones (ADR).

## Estructura

```
├── backend/
│   ├── prisma/         # modelo de datos, migraciones y datos de prueba
│   ├── src/modules/    # un módulo por área: registros, evaluaciones, privilegios...
│   ├── src/shared/     # reglas de negocio comunes, seguridad, errores y eventos
│   └── tests/          # tests del backend
├── frontend/src/app/
│   ├── core/           # sesión, servicios de API y navegación
│   ├── features/       # pantallas de cada perfil: residente, docente y admin
│   └── shared/         # componentes reutilizables
└── docs/               # arquitectura, modelo de datos, casos de uso y ADR
```

## Correrlo localmente

Con Node.js 24 y PostgreSQL 16 o superior:

```bash
cp backend/.env.example backend/.env   # completar la contraseña de PostgreSQL en DATABASE_URL
npm run setup                          # dependencias, base, migraciones y datos de prueba
npm run dev                            # http://localhost:4200
npm test                               # tests de backend y frontend
```

Los usuarios de prueba y los problemas frecuentes están en la [guía de instalación](docs/instalacion-local.md). También se puede abrir en [GitHub Codespaces](GUIA_CODESPACES.md) sin instalar nada.

## Autoría

Desarrollado por **Santiago Bongiorno**. El relevamiento, el análisis funcional, las reglas de negocio, el diseño de las pantallas y las pruebas son trabajo mío, a partir de cómo funciona el día a día de un departamento de docencia. El código se escribió con asistencia de IA (Claude); cada funcionalidad la probé y ajusté yo antes de darla por terminada.
