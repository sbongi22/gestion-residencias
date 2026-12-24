import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import type { AlcanceTurno, EstadoEvaluacion } from '../../generated/prisma/enums';
import type { InscripcionParaEtiqueta } from '../../shared/domain/etiqueta-inscripcion';
import type { CriterioPuntuable, RespuestaValida } from './dominio/puntaje';

// ------------------------------------------------------------------ Tipos

export interface CriterioCompleto extends CriterioPuntuable {
  descripcion: string;
  orden: number;
  opciones: { id: number; letra: string; descripcion: string; puntos: number }[];
}

export interface PlantillaEvaluacionCompleta {
  id: number;
  nombre: string;
  version: string;
  activa: boolean;
  criterios: CriterioCompleto[];
}

export interface Turno {
  id: number;
  mes: number;
  nombre: string;
  anioAcademico: number;
  alcance: AlcanceTurno;
  fechaInicio: Date;
  /** Cuándo lo abrió Docencia. */
  creadoEn: Date;
}

const seleccionInscripcion = {
  id: true,
  residenteId: true,
  estado: true,
  anioActual: true,
  fechaInicio: true,
  fechaFinPrevista: true,
  fechaFinReal: true,
  residente: { select: { id: true, apellidos: true, nombres: true, numeroDocumento: true } },
  programa: {
    select: {
      id: true,
      nombre: true,
      tipo: true,
      duracionAnios: true,
      tieneJefeResidentes: true,
      programaBaseId: true,
      aniosEnProgramaBase: true,
      programaBase: { select: { nombre: true } },
    },
  },
} as const satisfies Prisma.InscripcionSelect;

export type InscripcionParaEvaluar = Prisma.InscripcionGetPayload<{ select: typeof seleccionInscripcion }> &
  InscripcionParaEtiqueta;

const seleccionEvaluacion = {
  id: true,
  inscripcionId: true,
  periodoId: true,
  plantillaId: true,
  programaResponsableId: true,
  evaluadorId: true,
  anioCursado: true,
  fortalezas: true,
  debilidades: true,
  planMejoras: true,
  observacionResidente: true,
  puntajeTotal: true,
  estado: true,
  fechaEnvio: true,
  fechaConformidad: true,
  fechaImpresion: true,
  actualizadoEn: true,
  periodo: {
    select: {
      id: true,
      mes: true,
      nombre: true,
      anioAcademico: true,
      alcance: true,
      fechaInicio: true,
    },
  },
  programaResponsable: { select: { id: true, nombre: true, tipo: true } },
  evaluador: { select: { id: true, apellidos: true, nombres: true, tratamiento: true } },
  inscripcion: { select: seleccionInscripcion },
  respuestas: { select: { criterioId: true, opcionId: true, realizado: true } },
  reaperturas: {
    orderBy: { fecha: 'desc' },
    select: { motivo: true, fecha: true, habilitadaPor: { select: { apellidos: true, nombres: true } } },
  },
} as const satisfies Prisma.EvaluacionSelect;

export type EvaluacionCompleta = Prisma.EvaluacionGetPayload<{ select: typeof seleccionEvaluacion }>;

export interface FiltroEvaluaciones {
  ids?: number[];
  periodoId?: number;
  programaIds?: number[];
  inscripcionId?: number;
  estado?: EstadoEvaluacion;
  estados?: EstadoEvaluacion[];
  buscar?: string;
  /** true: ya impresas; false: cerradas que faltan imprimir. */
  impresa?: boolean;
}

export interface DatosBorrador {
  inscripcionId: number;
  periodoId: number;
  plantillaId: number;
  programaResponsableId: number;
  anioCursado: string;
  evaluadorId: number;
  fortalezas: string | null;
  debilidades: string | null;
  planMejoras: string | null;
  respuestas: RespuestaValida[];
  /** Si viene, la evaluación queda enviada con este puntaje. */
  envio: { puntajeTotal: number } | null;
}

