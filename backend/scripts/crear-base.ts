// Crea la base de datos indicada en DATABASE_URL si todavía no existe.
// Se conecta a la base "postgres" del mismo servidor con el mismo usuario.
import 'dotenv/config';
import { Client } from 'pg';

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Falta DATABASE_URL en backend/.env');

  const destino = new URL(url);
  const nombreBase = decodeURIComponent(destino.pathname.replace(/^\//, ''));
  if (!/^[\w-]+$/.test(nombreBase)) throw new Error(`Nombre de base inválido: ${nombreBase}`);

  const admin = new URL(url);
  admin.pathname = '/postgres';
  const cliente = new Client({ connectionString: admin.toString() });

  try {
    await cliente.connect();
  } catch (e) {
    console.error('No se pudo conectar a PostgreSQL. Verificá que esté instalado y corriendo, y que');
    console.error('el usuario y la contraseña de DATABASE_URL (backend/.env) sean correctos.');
    throw e;
  }

  const existe = await cliente.query('SELECT 1 FROM pg_database WHERE datname = $1', [nombreBase]);
  if (existe.rowCount) {
    console.log(`La base "${nombreBase}" ya existe.`);
  } else {
    await cliente.query(`CREATE DATABASE "${nombreBase}"`);
    console.log(`Base "${nombreBase}" creada.`);
  }
  await cliente.end();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
