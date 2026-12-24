# Instalación local

## Requisitos

- **Node.js 24.15 o superior** (última versión LTS; también sirve 22.22.3 o superior). Descarga: https://nodejs.org
- **PostgreSQL 16 o superior**. Descarga para Windows: https://www.postgresql.org/download/windows/
  Durante la instalación se define la contraseña del usuario `postgres`; se usa en el paso 2.

No hace falta Docker ni conexión a internet una vez instaladas las dependencias.

## Instalación paso a paso (Windows)

Abrir una terminal (PowerShell o CMD) en la carpeta del proyecto.

**1. Copiar la configuración**

```powershell
copy backend\.env.example backend\.env
```

**2. Editar `backend\.env`** y poner la contraseña de PostgreSQL definida al instalarlo:

```
DATABASE_URL="postgresql://postgres:TU_CONTRASEÑA@localhost:5432/residencias"
```

**3. Instalar todo y cargar los datos de prueba**

```powershell
npm run setup
```

Este comando instala las dependencias, crea la base `residencias` si no existe, aplica las migraciones y carga el seed. Se puede volver a correr cuando se quiera: el seed vacía la base y la vuelve a cargar.

**4. Levantar el sistema**

```powershell
npm run dev
```

| Qué                     | Dirección                       |
| ----------------------- | ------------------------------- |
| Aplicación              | http://localhost:4200           |
| API                     | http://localhost:3000/api       |
| Documentación de la API | http://localhost:3000/api/docs  |
| Estado de la API        | http://localhost:3000/api/salud |

En Linux o macOS los comandos son los mismos, salvo el paso 1: `cp backend/.env.example backend/.env`.

## Usuarios demo

Contraseña de todos los usuarios: **`Demo2026!`** (se puede cambiar con `SEED_PASSWORD_DEMO` en `backend/.env`). El usuario de ingreso es el número de documento.

| Documento | Persona                  | Rol       | Programa / caso de demo                                          |
| --------- | ------------------------ | --------- | ---------------------------------------------------------------- |
| 90000001  | Laura Méndez             | Admin     | Departamento de Docencia                                         |
| 90000011  | Dr. Martín Sosa          | Docente   | Clínica Médica (evalúa también a los R1 de Cardiología)          |
| 90000012  | Dra. Paula Ríos          | Docente   | Terapia Intensiva                                                |
| 90000013  | Dr. Ignacio Varela       | Docente   | Oftalmología (su matriz de privilegios está en borrador)         |
| 90000021  | Dr. Tomás Aguirre        | Residente | Jefe de residentes de Clínica Médica (año JR)                    |
| 90000031  | Dra. Lucía Benítez       | Residente | Cardiología R1, cursa el primer año en Clínica Médica            |
| 90000032  | Dr. Federico Castro      | Residente | Terapia Intensiva R2 (en R1 lo evaluó Clínica Médica)            |
| 90000033  | Dra. Camila Domínguez    | Residente | Clínica Médica R3                                                |
| 90000034  | Dr. Nicolás Herrera      | Residente | Clínica Médica R2, sin matrícula cargada                         |
| 90000035  | Dra. Valentina Fernández | Residente | Oftalmología R2 (plantilla con campos condicionales)             |
| 90000036  | Dra. Martina Giménez     | Residente | Clínica Médica egresada + Oncología Clínica (postbásica) activa  |
| 90000041  | Dr. Pablo Ibarra         | Fellow    | Cardiología egresado + Fellowship de Multi-Imagen en Cardiología |
| 90000042  | Dra. Sofía Juárez        | Fellow    | Fellowship de Cirugía de Hombro y Codo                           |

Con `DEMO_PUBLICA="true"` (el valor de `.env.example`) también se puede entrar sin contraseña: la pantalla de ingreso muestra la lista de personas y, ya adentro, la barra amarilla de arriba permite cambiar de persona en cualquier momento.

Una persona con dos perfiles (por ejemplo, residente y docente) ve en el encabezado "Ver como: Residente | Docente". En el seed nadie tiene dos perfiles; se puede probar agregándole el rol Docente a un usuario desde Usuarios.

## Abrir la aplicación desde un celular

El celular tiene que estar conectado a la misma red Wi-Fi que la PC.

