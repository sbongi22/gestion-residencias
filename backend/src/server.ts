import path from 'node:path';
import { env } from './config/env';
import { RAIZ_BACKEND } from './config/rutas';
import { crearApp } from './app';
import { desconectarPrisma, obtenerPrisma } from './shared/prisma';

const smtp =
  env.MAIL_TRANSPORTE === 'SMTP' && env.SMTP_HOST
    ? {
        host: env.SMTP_HOST,
        puerto: env.SMTP_PORT ?? 587,
        usuario: env.SMTP_USUARIO,
        clave: env.SMTP_CLAVE,
        remitente: env.SMTP_REMITENTE ?? 'Docencia <docencia@ejemplo.com>',
      }
    : undefined;

if (env.MAIL_TRANSPORTE === 'SMTP' && !smtp) {
  console.warn('MAIL_TRANSPORTE=SMTP pero falta SMTP_HOST: se usa el transporte DEMO.');
}

const { app, ciclo } = crearApp({
  prisma: obtenerPrisma(),
  corsOrigenes: env.corsOrigenes,
  jwtSecreto: env.JWT_SECRET,
  jwtExpiraEn: env.JWT_EXPIRA_EN,
  urlFrontend: env.FRONTEND_URL,
  mailTransporte: smtp ? 'SMTP' : 'DEMO',
  smtp,
  demoPublica: env.DEMO_PUBLICA,
  confiarEnProxy: env.CONFIAR_EN_PROXY,
  // En producción el mismo servidor sirve el frontend compilado (un solo servicio para el deploy)
  carpetaFrontend:
    env.NODE_ENV === 'production'
      ? path.resolve(RAIZ_BACKEND, '..', 'frontend', 'dist', 'frontend', 'browser')
      : undefined,
});

// 0.0.0.0 para poder abrir la API desde un celular en la misma red Wi-Fi
const servidor = app.listen(env.PORT, '0.0.0.0', () => {
  console.log(`API escuchando en http://localhost:${env.PORT}/api`);
  console.log(`Documentación: http://localhost:${env.PORT}/api/docs`);
  console.log(`Correos: transporte ${smtp ? 'SMTP' : 'DEMO'}`);
  if (env.DEMO_PUBLICA) console.log('Demo pública: ingreso sin contraseña habilitado (/api/demo).');
});

// Ciclo lectivo automático: el día que empieza el próximo ciclo, todos pasan de año
const revisarCiclo = () =>
  ciclo
    .aplicarSiCorresponde()
    .then((c) => c && console.log(`Empezó el ciclo lectivo ${c.nombre}: se pasó a todos de año.`))
    .catch((e) => console.error('No se pudo revisar el ciclo lectivo:', e));
void revisarCiclo();
const intervaloCiclo = setInterval(() => void revisarCiclo(), 60 * 60_000);

async function cerrar(senal: string) {
  clearInterval(intervaloCiclo);
  console.log(`\n${senal} recibido, cerrando...`);
  servidor.close();
  await desconectarPrisma();
  process.exit(0);
}

process.on('SIGINT', () => void cerrar('SIGINT'));
process.on('SIGTERM', () => void cerrar('SIGTERM'));
