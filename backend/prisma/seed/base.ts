import type { AlcanceTurno } from '../../src/generated/prisma/enums';
import { MESES_TURNO, nombreTurno } from '../../src/shared/domain/turnos';
// Datos de referencia: configuración, catálogos, ciclos, turnos, plantillas y programas.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { PLANTILLA_CONSTANCIA_POR_DEFECTO } from '../../src/shared/domain/constancia';
import { fecha } from '../../src/shared/domain/fechas';
import { clavePrograma, type ContextoSeed } from './contexto';
import { CONFIGURACION_DEMO, TIPOS_ACTIVIDAD, TIPOS_ASISTENCIA } from './datos/catalogos';
import { CRITERIOS, LETRAS, PLANTILLA_EVALUACION } from './datos/plantilla-evaluacion';
import { PLANTILLAS_REGISTRO } from './datos/plantillas-registro';
import { denominacionPorDefecto } from '../../src/modules/programas/denominacion';
import { PROGRAMAS } from './datos/programas';

export interface ProgramaJson {
  programa: string;
  tipo: 'RESIDENCIA_BASICA' | 'RESIDENCIA_POSTBASICA' | 'FELLOWSHIP';
  archivo_origen: string;
  servicio: string;
  duracion_en_documento: string;
  anios: string[];
  secciones: {
    titulo: string;
    privilegios: { texto: string; subgrupo?: string; niveles: Record<string, number | string> }[];
  }[];
  observaciones: string[];
}

export interface PrivilegiosJson {
  programas: ProgramaJson[];
  programas_sin_documento_de_privilegios: string[];
}

export function leerPrivilegiosJson(): PrivilegiosJson {
  return JSON.parse(readFileSync(join(__dirname, '..', 'seed-data', 'privilegios.json'), 'utf8'));
}

/** Vacía todas las tablas (salvo el historial de migraciones) para que el seed se pueda repetir. */
export async function limpiarBase(prisma: PrismaClient): Promise<void> {
  const tablas = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tablas.length === 0) return;
  const lista = tablas.map((t) => `"public"."${t.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${lista} RESTART IDENTITY CASCADE`);
}

export async function cargarConfiguracionYCatalogos(ctx: ContextoSeed): Promise<void> {
  const { prisma } = ctx;
  await prisma.configuracionInstitucional.create({
    data: { id: 1, ...CONFIGURACION_DEMO, plantillaConstancia: PLANTILLA_CONSTANCIA_POR_DEFECTO },
  });

  for (const [orden, nombre] of TIPOS_ACTIVIDAD.entries()) {
    const t = await prisma.tipoActividad.create({ data: { nombre, orden } });
    ctx.tiposActividad.push(t.id);
  }
  for (const [orden, nombre] of TIPOS_ASISTENCIA.entries()) {
    const t = await prisma.tipoAsistencia.create({ data: { nombre, orden, esPorDefecto: orden === 0 } });
    ctx.tiposAsistencia.push(t.id);
  }
}

export async function cargarCiclosYTurnos(ctx: ContextoSeed): Promise<void> {
  const { prisma } = ctx;
  const anterior = await prisma.cicloLectivo.create({
    data: {
      nombre: '2025-2026',
      fechaInicio: fecha('2025-09-01'),
      fechaFin: fecha('2026-08-31'),
      estado: 'CERRADO',
      cerradoEn: new Date('2026-08-31T21:00:00Z'),
    },
  });
  const actual = await prisma.cicloLectivo.create({
    data: {
      nombre: '2026-2027',
      fechaInicio: fecha('2026-09-01'),
      fechaFin: fecha('2027-08-31'),
      estado: 'ACTIVO',
    },
  });
  // El próximo, con sus fechas cargadas: ese día todos pasan de año solos
  await prisma.cicloLectivo.create({
    data: {
      nombre: '2027-2028',
      fechaInicio: fecha('2027-09-01'),
      fechaFin: fecha('2028-08-31'),
      estado: 'EN_PREPARACION',
    },
  });
  ctx.ciclos = { anterior: anterior.id, actual: actual.id };

  // Turnos fijos: residencias en febrero, mayo, agosto y noviembre; fellowships en febrero y julio.
  // Docencia los abre de a uno y no se cierran. La clave "RESIDENCIAS|4" es el 4.º turno del año.
  // El de julio de fellows queda sin abrir para probar "Abrir turno".
  for (const [alcance, meses] of Object.entries(MESES_TURNO) as [AlcanceTurno, number[]][]) {
    for (const [i, mes] of meses.entries()) {
      if (alcance === 'FELLOWSHIPS' && mes === 7) continue;
      const creado = await prisma.periodoEvaluacion.create({
        data: {
          mes,
          nombre: nombreTurno(alcance, mes, 2026),
          anioAcademico: 2026,
          alcance,
          fechaInicio: new Date(Date.UTC(2026, mes - 1, 1)),
          // Como si Docencia lo hubiera abierto el primer día hábil del mes
          creadoEn: new Date(Date.UTC(2026, mes - 1, 2, 12)),
        },
      });
      ctx.turnos.set(`${alcance}|${i + 1}`, creado.id);
    }
  }
}

