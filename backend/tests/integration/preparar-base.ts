// Se ejecuta una vez antes de los tests de integración:
// crea la base de test si no existe, aplica las migraciones pendientes y carga el seed.
import 'dotenv/config';
import { execSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';
import { urlBaseDeTest } from './url-base-test';

const RAIZ_BACKEND = join(__dirname, '..', '..');

async function crearBaseSiNoExiste(url: URL) {
  const nombre = url.pathname.replace(/^\//, '');
  const admin = new URL(url.toString());
  admin.pathname = '/postgres';
  const cliente = new Client({ connectionString: admin.toString() });
  await cliente.connect();
  const existe = await cliente.query('SELECT 1 FROM pg_database WHERE datname = $1', [nombre]);
  if (!existe.rowCount) await cliente.query(`CREATE DATABASE "${nombre}"`);
  await cliente.end();
}

async function migracionesPendientes(url: string): Promise<boolean> {
  const carpetas = readdirSync(join(RAIZ_BACKEND, 'prisma', 'migrations'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
  const cliente = new Client({ connectionString: url });
  await cliente.connect();
  try {
    const r = await cliente.query<{ migration_name: string }>(
      'SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL',
    );
    const aplicadas = new Set(r.rows.map((f) => f.migration_name));
    return carpetas.some((c) => !aplicadas.has(c));
  } catch {
    return true; // todavía no existe la tabla de migraciones
  } finally {
    await cliente.end();
  }
}

export default async function prepararBase() {
  const url = urlBaseDeTest();
  await crearBaseSiNoExiste(new URL(url));
  const entorno = { ...process.env, DATABASE_URL: url };
  if (await migracionesPendientes(url)) {
    execSync('npx prisma migrate deploy', { cwd: RAIZ_BACKEND, env: entorno, stdio: 'inherit' });
  }
  execSync('npx tsx prisma/seed.ts', { cwd: RAIZ_BACKEND, env: entorno, stdio: 'ignore' });
}
