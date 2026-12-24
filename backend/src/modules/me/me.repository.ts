import type { InscripcionEvaluable } from '../../shared/domain/turnos';
import type { PrismaClient } from '../../generated/prisma/client';
import type { AlcanceTurno, EstadoEvaluacion, Rol } from '../../generated/prisma/enums';
import type { InscripcionParaEtiqueta } from '../../shared/domain/etiqueta-inscripcion';

export interface PerfilUsuario {
  id: number;
  apellidos: string;
  nombres: string;
  tratamiento: string;
  email: string;
  ultimoRolActivo: Rol | null;
  roles: { rol: Rol; esPrincipal: boolean }[];
  inscripciones: (InscripcionParaEtiqueta & { id: number })[];
}

export type InscripcionActivaResumen = InscripcionEvaluable;

export interface TurnoAbierto {
  id: number;
  nombre: string;
  alcance: AlcanceTurno;
  fechaInicio: Date;
}

export interface MeRepository {
  perfil(usuarioId: number): Promise<PerfilUsuario | null>;
  guardarUltimoRol(usuarioId: number, rol: Rol): Promise<void>;
  contarPendientesResidente(
    usuarioId: number,
  ): Promise<{ evaluacionesSinConformidad: number; fichasSinFirmar: number }>;
  /** true si cursa un programa: el JR tiene perfil docente pero no valida registros. */
  esResidenteActivo(usuarioId: number): Promise<boolean>;
  programasDelDocente(usuarioId: number): Promise<number[]>;
  /** Turnos ya iniciados (no se cierran nunca). */
  turnosAbiertos(hoy: Date): Promise<TurnoAbierto[]>;
  /** Activas y egresadas: también se adeudan evaluaciones de quien ya egresó. */
  inscripcionesActivas(): Promise<InscripcionActivaResumen[]>;
  iniciosDeCiclo(): Promise<Date[]>;
  /** Evaluaciones ya cargadas (estado distinto de NO_CARGADA) de esos turnos: "inscripcionId|periodoId". */
  evaluacionesCargadas(periodoIds: number[]): Promise<Set<string>>;
  contarRegistrosPendientes(programaIds: number[]): Promise<number>;
  contarMatricesEnBorrador(programaIds?: number[]): Promise<number>;
  contarEvaluacionesEnEstado(estado: EstadoEvaluacion): Promise<number>;
  contarFichasSinFirmar(): Promise<number>;
}

const seleccionInscripcion = {
  id: true,
  estado: true,
  anioActual: true,
  fechaInicio: true,
  fechaFinPrevista: true,
  fechaFinReal: true,
  programa: {
    select: {
      id: true,
      nombre: true,
      tipo: true,
      programaBaseId: true,
      aniosEnProgramaBase: true,
      programaBase: { select: { nombre: true } },
    },
  },
} as const;

export class PrismaMeRepository implements MeRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async perfil(usuarioId: number): Promise<PerfilUsuario | null> {
    return this.prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: {
        id: true,
        apellidos: true,
        nombres: true,
        tratamiento: true,
        email: true,
        ultimoRolActivo: true,
        roles: { select: { rol: true, esPrincipal: true } },
        inscripciones: { select: seleccionInscripcion, orderBy: { fechaInicio: 'desc' } },
      },
    });
  }

  async guardarUltimoRol(usuarioId: number, rol: Rol): Promise<void> {
    await this.prisma.usuario.update({ where: { id: usuarioId }, data: { ultimoRolActivo: rol } });
  }

  async contarPendientesResidente(usuarioId: number) {
    const activa = { residenteId: usuarioId, estado: 'ACTIVA' as const };
    const [evaluacionesSinConformidad, fichasSinFirmar] = await Promise.all([
      this.prisma.evaluacion.count({ where: { estado: 'DOCENTE_CARGO_EVALUACION', inscripcion: activa } }),
      this.prisma.fichaPrivilegios.count({ where: { estado: 'PENDIENTE_FIRMA', inscripcion: activa } }),
    ]);
    return { evaluacionesSinConformidad, fichasSinFirmar };
  }

  async esResidenteActivo(usuarioId: number): Promise<boolean> {
    return (await this.prisma.inscripcion.count({ where: { residenteId: usuarioId, estado: 'ACTIVA' } })) > 0;
  }

  async programasDelDocente(usuarioId: number): Promise<number[]> {
    const filas = await this.prisma.programaDocente.findMany({
      where: { docenteId: usuarioId, programa: { activo: true } },
      select: { programaId: true },
    });
    return filas.map((f) => f.programaId);
  }

  turnosAbiertos(hoy: Date): Promise<TurnoAbierto[]> {
    return this.prisma.periodoEvaluacion.findMany({
      where: { fechaInicio: { lte: hoy } },
      select: { id: true, nombre: true, alcance: true, fechaInicio: true },
    });
  }

  async iniciosDeCiclo(): Promise<Date[]> {
    const ciclos = await this.prisma.cicloLectivo.findMany({ select: { fechaInicio: true } });
    return ciclos.map((c) => c.fechaInicio);
  }

  inscripcionesActivas(): Promise<InscripcionActivaResumen[]> {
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
    if (periodoIds.length === 0) return new Set();
    const filas = await this.prisma.evaluacion.findMany({
      where: { periodoId: { in: periodoIds }, estado: { not: 'NO_CARGADA' } },
      select: { inscripcionId: true, periodoId: true },
    });
    return new Set(filas.map((f) => `${f.inscripcionId}|${f.periodoId}`));
  }

  contarRegistrosPendientes(programaIds: number[]): Promise<number> {
    return this.prisma.registroProcedimiento.count({
      where: {
        estado: 'PENDIENTE',
        programaResponsableId: { in: programaIds },
        inscripcion: { estado: 'ACTIVA' },
      },
    });
  }

  contarMatricesEnBorrador(programaIds?: number[]): Promise<number> {
    return this.prisma.matrizPrivilegios.count({
      where: {
        estado: 'BORRADOR',
        ...(programaIds ? { programaId: { in: programaIds } } : {}),
      },
    });
  }

  contarEvaluacionesEnEstado(estado: EstadoEvaluacion): Promise<number> {
    return this.prisma.evaluacion.count({ where: { estado, inscripcion: { estado: 'ACTIVA' } } });
  }

  contarFichasSinFirmar(): Promise<number> {
    return this.prisma.fichaPrivilegios.count({
      where: { estado: 'PENDIENTE_FIRMA', inscripcion: { estado: 'ACTIVA' } },
    });
  }
}
