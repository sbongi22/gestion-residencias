import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import type { TipoAviso, TipoPrograma } from '../../generated/prisma/enums';

/** Residente o docente que puede recibir un aviso, con lo que tiene pendiente. */
export interface Candidato {
  usuarioId: number;
  apellidos: string;
  nombres: string;
  email: string;
  programa: { nombre: string; tipo: TipoPrograma } | null;
  /** Para docentes: los programas donde tiene pendientes (reemplaza a la especialidad). */
  programas?: string[];
  /** Ej. "2 evaluaciones: Turno Agosto 2026, Turno Noviembre 2026". */
  pendiente: string;
}

export interface AvisoHistorial {
  id: number;
  tipo: TipoAviso;
  fecha: Date;
  detalle: string | null;
  usuario: { id: number; apellidos: string; nombres: string };
  enviadoPor: { apellidos: string; nombres: string };
}

export interface AvisosRepository {
  pendientesDeActivacion(): Promise<Candidato[]>;
  conEvaluacionesSinConformidad(): Promise<Candidato[]>;
  conFichaSinFirmar(): Promise<Candidato[]>;
  /** Docentes activos que ya activaron su cuenta (para los avisos a docentes). */
  docentesHabilitados(
    ids: number[],
  ): Promise<{ id: number; apellidos: string; nombres: string; email: string }[]>;
  /** Último aviso de ese tipo a cada usuario: usuarioId → fecha. */
  ultimosAvisos(tipo: TipoAviso, usuarioIds: number[]): Promise<Map<number, Date>>;
  registrar(tipo: TipoAviso, usuarioId: number, enviadoPorId: number, detalle: string): Promise<void>;
  historial(limite: number): Promise<AvisoHistorial[]>;
}

/** Residentes activos con una inscripción en curso (no docentes). */
const residenteActivo = {
  activo: true,
  roles: { some: { rol: 'RESIDENTE' } },
} satisfies Prisma.UsuarioWhereInput;

const seleccionUsuario = {
  id: true,
  apellidos: true,
  nombres: true,
  email: true,
} as const;

const programaActivo = {
  where: { estado: 'ACTIVA' },
  select: { programa: { select: { nombre: true, tipo: true } } },
} as const;

export class PrismaAvisosRepository implements AvisosRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async pendientesDeActivacion(): Promise<Candidato[]> {
    const filas = await this.prisma.usuario.findMany({
      where: { ...residenteActivo, activadoEn: null },
      select: { ...seleccionUsuario, creadoEn: true, inscripciones: programaActivo },
      orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }],
    });
    return filas.map((u) => ({
      ...candidato(u),
      pendiente: 'Nunca ingresó al sistema',
    }));
  }

  async conEvaluacionesSinConformidad(): Promise<Candidato[]> {
    const filas = await this.prisma.usuario.findMany({
      where: {
        ...residenteActivo,
        activadoEn: { not: null },
        inscripciones: {
          some: { estado: 'ACTIVA', evaluaciones: { some: { estado: 'DOCENTE_CARGO_EVALUACION' } } },
        },
      },
      select: {
        ...seleccionUsuario,
        inscripciones: {
          where: { estado: 'ACTIVA' },
          select: {
            programa: { select: { nombre: true, tipo: true } },
            evaluaciones: {
              where: { estado: 'DOCENTE_CARGO_EVALUACION' },
              select: { periodo: { select: { nombre: true } } },
              orderBy: { periodo: { fechaInicio: 'asc' } },
            },
          },
        },
      },
      orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }],
    });
    return filas.map((u) => {
      const turnos = u.inscripciones.flatMap((i) =>
        i.evaluaciones.map((e) => e.periodo.nombre.replace(/ - .*$/, '')),
      );
      const cantidad = turnos.length === 1 ? '1 evaluación' : `${turnos.length} evaluaciones`;
      return { ...candidato(u), pendiente: `${cantidad}: ${turnos.join(', ')}` };
    });
  }

  async conFichaSinFirmar(): Promise<Candidato[]> {
    const filas = await this.prisma.usuario.findMany({
      where: {
        ...residenteActivo,
        activadoEn: { not: null },
        inscripciones: { some: { estado: 'ACTIVA', fichas: { some: { estado: 'PENDIENTE_FIRMA' } } } },
      },
      select: {
        ...seleccionUsuario,
        inscripciones: {
          where: { estado: 'ACTIVA' },
          select: {
            programa: { select: { nombre: true, tipo: true } },
            fichas: {
              where: { estado: 'PENDIENTE_FIRMA' },
              select: { ciclo: { select: { nombre: true } } },
            },
          },
        },
      },
      orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }],
    });
    return filas.map((u) => {
      const ficha = u.inscripciones[0]?.fichas[0];
      return { ...candidato(u), pendiente: `Ficha del ciclo ${ficha?.ciclo.nombre ?? ''}` };
    });
  }

  docentesHabilitados(ids: number[]) {
    if (ids.length === 0) return Promise.resolve([]);
    return this.prisma.usuario.findMany({
      where: {
        id: { in: ids },
        activo: true,
        activadoEn: { not: null },
        roles: { some: { rol: 'DOCENTE' } },
      },
      select: seleccionUsuario,
      orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }],
    });
  }

  async ultimosAvisos(tipo: TipoAviso, usuarioIds: number[]): Promise<Map<number, Date>> {
    if (usuarioIds.length === 0) return new Map();
    const filas = await this.prisma.aviso.groupBy({
      by: ['usuarioId'],
      where: { tipo, usuarioId: { in: usuarioIds } },
      _max: { fecha: true },
    });
    return new Map(filas.map((f) => [f.usuarioId, f._max.fecha!]));
  }

  async registrar(tipo: TipoAviso, usuarioId: number, enviadoPorId: number, detalle: string): Promise<void> {
    await this.prisma.aviso.create({ data: { tipo, usuarioId, enviadoPorId, detalle } });
  }

  historial(limite: number): Promise<AvisoHistorial[]> {
    return this.prisma.aviso.findMany({
      orderBy: { fecha: 'desc' },
      take: limite,
      select: {
        id: true,
        tipo: true,
        fecha: true,
        detalle: true,
        usuario: { select: { id: true, apellidos: true, nombres: true } },
        enviadoPor: { select: { apellidos: true, nombres: true } },
      },
    });
  }
}

function candidato(u: {
  id: number;
  apellidos: string;
  nombres: string;
  email: string;
  inscripciones: { programa: { nombre: string; tipo: TipoPrograma } }[];
}): Omit<Candidato, 'pendiente'> {
  return {
    usuarioId: u.id,
    apellidos: u.apellidos,
    nombres: u.nombres,
    email: u.email,
    programa: u.inscripciones[0]?.programa ?? null,
  };
}
