# Mostrar el sistema desde GitHub Codespaces

Codespaces arma una máquina en la nube con el proyecto, Node.js y PostgreSQL (se instalan solos la primera vez). Se usa desde el navegador, sin instalar nada, y el sistema queda accesible con una dirección `https://...app.github.dev` que se puede compartir.

La cuenta gratuita de GitHub incluye 120 horas de núcleo por mes: unas **60 horas** con la máquina de 2 núcleos. Solo se descuenta el tiempo en que el Codespace está prendido.

## 1. Tener el proyecto en GitHub

El repositorio tiene que estar subido a GitHub (los pasos están en [docs/deploy.md](docs/deploy.md#1-subir-el-repositorio-a-github)). `node_modules` y `backend/.env` no se suben (están en `.gitignore`).

## 2. Crear el Codespace (una sola vez, tarda unos 5 a 10 minutos)

1. En la página del repositorio: botón verde **Code** → pestaña **Codespaces** → **Create codespace on main**.
2. Se abre VS Code en el navegador. La primera vez instala todo solo: crea la base, aplica las migraciones y carga los datos de prueba. El avance se ve en la terminal ("Creating codespace" / `postCreateCommand`).
3. Esperar el mensaje **"Todo listo. Para levantar el sistema: npm run dev"**.

## 3. Levantar el sistema (cada vez que se quiera mostrar)

1. En la terminal del Codespace (menú ☰ → Terminal → New Terminal si no hay una abierta):

   ```
   npm run dev
   ```

2. Esperar a que aparezcan **"API escuchando"** y la compilación de Angular. Suele aparecer un aviso de que el puerto 4200 está disponible.
3. Pestaña **PORTS** (al lado de TERMINAL): en la fila **Sistema (web) · 4200**, clic derecho → **Port Visibility** → **Public**.
4. Copiar la **Forwarded Address** de esa fila (algo como `https://nombre-raro-4200.app.github.dev`). Esa es la dirección para compartir. Se abre desde cualquier navegador o celular.
5. Usuarios: los de la tabla del README, con la contraseña `Demo2026!`.

Si el puerto queda en **Private**, el navegador pide iniciar sesión en GitHub y solo entra el dueño del Codespace.

## 4. Apagarlo para no gastar horas

- En la terminal, `Ctrl + C` corta el sistema.
- Para apagar la máquina: en github.com/codespaces, en los tres puntos del Codespace → **Stop codespace**. Los datos quedan guardados para la próxima vez.
- Por defecto se apaga solo a los 30 minutos sin uso, y la dirección deja de funcionar. Para una presentación conviene subirlo: en GitHub, **Settings → Codespaces → Default idle timeout** (hasta 240 minutos).
- Un Codespace sin usar durante 30 días se borra solo (Settings → Codespaces → Default retention period). Si pasa, se vuelve a crear desde el paso 2.

## Para la próxima vez

En github.com/codespaces, abrir el que ya existe (no crear otro), correr `npm run dev` y revisar que el puerto 4200 siga en **Public**.

## Si aparece "recovery mode"

Significa que no se pudo armar la máquina con la configuración de `.devcontainer`. Para ver el motivo: `Ctrl + Shift + P` → **Codespaces: View Creation Log**. Después de corregir la configuración (y subirla con `git push`), `Ctrl + Shift + P` → **Codespaces: Full Rebuild Container**.

Si un Codespace quedó roto (por ejemplo, creado con una configuración vieja), lo más limpio es borrarlo y crear uno nuevo: en github.com/codespaces, tres puntos → **Delete**, y después el paso 2.

## Cosas a tener en cuenta

- **Correos:** igual que en la PC, no se envían; aparecen en la terminal donde corre `npm run dev`. Los enlaces de activación ya vienen con la dirección del Codespace.
- **Volver a los datos iniciales:** `npm run db:reset`.
- **Subir una versión nueva:** copiar los archivos nuevos en la carpeta de la PC, y en esa terminal `git add .`, `git commit -m "Versión X"` y `git push`. En el Codespace: `git pull` y, si la versión trae migraciones, `npm run setup`.
- **La dirección es pública:** cualquiera que la tenga puede entrar con los usuarios de prueba. Los datos son ficticios, pero conviene pasarla solo a quien corresponda y volver el puerto a **Private** después de la demo.
- Al subir el código, GitHub Actions corre los tests automáticamente (pestaña **Actions** del repositorio). No hace falta hacer nada con eso.