export interface DatosTurno {
  mes: number;
  nombre: string;
  anioAcademico: number;
  alcance: AlcanceTurno;
  fechaInicio: Date;
}

// ------------------------------------------------------------------ Contrato

export interface EvaluacionesRepository {
  plantillaActiva(): Promise<PlantillaEvaluacionCompleta>;
  plantilla(id: number): Promise<PlantillaEvaluacionCompleta | null>;
  plantillas(): Promise<
    (Omit<PlantillaEvaluacionCompleta, 'criterios'> & { cantidadEvaluaciones: number })[]
  >;

  turnos(alcances?: AlcanceTurno[]): Promise<Turno[]>;
  turno(id: number): Promise<Turno | null>;
  /** Abre un turno; null si ya existía. */
  crearTurno(datos: DatosTurno): Promise<Turno | null>;
  contarEvaluacionesPorTurno(): Promise<Map<number, number>>;
  /** Fechas de inicio de los ciclos lectivos (para saber qué año cursaba alguien en un turno pasado). */
  iniciosDeCiclo(): Promise<Date[]>;

  programasDelDocente(docenteId: number): Promise<{ id: number; tipo: string }[]>;
  inscripcion(id: number): Promise<InscripcionParaEvaluar | null>;
  inscripcionesActivas(): Promise<InscripcionParaEvaluar[]>;
  /** Activas y egresadas (un docente puede deber evaluaciones de alguien que ya egresó). */
  inscripcionesEvaluables(): Promise<InscripcionParaEvaluar[]>;

  evaluacion(id: number): Promise<EvaluacionCompleta | null>;
  evaluacionDe(inscripcionId: number, periodoId: number): Promise<EvaluacionCompleta | null>;
  listar(
    filtro: FiltroEvaluaciones,
    pagina?: { saltar: number; tomar: number },
  ): Promise<EvaluacionCompleta[]>;
  contar(filtro: FiltroEvaluaciones): Promise<number>;

  /**
   * Crea o actualiza la evaluación mientras siga NO_CARGADA (si otro la envió en el medio,
   * devuelve null) y reemplaza las respuestas.
   */
  guardarBorrador(datos: DatosBorrador): Promise<number | null>;
  /** DOCENTE_CARGO_EVALUACION → EVALUACION_CERRADA; devuelve false si cambió de estado en el medio. */
  darConformidad(id: number, observacion: string): Promise<boolean>;
  /** DOCENTE_CARGO_EVALUACION → NO_CARGADA, guardando quién y por qué. */
  reabrir(id: number, adminId: number, motivo: string): Promise<boolean>;
  /** Marca como impresas las cerradas que todavía no lo estaban (conserva la primera fecha). */
  marcarImpresas(ids: number[], fecha: Date): Promise<number>;
  desmarcarImpresa(id: number): Promise<boolean>;
}

// ------------------------------------------------------------------ Implementación

const seleccionPlantilla = {
  id: true,
  nombre: true,
  version: true,
  activa: true,
  criterios: {
    orderBy: { orden: 'asc' },
    select: {
      id: true,
      numero: true,
      titulo: true,
      descripcion: true,
      tipo: true,
      orden: true,
      opciones: {
        orderBy: { letra: 'asc' },
        select: { id: true, letra: true, descripcion: true, puntos: true },
      },
    },
  },
} as const satisfies Prisma.PlantillaEvaluacionSelect;

const seleccionTurno = {
  id: true,
  mes: true,
  nombre: true,
  anioAcademico: true,
  alcance: true,
  fechaInicio: true,
  creadoEn: true,
} as const;

