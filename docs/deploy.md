# Publicar la demo en internet

La demo pública usa dos servicios gratuitos:

| Qué           | Dónde                                      | Por qué                                                                                                                              |
| ------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Base de datos | [Neon](https://neon.com) (PostgreSQL)      | El plan gratuito no vence. La base se apaga sola a los 5 minutos sin uso y se prende en menos de un segundo con la próxima consulta. |
| Aplicación    | [Render](https://render.com) (Web Service) | Un solo servicio: el backend sirve también el frontend compilado, así que no hay que configurar CORS ni la dirección de la API.      |

Limitación del plan gratuito de Render: el servicio se duerme después de 15 minutos sin visitas y la primera visita siguiente tarda alrededor de un minuto en cargar. Conviene abrir el enlace un rato antes de mostrarlo.

## 1. Subir el repositorio a GitHub

1. En github.com, **New repository**: nombre `gestion-residencias`, **Public**, sin README, sin .gitignore y sin licencia (el proyecto ya trae lo suyo). **Create repository**.
2. Para no publicar el correo personal en los commits, usar el correo privado que da GitHub: en **Settings → Emails**, tildar **Keep my email addresses private** y copiar la dirección `...@users.noreply.github.com`.
3. En una terminal, en la carpeta del proyecto (la que tiene `package.json`, `backend` y `frontend`), cambiando `TU_USUARIO` y el correo:

   ```
   git init
   git config user.name "Nombre Apellido"
   git config user.email "123456+TU_USUARIO@users.noreply.github.com"
   git add .
   git status
   ```

4. Revisar la lista de `git status`: **no** tiene que aparecer `backend/.env` ni ninguna carpeta `node_modules`. Si aparecen, no seguir y revisar el `.gitignore`.
5. Crear el primer commit y subirlo:

   ```
   git commit -m "Sistema de gestión de residencias y fellowships"
   git branch -M main
   git remote add origin https://github.com/TU_USUARIO/gestion-residencias.git
   git push -u origin main
   ```

6. En la pestaña **Actions** del repositorio se ejecuta la integración continua (lint, tests, migraciones, seed y build). Tiene que terminar en verde.

## 2. Crear la base en Neon

1. Crear una cuenta en https://neon.com (se puede entrar con GitHub).
2. **New project**: nombre `gestion-residencias`, PostgreSQL 16 o superior y la región **AWS US East (N. Virginia)**, la misma que se elige después en Render para que la aplicación y la base estén cerca.
3. En el panel del proyecto, **Connect**: desactivar **Connection pooling** (las migraciones necesitan la conexión directa) y copiar la cadena de conexión. Tiene esta forma:

   ```
   postgresql://usuario:clave@ep-xxxx.us-east-1.aws.neon.tech/neondb?sslmode=require
   ```

   Es una contraseña: no se sube al repositorio ni se comparte.

## 3. Crear el servicio en Render

1. Crear una cuenta en https://render.com (se puede entrar con GitHub) y darle acceso al repositorio `gestion-residencias`.
2. **New → Blueprint** y elegir el repositorio. Render lee el archivo `render.yaml` y propone el servicio `gestion-residencias` en el plan **Free**.
3. Pide un solo dato, `DATABASE_URL`: pegar la cadena de Neon del paso anterior. El resto ya está en `render.yaml` (`JWT_SECRET` lo genera Render al azar).
4. **Deploy Blueprint**. El primer deploy tarda entre 5 y 10 minutos: instala dependencias, compila backend y frontend, aplica las migraciones en Neon y carga los datos de prueba.
5. Cuando termina, la dirección aparece arriba en el panel del servicio, con la forma `https://gestion-residencias-xxxx.onrender.com`. Esa es la dirección para el portfolio y para el README.

## 4. Mantenerla

- **Volver la demo a cero:** cada deploy recarga los datos de prueba. Si alguien cambió datos, en Render: **Manual Deploy → Deploy latest commit**.
- **Actualizar:** cada `git push` a `main` hace un deploy nuevo automático.
- **Ver errores:** pestaña **Logs** del servicio en Render.

## Qué hace la configuración

| Variable           | Valor        | Para qué                                                                                                  |
| ------------------ | ------------ | --------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`         | `production` | El backend sirve el frontend compilado (`frontend/dist/frontend/browser`).                                |
| `DEMO_PUBLICA`     | `true`       | Habilita el ingreso sin contraseña con las personas del seed (pantalla de ingreso y barra "Entrar como"). |
| `CONFIAR_EN_PROXY` | `true`       | Render está detrás de un proxy: el límite de intentos de ingreso usa la IP real de cada visitante.        |
| `MAIL_TRANSPORTE`  | `DEMO`       | No se envía ningún correo: quedan guardados en la base.                                                   |
| `JWT_SECRET`       | al azar      | Firma de las sesiones. Lo genera Render y no figura en el repositorio.                                    |
| `DATABASE_URL`     | la de Neon   | Se carga a mano en Render; no está en el repositorio.                                                     |

`DEMO_PUBLICA` deja entrar a cualquiera como cualquier persona del seed. Es lo buscado en una demo con datos ficticios, y nunca se tiene que activar en una instalación con datos reales.
