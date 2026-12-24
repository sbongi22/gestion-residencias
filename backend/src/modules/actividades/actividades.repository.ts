import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import type { FiltroActividadesDto } from './actividades.dto';

const seleccionInscripcion = {
  id: true,
  residenteId: true,
  estado: true,
  anioActual: true,
  fechaInicio: true,
  fechaFinPrevista: true,
  fechaFinReal: true,
  residente: { select: { apellidos: true, nombres: true, tipoDocumento: true, numeroDocumento: true } },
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
} satisfies Prisma.InscripcionSelect;

export type InscripcionActividades = Prisma.InscripcionGetPayload<{ select: typeof seleccionInscripcion }>;

const seleccionActividad = {
  id: true,
  inscripcionId: true,
  fechaEvento: true,
  titulo: true,
  lugar: true,
  comentarios: true,
  creadoEn: true,
  tipoActividad: { select: { id: true, nombre: true } },
  tipoAsistencia: { select: { id: true, nombre: true } },
} satisfies Prisma.ActividadAcademicaSelect;

export type Actividad = Prisma.ActividadAcademicaGetPayload<{ select: typeof seleccionActividad }>;

const seleccionFilaListado = {
  ...seleccionActividad,
  inscripcion: {
    select: {
      residente: { select: { apellidos: true, nombres: true, numeroDocumento: true } },
      programa: { select: { nombre: true, tipo: true } },
    },
  },
} satisfies Prisma.ActividadAcademicaSelect;

export type FilaActividad = Prisma.ActividadAcademicaGetPayload<{ select: typeof seleccionFilaListado }>;

export interface TipoCatalogo {
  id: number;
  nombre: string;
  orden: number;
  activo: boolean;
  esPorDefecto?: boolean;
  cantidad: number;
}

export interface DatosActividad {
  tipoActividadId: number;
  tipoAsistenciaId: number;
  fechaEvento: Date;
  titulo: string | null;
  lugar: string | null;
  comentarios: string | null;
}

export type Catalogo = 'actividad' | 'asistencia';

export interface ActividadesRepository {
  inscripcion(id: number): Promise<InscripcionActividades | null>;
  inscripcionActiva(residenteId: number): Promise<InscripcionActividades | null>;
  actividadesDe(inscripcionId: number): Promise<Actividad[]>;
  actividad(id: number): Promise<(Actividad & { residenteId: number }) | null>;
  crear(inscripcionId: number, datos: DatosActividad): Promise<Actividad>;
  actualizar(id: number, datos: DatosActividad): Promise<Actividad>;
  borrar(id: number): Promise<void>;
  listado(filtro: FiltroActividadesDto, pagina?: { saltar: number; tomar: number }): Promise<FilaActividad[]>;
  contar(filtro: FiltroActividadesDto): Promise<number>;
  tipos(catalogo: Catalogo, soloActivos: boolean): Promise<TipoCatalogo[]>;
  tipo(catalogo: Catalogo, id: number): Promise<TipoCatalogo | null>;
  tipoPorNombre(catalogo: Catalogo, nombre: string): Promise<{ id: number } | null>;
  crearTipo(catalogo: Catalogo, nombre: string): Promise<TipoCatalogo>;
  actualizarTipo(
    catalogo: Catalogo,
    id: number,
    datos: { nombre: string; activo?: boolean; esPorDefecto?: boolean },
  ): Promise<TipoCatalogo>;
}

export class PrismaActividadesRepository implements ActividadesRepository {
  constructor(private readonly prisma: PrismaClient) {}

  inscripcion(id: number) {
    return this.prisma.inscripcion.findUnique({ where: { id }, select: seleccionInscripcion });
  }

  inscripcionActiva(residenteId: number) {
    return this.prisma.inscripcion.findFirst({
      where: { residenteId, estado: 'ACTIVA' },
      select: seleccionInscripcion,
    });
  }

  actividadesDe(inscripcionId: number) {
    return this.prisma.actividadAcademica.findMany({
      where: { inscripcionId },
      select: seleccionActividad,
      orderBy: [{ fechaEvento: 'desc' }, { id: 'desc' }],
    });
  }

  async actividad(id: number) {
    const a = await this.prisma.actividadAcademica.findUnique({
      where: { id },
      select: { ...seleccionActividad, inscripcion: { select: { residenteId: true } } },
    });
    if (!a) return null;
    const { inscripcion, ...resto } = a;
    return { ...resto, residenteId: inscripcion.residenteId };
  }

