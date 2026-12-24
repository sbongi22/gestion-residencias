import type { Prisma, PrismaClient } from '../../generated/prisma/client';

const seleccionInscripcion = {
  id: true,
  residenteId: true,
  estado: true,
  anioActual: true,
  fechaInicio: true,
  fechaFinPrevista: true,
  fechaFinReal: true,
  residente: {
    select: {
      apellidos: true,
      nombres: true,
      numeroDocumento: true,
      matriculaNacional: true,
      tratamiento: true,
      genero: true,
    },
  },
  programa: {
    select: {
      id: true,
      nombre: true,
      tipo: true,
      programaBaseId: true,
      aniosEnProgramaBase: true,
      denominacionConstancia: true,
      programaBase: { select: { nombre: true } },
    },
  },
} satisfies Prisma.InscripcionSelect;

export type InscripcionConstancia = Prisma.InscripcionGetPayload<{ select: typeof seleccionInscripcion }>;

const seleccionConstancia = {
  id: true,
  numero: true,
  residenteId: true,
  fechaEmision: true,
  contenido: true,
  firmante: true,
  cargoFirmante: true,
  emitidaPor: { select: { id: true, apellidos: true, nombres: true } },
  residente: { select: { apellidos: true, nombres: true, numeroDocumento: true } },
  inscripcion: { select: seleccionInscripcion },
} satisfies Prisma.ConstanciaSelect;

export type ConstanciaGuardada = Prisma.ConstanciaGetPayload<{ select: typeof seleccionConstancia }>;

export type Configuracion = NonNullable<
  Awaited<ReturnType<PrismaClient['configuracionInstitucional']['findUnique']>>
>;

export interface DatosConstanciaNueva {
  residenteId: number;
  inscripcionId: number;
  emitidaPorId: number;
  contenido: string;
  firmante: string;
  cargoFirmante: string;
}

export interface ConstanciasRepository {
  inscripcion(id: number): Promise<InscripcionConstancia | null>;
  inscripcionesDe(residenteId: number): Promise<InscripcionConstancia[]>;
  buscarInscripciones(busqueda: string): Promise<InscripcionConstancia[]>;
  constancia(id: number): Promise<ConstanciaGuardada | null>;
  constanciasDe(residenteId: number): Promise<ConstanciaGuardada[]>;
  listado(busqueda: string | undefined, saltar: number, tomar: number): Promise<ConstanciaGuardada[]>;
  contar(busqueda: string | undefined): Promise<number>;
  /** Numera con max + 1 por residente, con el residente bloqueado. */
  emitir(datos: DatosConstanciaNueva): Promise<{ id: number; numero: number }>;
  configuracion(): Promise<Configuracion>;
  actualizarConfiguracion(
    datos: Partial<Omit<Configuracion, 'id' | 'actualizadoEn'>>,
  ): Promise<Configuracion>;
}

export class PrismaConstanciasRepository implements ConstanciasRepository {
  constructor(private readonly prisma: PrismaClient) {}

  inscripcion(id: number) {
    return this.prisma.inscripcion.findUnique({ where: { id }, select: seleccionInscripcion });
  }

  inscripcionesDe(residenteId: number) {
    return this.prisma.inscripcion.findMany({
      where: { residenteId },
      select: seleccionInscripcion,
      orderBy: { fechaInicio: 'desc' },
    });
  }

  buscarInscripciones(busqueda: string) {
    return this.prisma.inscripcion.findMany({
      where: { residente: { activo: true, ...dondeResidente(busqueda) } },
      select: seleccionInscripcion,
      orderBy: [
        { residente: { apellidos: 'asc' } },
        { residente: { nombres: 'asc' } },
        { fechaInicio: 'desc' },
      ],
      take: 30,
    });
  }

  constancia(id: number) {
    return this.prisma.constancia.findUnique({ where: { id }, select: seleccionConstancia });
  }

  constanciasDe(residenteId: number) {
    return this.prisma.constancia.findMany({
      where: { residenteId },
      select: seleccionConstancia,
      orderBy: { numero: 'desc' },
    });
  }

  listado(busqueda: string | undefined, saltar: number, tomar: number) {
    return this.prisma.constancia.findMany({
      where: busqueda ? { residente: dondeResidente(busqueda) } : {},
      select: seleccionConstancia,
      orderBy: [{ fechaEmision: 'desc' }, { id: 'desc' }],
      skip: saltar,
      take: tomar,
    });
  }

  contar(busqueda: string | undefined) {
    return this.prisma.constancia.count({ where: busqueda ? { residente: dondeResidente(busqueda) } : {} });
  }

  emitir(datos: DatosConstanciaNueva) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM usuario WHERE id = ${datos.residenteId} FOR UPDATE`;
      const ultimo = await tx.constancia.aggregate({
        where: { residenteId: datos.residenteId },
        _max: { numero: true },
      });
      return tx.constancia.create({
        data: { ...datos, numero: (ultimo._max.numero ?? 0) + 1 },
        select: { id: true, numero: true },
      });
    });
  }

  configuracion() {
    return this.prisma.configuracionInstitucional.findUniqueOrThrow({ where: { id: 1 } });
  }

  actualizarConfiguracion(datos: Partial<Omit<Configuracion, 'id' | 'actualizadoEn'>>) {
    return this.prisma.configuracionInstitucional.update({ where: { id: 1 }, data: datos });
  }
}

function dondeResidente(busqueda: string): Prisma.UsuarioWhereInput {
  const palabras = busqueda.trim().split(/\s+/).filter(Boolean);
  return {
    AND: palabras.map((p) => ({
      OR: [
        { numeroDocumento: { contains: p.replace(/\./g, '') } },
        { apellidos: { contains: p, mode: 'insensitive' as const } },
        { nombres: { contains: p, mode: 'insensitive' as const } },
      ],
    })),
  };
}