export async function cargarPlantillaEvaluacion(ctx: ContextoSeed): Promise<void> {
  const plantilla = await ctx.prisma.plantillaEvaluacion.create({ data: PLANTILLA_EVALUACION });
  ctx.plantillaEvaluacionId = plantilla.id;

  for (const [orden, c] of CRITERIOS.entries()) {
    const criterio = await ctx.prisma.criterioEvaluacion.create({
      data: {
        plantillaId: plantilla.id,
        numero: c.numero,
        titulo: c.titulo,
        descripcion: c.descripcion,
        tipo: c.tipo,
        orden: orden + 1,
        opciones: c.opciones
          ? { create: c.opciones.map((descripcion, i) => ({ letra: LETRAS[i], descripcion, puntos: i + 1 })) }
          : undefined,
      },
      include: { opciones: true },
    });
    ctx.criterios.set(c.numero, {
      id: criterio.id,
      tipo: c.tipo,
      opciones: new Map(criterio.opciones.map((o) => [o.letra, { id: o.id, puntos: o.puntos }])),
    });
  }
}

export async function cargarPlantillasRegistro(ctx: ContextoSeed): Promise<void> {
  for (const p of PLANTILLAS_REGISTRO) {
    const plantilla = await ctx.prisma.plantillaRegistro.create({
      data: {
        nombre: p.nombre,
        descripcion: p.descripcion,
        esGeneral: p.esGeneral ?? false,
        duplicadaDeId: p.duplicadaDe ? ctx.plantillasRegistro.get(p.duplicadaDe) : undefined,
      },
    });
    ctx.plantillasRegistro.set(p.nombre, plantilla.id);

    for (const [ordenSeccion, s] of p.secciones.entries()) {
      const seccion = await ctx.prisma.seccionRegistro.create({
        data: { plantillaId: plantilla.id, titulo: s.titulo, orden: ordenSeccion + 1 },
      });
      for (const [orden, c] of s.campos.entries()) {
        const campo = await ctx.prisma.campoRegistro.create({
          data: {
            seccionId: seccion.id,
            clave: c.clave,
            etiqueta: c.etiqueta,
            tipo: c.tipo,
            obligatorio: c.obligatorio ?? false,
            sensible: c.sensible ?? false,
            esProcedimiento: c.esProcedimiento ?? true,
            ayuda: c.ayuda,
            opciones: c.opciones,
            orden: orden + 1,
            condicionCampoId: c.condicion
              ? ctx.camposRegistro.get(`${p.nombre}.${c.condicion.campo}`)
              : undefined,
            condicionValores: c.condicion?.valores ?? [],
          },
        });
        ctx.camposRegistro.set(`${p.nombre}.${c.clave}`, campo.id);
      }
    }
  }
}

export async function cargarProgramas(ctx: ContextoSeed, json: PrivilegiosJson): Promise<void> {
  const porClave = new Map(json.programas.map((p) => [clavePrograma(p.programa, p.tipo), p]));
  const general = ctx.plantillasRegistro.get('General')!;

  // Primero los programas, después se resuelven los programas base.
  for (const p of PROGRAMAS) {
    const doc = porClave.get(clavePrograma(p.nombre, p.tipo));
    const plantillaRegistroId = p.plantilla ? ctx.plantillasRegistro.get(p.plantilla)! : general;
    const creado = await ctx.prisma.programa.create({
      data: {
        nombre: p.nombre,
        tipo: p.tipo,
        duracionAnios: p.duracionAnios,
        tieneJefeResidentes: doc?.anios.includes('JR') ?? false,
        servicio: doc?.servicio,
        denominacionConstancia: denominacionPorDefecto(p.nombre, p.tipo),
        plantillaRegistroId,
      },
    });
    ctx.programas.set(clavePrograma(p.nombre, p.tipo), {
      id: creado.id,
      nombre: creado.nombre,
      tipo: creado.tipo,
      duracionAnios: creado.duracionAnios,
      tieneJefeResidentes: creado.tieneJefeResidentes,
      programaBaseId: null,
      aniosEnProgramaBase: 1,
      plantillaRegistroId,
    });
  }

  for (const p of PROGRAMAS.filter((x) => x.programaBase)) {
    const cargado = ctx.programas.get(clavePrograma(p.nombre, p.tipo))!;
    const base = ctx.programas.get(clavePrograma(p.programaBase!, 'RESIDENCIA_BASICA'))!;
    await ctx.prisma.programa.update({ where: { id: cargado.id }, data: { programaBaseId: base.id } });
    cargado.programaBaseId = base.id;
  }
}