  crear(inscripcionId: number, datos: DatosActividad) {
    return this.prisma.actividadAcademica.create({
      data: { inscripcionId, ...datos },
      select: seleccionActividad,
    });
  }

  actualizar(id: number, datos: DatosActividad) {
    return this.prisma.actividadAcademica.update({ where: { id }, data: datos, select: seleccionActividad });
  }

  async borrar(id: number) {
    await this.prisma.actividadAcademica.delete({ where: { id } });
  }

  listado(filtro: FiltroActividadesDto, pagina?: { saltar: number; tomar: number }) {
    return this.prisma.actividadAcademica.findMany({
      where: dondeListado(filtro),
      select: seleccionFilaListado,
      orderBy: [{ fechaEvento: 'desc' }, { id: 'desc' }],
      skip: pagina?.saltar,
      take: pagina?.tomar,
    });
  }

  contar(filtro: FiltroActividadesDto) {
    return this.prisma.actividadAcademica.count({ where: dondeListado(filtro) });
  }

  async tipos(catalogo: Catalogo, soloActivos: boolean): Promise<TipoCatalogo[]> {
    const where = soloActivos ? { activo: true } : {};
    const orderBy = [{ orden: 'asc' as const }, { id: 'asc' as const }];
    const select = {
      id: true,
      nombre: true,
      orden: true,
      activo: true,
      _count: { select: { actividades: true } },
    };
    const filas =
      catalogo === 'actividad'
        ? await this.prisma.tipoActividad.findMany({ where, orderBy, select })
        : await this.prisma.tipoAsistencia.findMany({
            where,
            orderBy,
            select: { ...select, esPorDefecto: true },
          });
    return filas.map(({ _count, ...t }) => ({ ...t, cantidad: _count.actividades }));
  }

  async tipo(catalogo: Catalogo, id: number) {
    return (await this.tipos(catalogo, false)).find((t) => t.id === id) ?? null;
  }

  tipoPorNombre(catalogo: Catalogo, nombre: string) {
    const where = { nombre: { equals: nombre, mode: 'insensitive' as const } };
    return catalogo === 'actividad'
      ? this.prisma.tipoActividad.findFirst({ where, select: { id: true } })
      : this.prisma.tipoAsistencia.findFirst({ where, select: { id: true } });
  }

  async crearTipo(catalogo: Catalogo, nombre: string) {
    const ultimo = await this.tipos(catalogo, false);
    const orden = Math.max(-1, ...ultimo.map((t) => t.orden)) + 1;
    const t =
      catalogo === 'actividad'
        ? await this.prisma.tipoActividad.create({ data: { nombre, orden } })
        : await this.prisma.tipoAsistencia.create({ data: { nombre, orden } });
    return (await this.tipo(catalogo, t.id))!;
  }

  async actualizarTipo(
    catalogo: Catalogo,
    id: number,
    datos: { nombre: string; activo?: boolean; esPorDefecto?: boolean },
  ) {
    if (catalogo === 'actividad') {
      await this.prisma.tipoActividad.update({
        where: { id },
        data: { nombre: datos.nombre, activo: datos.activo },
      });
    } else {
      await this.prisma.$transaction(async (tx) => {
        // Un solo valor por defecto
        if (datos.esPorDefecto) await tx.tipoAsistencia.updateMany({ data: { esPorDefecto: false } });
        await tx.tipoAsistencia.update({
          where: { id },
          data: { nombre: datos.nombre, activo: datos.activo, esPorDefecto: datos.esPorDefecto },
        });
      });
    }
    return (await this.tipo(catalogo, id))!;
  }
}

function dondeListado(f: FiltroActividadesDto): Prisma.ActividadAcademicaWhereInput {
  const busqueda = f.busqueda?.trim();
  return {
    tipoActividadId: f.tipoActividadId,
    fechaEvento: f.desde || f.hasta ? { gte: f.desde, lte: f.hasta } : undefined,
    inscripcion: {
      programaId: f.programaId,
      residente: busqueda
        ? {
            OR: [
              { numeroDocumento: { contains: busqueda.replace(/\./g, '') } },
              { apellidos: { contains: busqueda, mode: 'insensitive' } },
              { nombres: { contains: busqueda, mode: 'insensitive' } },
            ],
          }
        : undefined,
    },
  };
}
