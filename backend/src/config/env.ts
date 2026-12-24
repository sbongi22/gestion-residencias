import 'dotenv/config';
import { z } from 'zod';

const esquemaEnv = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL es obligatoria'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET debe tener al menos 16 caracteres'),
  JWT_EXPIRA_EN: z.string().default('8h'),
  CORS_ORIGENES: z.string().default('http://localhost:4200'),
  FRONTEND_URL: z.string().url().default('http://localhost:4200'),
  MAIL_TRANSPORTE: z.enum(['DEMO', 'SMTP']).default('DEMO'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().optional(),
  SMTP_USUARIO: z.string().optional(),
  SMTP_CLAVE: z.string().optional(),
  SMTP_REMITENTE: z.string().optional(),
  /** Demo pública: botones para entrar como cada persona del seed sin contraseña. */
  DEMO_PUBLICA: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  /** true detrás de un proxy (Render): el límite de intentos usa la IP real del visitante. */
  CONFIAR_EN_PROXY: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

const resultado = esquemaEnv.safeParse(process.env);

if (!resultado.success) {
  console.error('Configuración inválida en backend/.env:');
  for (const problema of resultado.error.issues) {
    console.error(`  - ${problema.path.join('.')}: ${problema.message}`);
  }
  process.exit(1);
}

export const env = {
  ...resultado.data,
  corsOrigenes: resultado.data.CORS_ORIGENES.split(',').map((o) => o.trim()),
};

export type Env = typeof env;
