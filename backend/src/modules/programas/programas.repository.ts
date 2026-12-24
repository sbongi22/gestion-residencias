import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import type { TipoPrograma } from '../../generated/prisma/enums';
import type { ListarProgramasDto } from './programas.dto';

export interface DatosPrograma {
  nombre: string;
  tipo: TipoPrograma;
  duracionAnios: number;
  tieneJefeResidentes: boolean;
  servicio: string | null;
  programaBaseId: number | null;
  aniosEnProgramaBase: number;
  denominacionConstancia: string;
  // La plantilla de registro se vincula desde "Plantillas de registro", no desde el programa
  activo: boolean;
}

export interface ProgramaBasico {
  id: number;
  nombre: string;
  tipo: TipoPrograma;
  programaBaseId: number | null;
  cantidadDerivados: number;
}

const seleccionPrograma = {
  id: true,
  nombre: true,
  tipo: true,
  duracionAnios: true,
  tieneJefeResidentes: true,
  servicio: true,
  programaBaseId: true,
  aniosEnProgramaBase: true,
  denominacionConstancia: true,
  plantillaRegistroId: true,
  activo: true,
  programaBase: { select: { id: true, nombre: true } },
  plantillaRegistro: { select: { id: true, nombre: true } },
  docentes: {
    select: { docente: { select: { id: true, apellidos: true, nombres: true, tratamiento: true } } },
    orderBy: { docente: { apellidos: 'asc' } },
  },
  _count: { select: { inscripciones: { where: { estado: 'ACTIVA' } } } },
} as const satisfies Prisma.ProgramaSelect;

export type ProgramaCompleto = Prisma.ProgramaGetPayload<{ select: typeof seleccionPrograma }>;

export interface ProgramasRepository {
  listar(filtros: ListarProgramasDto): Promise<ProgramaCompleto[]>;
  detalle(id: number): Promise<ProgramaCompleto | null>;
  basico(id: number): Promise<ProgramaBasico | null>;
  idPorNombreYTipo(nombre: string, tipo: TipoPrograma): Promise<number | null>;
  crear(datos: DatosPrograma): Promise<{ id: number }>;
  actualizar(id: number, datos: DatosPrograma): Promise<void>;
  aniosDeInscripcionesActivas(id: number): Promise<string[]>;
  /** Ids (de los pedidos) que son usuarios activos con rol Docente. */
}

export class PrismaProgramasRepository implements ProgramasRepository {
  constructor(private readonly prisma: PrismaClient) {}

  listar({ tipo, activo, q }: ListarProgramasDto): Promise<ProgramaCompleto[]> {
    return this.prisma.programa.findMany({
      where: {
        ...(tipo ? { tipo } : {}),
        ...(activo === undefined ? {} : { activo }),
        ...(q ? { nombre: { contains: q, mode: 'insensitive' } } : {}),
      },
      select: seleccionPrograma,
      orderBy: [{ tipo: 'asc' }, { nombre: 'asc' }],
    });
  }

  detalle(id: number): Promise<ProgramaCompleto | null> {
    return this.prisma.programa.findUnique({ where: { id }, select: seleccionPrograma });
  }

  async basico(id: number): Promise<ProgramaBasico | null> {
    const p = await this.prisma.programa.findUnique({
      where: { id },
      select: {
        id: true,
        nombre: true,
        tipo: true,
        programaBaseId: true,
        _count: { select: { programasDerivados: true } },
      },
    });
    return (
      p && {
        id: p.id,
        nombre: p.nombre,
        tipo: p.tipo,
        programaBaseId: p.programaBaseId,
        cantidadDerivados: p._count.programasDerivados,
      }
    );
  }

  async idPorNombreYTipo(nombre: string, tipo: TipoPrograma): Promise<number | null> {
    const p = await this.prisma.programa.findFirst({
      where: { nombre: { equals: nombre, mode: 'insensitive' }, tipo },
      select: { id: true },
    });
    return p?.id ?? null;
  }

  crear(datos: DatosPrograma): Promise<{ id: number }> {
    return this.prisma.programa.create({ data: datos, select: { id: true } });
  }

  async actualizar(id: number, datos: DatosPrograma): Promise<void> {
    await this.prisma.programa.update({ where: { id }, data: datos });
  }

  async aniosDeInscripcionesActivas(id: number): Promise<string[]> {
    const filas = await this.prisma.inscripcion.findMany({
      where: { programaId: id, estado: 'ACTIVA' },
      select: { anioActual: true },
      distinct: ['anioActual'],
    });
    return filas.map((f) => f.anioActual);
  }
}
