# ADR 0003 — Autenticación con JWT y rol activo

- **Estado:** aceptada
- **Fecha:** 2026-11-24

## Contexto

Los usuarios ingresan con su número de documento. Una misma persona puede tener más de un rol: el caso típico es el jefe de residentes, que es residente y a la vez docente. El sistema tiene que dejarlo cambiar de perfil sin cerrar sesión y, al mismo tiempo, impedir que alguien opere con un rol que no tiene.

Las cuentas no se crean con contraseña: Docencia da de alta a la persona y el sistema le envía un enlace para activarla. Lo mismo para recuperar la contraseña.

## Decisión

- **JWT de acceso** firmado con un secreto del servidor (`JWT_SECRET`), con vencimiento configurable (8 horas por defecto). El token solo lleva el id del usuario.
- **Rol activo en un encabezado** (`X-Rol-Activo`) que el frontend envía en cada pedido. En cada request el backend lee de la base los roles del usuario y su estado: si el rol pedido no está entre ellos responde 403, y si el usuario fue desactivado responde 401. Sin encabezado se usa el rol principal.
- **Contraseñas con bcrypt.** Se usa `bcryptjs` (implementación en JavaScript, mismo algoritmo y formato de hash), para que la instalación en Windows no dependa de compilar módulos nativos.
- **Enlaces de activación y recuperación de un solo uso:** token aleatorio de 256 bits que viaja solo en el correo; en la base se guarda su hash SHA-256, el vencimiento (72 horas para activar, 1 hora para recuperar) y la fecha de uso. Usarlo invalida los demás enlaces pendientes del usuario.
- **Respuestas que no revelan datos:** el login responde igual ante un documento inexistente, una cuenta sin activar o una contraseña incorrecta. La recuperación responde igual exista o no el documento; solo agrega el email enmascarado (`be***@ejemplo***`) cuando existe.
- **Límite de intentos** por IP en login, recuperación y definición de contraseña (20 cada 15 minutos).

## Motivos

- El token sin roles adentro evita que un cambio de roles o una baja queden "congelados" hasta que el token venza: se aplican en el pedido siguiente.
- Enviar el rol activo en un encabezado, y no en el token, permite cambiar de perfil sin volver a iniciar sesión, que es lo que necesita el jefe de residentes.
- Guardar el hash del enlace hace que alguien con acceso a la base no pueda usar enlaces pendientes.

## Consecuencias

- Cada pedido autenticado hace una consulta corta a la base para leer roles y estado. Con el volumen del sistema no tiene impacto.
- No hay "refresh token": al vencer el JWT, el usuario vuelve a ingresar. Para la demo y el uso previsto es suficiente.
- El token se guarda en `localStorage`. Es una decisión habitual en aplicaciones internas; la protección contra XSS se apoya en el escapado de Angular y en los encabezados de seguridad de `helmet`.
