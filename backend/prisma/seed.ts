// Seed de la demo: deja la base con datos de referencia y actividad ficticia.
// Se puede correr las veces que haga falta: primero vacía las tablas.
// Uso: npm run db:seed
import 'dotenv/config';
import { crearPrismaClient } from '../src/shared/prisma';
import { cargarActividadDemo } from './seed/actividad';
import { cargarHistorialAuditoria } from './seed/auditoria';
import {
  cargarCiclosYTurnos,
  cargarConfiguracionYCatalogos,
  cargarPlantillaEvaluacion,
  cargarPlantillasRegistro,
  cargarProgramas,
  leerPrivilegiosJson,
  limpiarBase,
} from './seed/base';
import type { ContextoSeed } from './seed/contexto';
import { cargarPrivilegios } from './seed/privilegios';
import { cargarUsuarios } from './seed/usuarios';

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Falta DATABASE_URL en backend/.env');
  const passwordDemo = process.env.SEED_PASSWORD_DEMO ?? 'Demo2026!';

  const prisma = crearPrismaClient(url);
  const ctx: ContextoSeed = {
    prisma,
    programas: new Map(),
    plantillasRegistro: new Map(),
    camposRegistro: new Map(),
    plantillaEvaluacionId: 0,
    criterios: new Map(),
    ciclos: { anterior: 0, actual: 0 },
    turnos: new Map(),
    usuarios: new Map(),
    matrices: new Map(),
    tiposActividad: [],
    tiposAsistencia: [],
  };

  try {
    const inicio = Date.now();
    const json = leerPrivilegiosJson();

    paso('Limpiando la base');
    await limpiarBase(prisma);

    paso('Configuración institucional y catálogos');
    await cargarConfiguracionYCatalogos(ctx);

    paso('Ciclos lectivos y turnos de evaluación 2026');
    await cargarCiclosYTurnos(ctx);

    paso('Plantilla de evaluación de desempeño (versión 2026)');
    await cargarPlantillaEvaluacion(ctx);

    paso('Plantillas de registro (General, Oftalmología, Terapia Intensiva, Neumonología)');
    await cargarPlantillasRegistro(ctx);

    paso('Programas');
    await cargarProgramas(ctx, json);

    paso('Usuarios demo');
    await cargarUsuarios(ctx, passwordDemo);

    paso('Matrices de privilegios (privilegios.json)');
    await cargarPrivilegios(ctx, json);

    paso('Inscripciones, registros, evaluaciones, actividades, constancias y fichas');
    await cargarActividadDemo(ctx);

    paso('Evaluaciones ya impresas para el legajo (febrero y mayo)');
    // Las de agosto quedan sin imprimir para mostrar el filtro "Sin imprimir"
    await prisma.$executeRaw`
      UPDATE "evaluacion" e SET "fechaImpresion" = e."fechaConformidad" + interval '3 days'
      FROM "periodo_evaluacion" p
      WHERE p.id = e."periodoId" AND e.estado = 'EVALUACION_CERRADA' AND p.mes IN (2, 5)`;

    paso('Historial de auditoría de la actividad demo');
    await cargarHistorialAuditoria(ctx);

    await resumen(ctx);
    console.log(`\nSeed completo en ${((Date.now() - inicio) / 1000).toFixed(1)} s.`);
    console.log(`Contraseña de todos los usuarios demo: ${passwordDemo}`);
  } finally {
    await prisma.$disconnect();
  }
}

function paso(texto: string) {
  console.log(`· ${texto}`);
}

async function resumen({ prisma }: ContextoSeed) {
  const [programas, usuarios, matrices, privilegios, registros, evaluaciones, fichas] = await Promise.all([
    prisma.programa.count(),
    prisma.usuario.count(),
    prisma.matrizPrivilegios.count(),
    prisma.privilegio.count(),
    prisma.registroProcedimiento.count(),
    prisma.evaluacion.count(),
    prisma.fichaPrivilegios.count(),
  ]);
  console.log(
    `\nProgramas: ${programas} · Usuarios: ${usuarios} · Matrices: ${matrices} (${privilegios} privilegios) · ` +
      `Registros: ${registros} · Evaluaciones: ${evaluaciones} · Fichas: ${fichas}`,
  );
}

main().catch((e) => {
  console.error('\nError en el seed:', e);
  process.exit(1);
});