1. Averiguar la IP local de la PC: en una terminal, `ipconfig`, y buscar "Dirección IPv4" (por ejemplo `192.168.0.25`).
2. Levantar el sistema con `npm run dev:red-local` en lugar de `npm run dev`.
3. En el navegador del celular, entrar a `http://192.168.0.25:4200` (con la IP de la PC).
4. Si no carga, permitir Node.js en el Firewall de Windows para redes privadas (Windows suele preguntarlo la primera vez).

El frontend reenvía las llamadas a `/api` al backend de la misma PC. Para que los enlaces de los correos de activación abran en el celular, poner en `backend/.env` la IP de la PC: `FRONTEND_URL="http://192.168.0.25:4200"`.

También se puede ver la versión móvil en la PC con las herramientas de desarrollo del navegador (F12 → ícono de dispositivo móvil).

## Comandos útiles

| Comando                        | Qué hace                                                     |
| ------------------------------ | ------------------------------------------------------------ |
| `npm run setup`                | Instalación completa (dependencias, base, migraciones, seed) |
| `npm run dev`                  | Levanta backend y frontend juntos                            |
| `npm run dev:red-local`        | Igual, pero accesible desde otros dispositivos de la red     |
| `npm run db:reset`             | Borra la base, aplica migraciones y vuelve a cargar el seed  |
| `npm run db:seed -w backend`   | Vuelve a cargar solo los datos de prueba                     |
| `npm run db:studio -w backend` | Abre Prisma Studio para explorar la base                     |
| `npm test`                     | Tests de backend (unitarios e integración) y frontend        |
| `npm run lint`                 | ESLint en backend y frontend                                 |
| `npm run format`               | Formatea el código con Prettier                              |

## Tests

```powershell
npm test
```

Los tests de integración del backend usan una base aparte, **`<base>_test`** (por ejemplo `residencias_test`), que se crea, migra y carga sola (no tocan los datos de la demo). Se puede elegir otra con `DATABASE_URL_TEST` en `backend/.env`. Los tests unitarios no necesitan PostgreSQL: `npm run test:unit -w backend`.

## Opción alternativa: PostgreSQL con Docker

Si no se quiere instalar PostgreSQL, se puede usar el `docker-compose.yml` incluido (requiere Docker Desktop):

```powershell
docker compose up -d
```

En ese caso, en `backend\.env` se usa `DATABASE_URL="postgresql://postgres:postgres@localhost:5432/residencias"` y se sigue desde el paso 3.

## Problemas frecuentes

- **"The Angular CLI requires a minimum Node.js version"**: actualizar Node.js a la última LTS desde https://nodejs.org, cerrar y volver a abrir la terminal.
- **"No se pudo conectar a PostgreSQL"**: verificar que el servicio esté iniciado (Servicios de Windows → `postgresql-x64-16`) y que la contraseña de `DATABASE_URL` sea la correcta.
- **El puerto 3000 o 4200 está ocupado**: cerrar la otra aplicación. Si se cambia `PORT` en `backend/.env`, actualizar también el `target` de `frontend/proxy.conf.json`.
- **La primera vez `npm run setup` tarda**: Prisma descarga su motor de migraciones (necesita internet solo esa vez).

## Estructura

```
├── backend/              API (Express + TypeScript + Prisma)
│   ├── prisma/           schema, migraciones, seed y datos del seed (privilegios.json)
│   ├── assets/           logos y firma ficticia para los PDF
│   ├── src/
│   │   ├── config/       variables de entorno (validadas con zod) y OpenAPI
│   │   ├── shared/       errores, middlewares, eventos (Observer) y reglas de dominio puras
│   │   └── modules/      un módulo por dominio: routes → controller → service → repository
│   └── tests/            unitarios e integración
├── frontend/             Aplicación Angular
│   └── src/app/
│       ├── core/         sesión, guards, navegación y layout
│       ├── shared/       componentes reutilizables
│       └── features/     pantallas por funcionalidad
├── docs/                 arquitectura, modelo de datos, estados, casos de uso, ADR, deploy
├── GUIA_DEMO.md          recorrido sugerido para mostrar el sistema
├── render.yaml           servicio de Render para la demo pública
└── scripts/              instalación
```