function donde(f: FiltroEvaluaciones): Prisma.EvaluacionWhereInput {
  return {
    id: f.ids ? { in: f.ids } : undefined,
    periodoId: f.periodoId,
    inscripcionId: f.inscripcionId,
    programaResponsableId: f.programaIds ? { in: f.programaIds } : undefined,
    estado:
      f.impresa === false ? 'EVALUACION_CERRADA' : (f.estado ?? (f.estados ? { in: f.estados } : undefined)),
    fechaImpresion: f.impresa === undefined ? undefined : f.impresa ? { not: null } : null,
    inscripcion: f.buscar
      ? {
          residente: {
            OR: [
              { numeroDocumento: { contains: f.buscar.replace(/\D/g, '') || f.buscar } },
              { apellidos: { contains: f.buscar, mode: 'insensitive' } },
              { nombres: { contains: f.buscar, mode: 'insensitive' } },
            ],
          },
        }
      : undefined,
  };
}

export class PrismaEvaluacionesRepository implements EvaluacionesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async plantillaActiva() {
    return this.prisma.plantillaEvaluacion.findFirstOrThrow({
      where: { activa: true },
      orderBy: { version: 'desc' },
      select: seleccionPlantilla,
    });
  }

  plantilla(id: number) {
    return this.prisma.plantillaEvaluacion.findUnique({ where: { id }, select: seleccionPlantilla });
  }

  async plantillas() {
    const filas = await this.prisma.plantillaEvaluacion.findMany({
      orderBy: [{ activa: 'desc' }, { version: 'desc' }],
      select: {
        id: true,
        nombre: true,
        version: true,
        activa: true,
        _count: { select: { evaluaciones: true } },
      },
    });
    return filas.map(({ _count, ...p }) => ({ ...p, cantidadEvaluaciones: _count.evaluaciones }));
  }

  turnos(alcances?: AlcanceTurno[]) {
    return this.prisma.periodoEvaluacion.findMany({
      where: alcances ? { alcance: { in: alcances } } : undefined,
      orderBy: [{ fechaInicio: 'desc' }, { alcance: 'asc' }],
      select: seleccionTurno,
    });
  }

  turno(id: number) {
    return this.prisma.periodoEvaluacion.findUnique({ where: { id }, select: seleccionTurno });
  }

  async crearTurno(d: DatosTurno) {
    const existe = await this.prisma.periodoEvaluacion.findUnique({
      where: {
        anioAcademico_alcance_mes: { anioAcademico: d.anioAcademico, alcance: d.alcance, mes: d.mes },
      },
      select: { id: true },
    });
    return existe ? null : this.prisma.periodoEvaluacion.create({ data: d, select: seleccionTurno });
  }

  async contarEvaluacionesPorTurno() {
    const grupos = await this.prisma.evaluacion.groupBy({ by: ['periodoId'], _count: { _all: true } });
    return new Map(grupos.map((g) => [g.periodoId, g._count._all]));
  }

  async iniciosDeCiclo() {
    const ciclos = await this.prisma.cicloLectivo.findMany({ select: { fechaInicio: true } });
    return ciclos.map((c) => c.fechaInicio);
  }

  async programasDelDocente(docenteId: number) {
    const filas = await this.prisma.programaDocente.findMany({
      where: { docenteId, programa: { activo: true } },
      select: { programa: { select: { id: true, tipo: true } } },
    });
    return filas.map((f) => f.programa);
  }

  inscripcion(id: number) {
    return this.prisma.inscripcion.findUnique({ where: { id }, select: seleccionInscripcion });
  }

  inscripcionesActivas() {
    return this.prisma.inscripcion.findMany({ where: { estado: 'ACTIVA' }, select: seleccionInscripcion });
  }

  inscripcionesEvaluables() {
    return this.prisma.inscripcion.findMany({
      where: { estado: { in: ['ACTIVA', 'EGRESADO'] } },
      select: seleccionInscripcion,
    });
  }

  evaluacion(id: number) {
    return this.prisma.evaluacion.findUnique({ where: { id }, select: seleccionEvaluacion });
  }

  evaluacionDe(inscripcionId: number, periodoId: number) {
    return this.prisma.evaluacion.findUnique({
      where: { inscripcionId_periodoId: { inscripcionId, periodoId } },
      select: seleccionEvaluacion,
    });
  }

  listar(filtro: FiltroEvaluaciones, pagina?: { saltar: number; tomar: number }) {
    return this.prisma.evaluacion.findMany({
      where: donde(filtro),
      select: seleccionEvaluacion,
      orderBy: [
        { periodo: { fechaInicio: 'desc' } },
        { inscripcion: { residente: { apellidos: 'asc' } } },
        { inscripcion: { residente: { nombres: 'asc' } } },
      ],
      skip: pagina?.saltar,
      take: pagina?.tomar,
    });
  }

  contar(filtro: FiltroEvaluaciones) {
    return this.prisma.evaluacion.count({ where: donde(filtro) });
  }

  async guardarBorrador(d: DatosBorrador) {
    return this.prisma.$transaction(async (tx) => {
      const datos = {
        evaluadorId: d.evaluadorId,
        fortalezas: d.fortalezas,
        debilidades: d.debilidades,
        planMejoras: d.planMejoras,
        ...(d.envio
          ? {
              estado: 'DOCENTE_CARGO_EVALUACION' as const,
              puntajeTotal: d.envio.puntajeTotal,
              fechaEnvio: new Date(),
            }
          : { puntajeTotal: null }),
      };
      const existente = await tx.evaluacion.findUnique({
        where: { inscripcionId_periodoId: { inscripcionId: d.inscripcionId, periodoId: d.periodoId } },
        select: { id: true },
      });
      let id: number;
      if (existente) {
        // Solo si sigue NO_CARGADA: dos docentes guardando a la vez no pisan una evaluación enviada
        const r = await tx.evaluacion.updateMany({
          where: { id: existente.id, estado: 'NO_CARGADA' },
          data: datos,
        });
        if (r.count === 0) return null;
        id = existente.id;
        await tx.respuestaCriterio.deleteMany({ where: { evaluacionId: id } });
      } else {
        id = (
          await tx.evaluacion.create({
            data: {
              inscripcionId: d.inscripcionId,
              periodoId: d.periodoId,
              plantillaId: d.plantillaId,
              programaResponsableId: d.programaResponsableId,
              anioCursado: d.anioCursado,
              ...datos,
            },
            select: { id: true },
          })
        ).id;
      }
      if (d.respuestas.length > 0) {
        await tx.respuestaCriterio.createMany({
          data: d.respuestas.map((r) => ({ evaluacionId: id, ...r })),
        });
      }
      return id;
    });
  }

  async darConformidad(id: number, observacion: string) {
    const r = await this.prisma.evaluacion.updateMany({
      where: { id, estado: 'DOCENTE_CARGO_EVALUACION' },
      data: { estado: 'EVALUACION_CERRADA', observacionResidente: observacion, fechaConformidad: new Date() },
    });
    return r.count === 1;
  }

  async marcarImpresas(ids: number[], fecha: Date) {
    if (ids.length === 0) return 0;
    const r = await this.prisma.evaluacion.updateMany({
      where: { id: { in: ids }, estado: 'EVALUACION_CERRADA', fechaImpresion: null },
      data: { fechaImpresion: fecha },
    });
    return r.count;
  }

  async desmarcarImpresa(id: number) {
    const r = await this.prisma.evaluacion.updateMany({
      where: { id, fechaImpresion: { not: null } },
      data: { fechaImpresion: null },
    });
    return r.count === 1;
  }

  async reabrir(id: number, adminId: number, motivo: string) {
    return this.prisma.$transaction(async (tx) => {
      const r = await tx.evaluacion.updateMany({
        where: { id, estado: 'DOCENTE_CARGO_EVALUACION' },
        data: { estado: 'NO_CARGADA', fechaEnvio: null, puntajeTotal: null },
      });
      if (r.count === 0) return false;
      await tx.reaperturaEvaluacion.create({ data: { evaluacionId: id, habilitadaPorId: adminId, motivo } });
      return true;
    });
  }
}
