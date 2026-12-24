// Instalación completa para la demo local: dependencias, base de datos, migraciones y datos de prueba.
// Uso: npm run setup   (funciona igual en Windows, Linux y macOS)
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const raiz = join(import.meta.dirname, '..');

function paso(titulo) {
  console.log(`\n=== ${titulo} ===`);
}

function ejecutar(comando, cwd = raiz) {
  const r = spawnSync(comando, { cwd, stdio: 'inherit', shell: true });
  if (r.status !== 0) {
    console.error(`\nFalló: ${comando}`);
    process.exit(r.status ?? 1);
  }
}

paso('Verificando versión de Node.js');
// Mínimos que exige Angular 22: 22.22.3, 24.15.0 o 26.0.0 según la línea de Node.
const [mayor, menor, parche] = process.versions.node.split('.').map(Number);
const minimos = { 22: [22, 3], 24: [15, 0] };
const [minMenor, minParche] = minimos[mayor] ?? [0, 0];
const versionValida =
  mayor >= 26 ||
  ((mayor === 22 || mayor === 24) && (menor > minMenor || (menor === minMenor && parche >= minParche)));
if (!versionValida) {
  console.error(`Node.js ${process.versions.node} no es compatible.`);
  console.error('Se necesita Node.js 22.22.3 o superior, 24.15.0 o superior, o 26.');
  console.error('Instalá la última versión LTS desde https://nodejs.org y volvé a abrir la terminal.');
  process.exit(1);
}
console.log(`Node.js ${process.versions.node} OK`);

paso('Variables de entorno');
const envBackend = join(raiz, 'backend', '.env');
if (existsSync(envBackend)) {
  console.log('backend/.env ya existe, no se modifica.');
} else {
  copyFileSync(join(raiz, 'backend', '.env.example'), envBackend);
  console.log(
    'Se creó backend/.env a partir de .env.example. Revisá DATABASE_URL si tu PostgreSQL usa otro usuario o contraseña.',
  );
}

paso('Instalando dependencias (puede tardar unos minutos)');
ejecutar('npm install');

paso('Creando la base de datos si no existe');
ejecutar('npm run db:create -w backend');

paso('Generando el cliente de Prisma');
ejecutar('npm run prisma:generate -w backend');

paso('Aplicando migraciones');
ejecutar('npm run db:migrate -w backend');

paso('Cargando datos de prueba');
ejecutar('npm run db:seed -w backend');

console.log('\nListo. Para levantar el sistema: npm run dev');
console.log(
  'Frontend: http://localhost:4200  ·  API: http://localhost:3000/api  ·  Swagger: http://localhost:3000/api/docs',
);
