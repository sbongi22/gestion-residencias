import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import type { EstadoInscripcion, Rol, TipoPrograma } from '../../generated/prisma/enums';
import type { ListarInscripcionesDto } from './inscripciones.dto';

const seleccionInscripcion = {
  id: true,
  cohorte: true,
  estado: true,
  anioActual: true,
  fechaInicio: true,
  fechaFinPrevista: true,
  fechaFinReal: true,
  motivoBaja: true,
  proximoJR: true,
  cicloIngreso: { select: { id: true, nombre: true } },
  residente: { select: { id: true, numeroDocumento: true, apellidos: true, nombres: true } },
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

export type InscripcionCompleta = Prisma.InscripcionGetPayload<{ select: typeof seleccionInscripcion }>;

export interface NuevaInscripcion {
  residenteId: number;
  programaId: number;
  cicloIngresoId: number | null;
  cohorte: number;
  fechaInicio: Date;
  fechaFinPrevista: Date;
  anioActual: string;
}

export interface InscripcionesRepository {
  listar(filtros: ListarInscripcionesDto): Promise<{ items: InscripcionCompleta[]; total: number }>;
  obtener(id: number): Promise<InscripcionCompleta | null>;
  residente(id: number): Promise<{ id: number; activo: boolean; roles: Rol[] } | null>;
  programa(id: number): Promise<{
    id: number;
    activo: boolean;
    tipo: TipoPrograma;
    duracionAnios: number;
    tieneJefeResidentes: boolean;
  } | null>;
  tieneActiva(residenteId: number): Promise<boolean>;
  cicloActivoId(): Promise<number | null>;
  crear(datos: NuevaInscripcion): Promise<{ id: number }>;
  actualizar(
    id: number,
    datos: Partial<{
      anioActual: string;
      estado: EstadoInscripcion;
      fechaFinReal: Date;
      motivoBaja: string;
      proximoJR: boolean;
    }>,
  ): Promise<void>;
  /** Activas del último año de su programa o JR: las que suelen egresar. */
  candidatasAEgreso(): Promise<InscripcionCompleta[]>;
}

export class PrismaInscripcionesRepository implements InscripcionesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listar({ programaId, estado, q, pagina, porPagina }: ListarInscripcionesDto) {
    const where: Prisma.InscripcionWhereInput = {
      ...(programaId ? { programaId } : {}),
      ...(estado ? { estado } : {}),
      ...(q
        ? {
            residente: {
              OR: [
                { apellidos: { contains: q, mode: 'insensitive' } },
                { nombres: { contains: q, mode: 'insensitive' } },
                { numeroDocumento: { contains: q.replace(/\./g, '') } },
              ],
            },
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.inscripcion.findMany({
        where,
        select: seleccionInscripcion,
        orderBy: [{ estado: 'asc' }, { residente: { apellidos: 'asc' } }, { fechaInicio: 'desc' }],
        skip: (pagina - 1) * porPagina,
        take: porPagina,
      }),
      this.prisma.inscripcion.count({ where }),
    ]);
    return { items, total };
  }

  obtener(id: number): Promise<InscripcionCompleta | null> {
    return this.prisma.inscripcion.findUnique({ where: { id }, select: seleccionInscripcion });
  }

  async residente(id: number) {
    const u = await this.prisma.usuario.findUnique({
      where: { id },
      select: { id: true, activo: true, roles: { select: { rol: true } } },
    });
    return u && { id: u.id, activo: u.activo, roles: u.roles.map((r) => r.rol) };
  }

  programa(id: number) {
    return this.prisma.programa.findUnique({
      where: { id },
      select: { id: true, activo: true, tipo: true, duracionAnios: true, tieneJefeResidentes: true },
    });
  }

  async tieneActiva(residenteId: number): Promise<boolean> {
    return (await this.prisma.inscripcion.count({ where: { residenteId, estado: 'ACTIVA' } })) > 0;
  }

  async cicloActivoId(): Promise<number | null> {
    const c = await this.prisma.cicloLectivo.findFirst({ where: { estado: 'ACTIVO' }, select: { id: true } });
    return c?.id ?? null;
  }

  crear(datos: NuevaInscripcion): Promise<{ id: number }> {
    return this.prisma.inscripcion.create({ data: datos, select: { id: true } });
  }

  async actualizar(id: number, datos: Parameters<InscripcionesRepository['actualizar']>[1]): Promise<void> {
    await this.prisma.inscripcion.update({ where: { id }, data: datos });
  }

  candidatasAEgreso() {
    return this.prisma.inscripcion.findMany({
      where: { estado: 'ACTIVA', residente: { activo: true } },
      select: seleccionInscripcion,
      orderBy: [{ programa: { nombre: 'asc' } }, { residente: { apellidos: 'asc' } }],
    });
  }
}
