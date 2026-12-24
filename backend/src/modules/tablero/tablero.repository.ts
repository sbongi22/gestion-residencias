import type { PrismaClient } from '../../generated/prisma/client';
import type { EstadoEvaluacion, EstadoMatriz, TipoPrograma } from '../../generated/prisma/enums';
import type { InscripcionEvaluable, TurnoBasico } from '../../shared/domain/turnos';

export interface ProgramaTablero {
  id: number;
  nombre: string;
  tipo: TipoPrograma;
  docentes: { id: number; tratamiento: string; apellidos: string; nombres: string }[];
}

export interface Conteo {
  programaId: number;
  cantidad: number;
}

/** Consultas del tablero de seguimiento (solo lectura). */
export interface TableroRepository {
  turnosIniciados(hoy: Date): Promise<TurnoBasico[]>;
  iniciosDeCiclo(): Promise<Date[]>;
  inscripcionesEvaluables(): Promise<InscripcionEvaluable[]>;
  /** Claves "inscripcionId|periodoId" de las evaluaciones ya enviadas. */
  evaluacionesCargadas(periodoIds: number[]): Promise<Set<string>>;
  evaluacionesPorEstado(periodoIds: number[], estado: EstadoEvaluacion): Promise<Conteo[]>;
  registrosPendientes(): Promise<Conteo[]>;
  fichasSinFirmar(): Promise<Conteo[]>;
  ultimaMatrizPorPrograma(): Promise<Map<number, EstadoMatriz>>;
  programasActivos(): Promise<ProgramaTablero[]>;
  /** Docentes que además cursan un programa (jefes de residentes): no validan registros ni matrices. */
  jefesDeResidentes(): Promise<Set<number>>;
}

export class PrismaTableroRepository implements TableroRepository {
  constructor(private readonly prisma: PrismaClient) {}

  turnosIniciados(hoy: Date): Promise<TurnoBasico[]> {
    return this.prisma.periodoEvaluacion.findMany({
      where: { fechaInicio: { lte: hoy } },
      select: { id: true, nombre: true, alcance: true, fechaInicio: true },
      orderBy: [{ fechaInicio: 'desc' }, { alcance: 'asc' }],
    });
  }

  async iniciosDeCiclo(): Promise<Date[]> {
    const ciclos = await this.prisma.cicloLectivo.findMany({ select: { fechaInicio: true } });
    return ciclos.map((c) => c.fechaInicio);
  }

  inscripcionesEvaluables(): Promise<InscripcionEvaluable[]> {
    return this.prisma.inscripcion.findMany({
      where: { estado: { in: ['ACTIVA', 'EGRESADO'] } },
      select: {
        id: true,
        residenteId: true,
        estado: true,
        anioActual: true,
        fechaInicio: true,
        fechaFinReal: true,
        programa: {
          select: {
            id: true,
            tipo: true,
            duracionAnios: true,
            tieneJefeResidentes: true,
            programaBaseId: true,
            aniosEnProgramaBase: true,
          },
        },
      },
    });
  }

  async evaluacionesCargadas(periodoIds: number[]): Promise<Set<string>> {
    const filas = await this.prisma.evaluacion.findMany({
      where: { periodoId: { in: periodoIds }, estado: { not: 'NO_CARGADA' } },
      select: { inscripcionId: true, periodoId: true },
    });
    return new Set(filas.map((f) => `${f.inscripcionId}|${f.periodoId}`));
  }

  async evaluacionesPorEstado(periodoIds: number[], estado: EstadoEvaluacion): Promise<Conteo[]> {
    const filas = await this.prisma.evaluacion.groupBy({
      by: ['programaResponsableId'],
      // Sin conformidad: solo de quienes siguen cursando (como el contador de la tarjeta)
      where: {
        periodoId: { in: periodoIds },
        estado,
        ...(estado === 'DOCENTE_CARGO_EVALUACION' ? { inscripcion: { estado: 'ACTIVA' as const } } : {}),
      },
      _count: { _all: true },
    });
    return filas.map((f) => ({ programaId: f.programaResponsableId, cantidad: f._count._all }));
  }

  async registrosPendientes(): Promise<Conteo[]> {
    const filas = await this.prisma.registroProcedimiento.groupBy({
      by: ['programaResponsableId'],
      where: { estado: 'PENDIENTE', inscripcion: { estado: 'ACTIVA' } },
      _count: { _all: true },
    });
    return filas.map((f) => ({ programaId: f.programaResponsableId, cantidad: f._count._all }));
  }

  async fichasSinFirmar(): Promise<Conteo[]> {
    const fichas = await this.prisma.fichaPrivilegios.findMany({
      where: { estado: 'PENDIENTE_FIRMA', inscripcion: { estado: 'ACTIVA' } },
      select: { inscripcion: { select: { programaId: true } } },
    });
    const porPrograma = new Map<number, number>();
    for (const f of fichas)
      porPrograma.set(f.inscripcion.programaId, (porPrograma.get(f.inscripcion.programaId) ?? 0) + 1);
    return [...porPrograma].map(([programaId, cantidad]) => ({ programaId, cantidad }));
  }

  async ultimaMatrizPorPrograma(): Promise<Map<number, EstadoMatriz>> {
    const matrices = await this.prisma.matrizPrivilegios.findMany({
      select: { programaId: true, estado: true },
      orderBy: { version: 'desc' },
    });
    const ultima = new Map<number, EstadoMatriz>();
    for (const m of matrices) if (!ultima.has(m.programaId)) ultima.set(m.programaId, m.estado);
    return ultima;
  }

  async programasActivos(): Promise<ProgramaTablero[]> {
    const programas = await this.prisma.programa.findMany({
      where: { activo: true },
      select: {
        id: true,
        nombre: true,
        tipo: true,
        docentes: {
          where: { docente: { activo: true } },
          select: { docente: { select: { id: true, tratamiento: true, apellidos: true, nombres: true } } },
        },
      },
      orderBy: { nombre: 'asc' },
    });
    return programas.map((p) => ({ ...p, docentes: p.docentes.map((d) => d.docente) }));
  }

  async jefesDeResidentes(): Promise<Set<number>> {
    const filas = await this.prisma.inscripcion.findMany({
      where: { estado: 'ACTIVA', residente: { roles: { some: { rol: 'DOCENTE' } } } },
      select: { residenteId: true },
    });
    return new Set(filas.map((f) => f.residenteId));
  }
}
