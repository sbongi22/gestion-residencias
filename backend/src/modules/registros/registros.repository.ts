import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import type { EstadoRegistro, TipoCampo, TipoPrograma } from '../../generated/prisma/enums';
import type { InscripcionParaEtiqueta } from '../../shared/domain/etiqueta-inscripcion';
import type { SeccionConCampos } from './dominio/presentacion';

// ------------------------------------------------------------------ Tipos

export interface PlantillaCompleta {
  id: number;
  nombre: string;
  descripcion: string | null;
  esGeneral: boolean;
  activa: boolean;
  secciones: (Omit<SeccionConCampos, 'campos'> & { campos: CampoCompleto[] })[];
}

export interface CampoCompleto {
  id: number;
  clave: string;
  etiqueta: string;
  tipo: TipoCampo;
  obligatorio: boolean;
  sensible: boolean;
  esProcedimiento: boolean;
  ayuda: string | null;
  opciones: string[];
  activo: boolean;
  condicionCampoId: number | null;
  condicionValores: string[];
}

export type InscripcionParaRegistro = InscripcionParaEtiqueta & {
  id: number;
  residenteId: number;
};

const seleccionRegistro = {
  id: true,
  numero: true,
  residenteId: true,
  inscripcionId: true,
  plantillaId: true,
  programaResponsableId: true,
  anioCursado: true,
  fechaDesde: true,
  fechaHasta: true,
  estado: true,
  fechaRevision: true,
  creadoEn: true,
  residente: { select: { id: true, apellidos: true, nombres: true, numeroDocumento: true } },
  programaResponsable: { select: { id: true, nombre: true, tipo: true } },
  revisadoPor: { select: { id: true, apellidos: true, nombres: true, tratamiento: true } },
  inscripcion: { select: { estado: true, programa: { select: { id: true, nombre: true, tipo: true } } } },
  valores: { select: { campoId: true, valor: true } },
} as const satisfies Prisma.RegistroProcedimientoSelect;

export type RegistroCompleto = Prisma.RegistroProcedimientoGetPayload<{ select: typeof seleccionRegistro }>;

export interface FiltroRegistros {
  ids?: number[];
  residenteId?: number;
  inscripcionId?: number;
  programaIds?: number[];
  /** El JR no ve (ni valida) sus propios registros en la bandeja docente. */
  excluirResidenteId?: number;
  estado?: EstadoRegistro;
  desde?: Date;
  hasta?: Date;
  /** Texto libre sobre DNI, apellido o nombre del residente. */
  buscar?: string;
}

export interface DatosRegistro {
  residenteId: number;
  inscripcionId: number;
  plantillaId: number;
  programaResponsableId: number;
  anioCursado: string;
  fechaDesde: Date;
  fechaHasta: Date | null;
}

export interface ResumenPlantilla {
  id: number;
  nombre: string;
  descripcion: string | null;
  esGeneral: boolean;
  activa: boolean;
  duplicadaDe: string | null;
  cantidadCampos: number;
  cantidadRegistros: number;
  programas: { id: number; nombre: string; tipo: TipoPrograma }[];
}

/** Estructura destino que el service ya validó; `id` presente = sección/campo existente. */
export interface SeccionDestino {
  id?: number;
  titulo: string;
  campos: CampoDestino[];
}

export interface CampoDestino {
  id?: number;
  clave: string;
  etiqueta: string;
  tipo: TipoCampo;
  obligatorio: boolean;
  sensible: boolean;
  esProcedimiento: boolean;
  ayuda: string | null;
  opciones: string[];
  activo: boolean;
  condicionClave: string | null;
  condicionValores: string[];
}

export interface DatosPlantilla {
  nombre: string;
  descripcion: string | null;
}

export interface ResidenteBasico {
  id: number;
  apellidos: string;
  nombres: string;
  numeroDocumento: string;
}

export interface InscripcionParaBandeja {
  residenteId: number;
  anioActual: string;
  programa: { id: number; programaBaseId: number | null; aniosEnProgramaBase: number };
}

// ------------------------------------------------------------------ Contrato

export interface RegistrosRepository {
  // Inscripciones y programas
  inscripcion(id: number): Promise<InscripcionParaRegistro | null>;
  inscripcionActiva(residenteId: number): Promise<InscripcionParaRegistro | null>;
  plantillaDelPrograma(programaId: number): Promise<number | null>;
  plantillaGeneralId(): Promise<number>;
  programasDelDocente(docenteId: number): Promise<number[]>;
  inscripcionesActivasEnProgramas(programaIds: number[]): Promise<InscripcionParaBandeja[]>;
  residentes(ids: number[]): Promise<ResidenteBasico[]>;
  contarPorResidenteYEstado(
    filtro: FiltroRegistros,
  ): Promise<{ residenteId: number; estado: EstadoRegistro; cantidad: number }[]>;

  // Registros
  plantilla(id: number): Promise<PlantillaCompleta | null>;
  registro(id: number): Promise<RegistroCompleto | null>;
  listar(filtro: FiltroRegistros, pagina?: { saltar: number; tomar: number }): Promise<RegistroCompleto[]>;
  contar(filtro: FiltroRegistros): Promise<number>;
  crear(datos: DatosRegistro, valores: Map<number, string>): Promise<{ id: number; numero: number }>;
  actualizar(
    id: number,
    datos: { fechaDesde: Date; fechaHasta: Date | null; estado: EstadoRegistro },
    valores: Map<number, string>,
  ): Promise<void>;
  /** Valida solo los que siguen PENDIENTE; devuelve cuántos cambió. */
  validar(ids: number[], docenteId: number): Promise<number>;
  /** true si el usuario cursa un programa (el JR también es docente, pero no valida registros). */
  tieneInscripcionActiva(usuarioId: number): Promise<boolean>;

  // Editor de plantillas
  listarPlantillas(): Promise<ResumenPlantilla[]>;
  idPlantillaPorNombre(nombre: string): Promise<number | null>;
  camposConValores(plantillaId: number): Promise<Set<number>>;
  crearPlantilla(datos: DatosPlantilla, secciones: SeccionDestino[], duplicadaDeId?: number): Promise<number>;
  guardarEstructura(id: number, datos: DatosPlantilla, secciones: SeccionDestino[]): Promise<void>;
  programasExistentes(ids: number[]): Promise<number[]>;
  asignarProgramas(plantillaId: number, programaIds: number[], generalId: number): Promise<void>;
}

// ------------------------------------------------------------------ Implementación

const seleccionInscripcion = {
  id: true,
  residenteId: true,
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
} as const satisfies Prisma.InscripcionSelect;

function dondeRegistros(f: FiltroRegistros): Prisma.RegistroProcedimientoWhereInput {
  return {
    id: f.ids ? { in: f.ids } : undefined,
    residenteId: f.residenteId ?? (f.excluirResidenteId ? { not: f.excluirResidenteId } : undefined),
    inscripcionId: f.inscripcionId,
    programaResponsableId: f.programaIds ? { in: f.programaIds } : undefined,
    estado: f.estado,
    fechaDesde: f.desde || f.hasta ? { gte: f.desde, lte: f.hasta } : undefined,
    residente: f.buscar
      ? {
          OR: [
            { numeroDocumento: { contains: f.buscar.replace(/\D/g, '') || f.buscar } },
            { apellidos: { contains: f.buscar, mode: 'insensitive' } },
            { nombres: { contains: f.buscar, mode: 'insensitive' } },
          ],
        }
      : undefined,
  };
}

function aCampo(c: {
  id: number;
  clave: string;
  etiqueta: string;
  tipo: TipoCampo;
  obligatorio: boolean;
  sensible: boolean;
  esProcedimiento: boolean;
  ayuda: string | null;
  opciones: Prisma.JsonValue;
  activo: boolean;
  condicionCampoId: number | null;
  condicionValores: string[];
}): CampoCompleto {
  return { ...c, opciones: Array.isArray(c.opciones) ? (c.opciones as string[]) : [] };
}

function datosCampo(c: CampoDestino, seccionId: number, orden: number) {
  return {
    seccionId,
    orden,
    clave: c.clave,
    etiqueta: c.etiqueta,
    tipo: c.tipo,
    obligatorio: c.obligatorio,
    sensible: c.sensible,
    esProcedimiento: c.esProcedimiento,
    ayuda: c.ayuda,
    opciones: c.tipo === 'DESPLEGABLE' ? c.opciones : [],
    activo: c.activo,
    condicionValores: c.condicionClave ? c.condicionValores : [],
  };
}

type Tx = Prisma.TransactionClient;

export class PrismaRegistrosRepository implements RegistrosRepository {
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

  async plantillaDelPrograma(programaId: number) {
    const p = await this.prisma.programa.findUnique({
      where: { id: programaId },
      select: { plantillaRegistroId: true },
    });
    return p?.plantillaRegistroId ?? null;
  }

  async plantillaGeneralId() {
    const g = await this.prisma.plantillaRegistro.findFirstOrThrow({
      where: { esGeneral: true },
      select: { id: true },
    });
    return g.id;
  }

  async programasDelDocente(docenteId: number) {
    const filas = await this.prisma.programaDocente.findMany({
      where: { docenteId },
      select: { programaId: true },
    });
    return filas.map((f) => f.programaId);
  }

  inscripcionesActivasEnProgramas(programaIds: number[]) {
    // Trae las del programa y las de sus derivados (R1 de Cardiología responde a Clínica Médica).
    return this.prisma.inscripcion.findMany({
      where: {
        estado: 'ACTIVA',
        OR: [{ programaId: { in: programaIds } }, { programa: { programaBaseId: { in: programaIds } } }],
      },
      select: {
        residenteId: true,
        anioActual: true,
        programa: { select: { id: true, programaBaseId: true, aniosEnProgramaBase: true } },
      },
    });
  }

  residentes(ids: number[]) {
    return this.prisma.usuario.findMany({
      where: { id: { in: ids } },
      select: { id: true, apellidos: true, nombres: true, numeroDocumento: true },
    });
  }

  async contarPorResidenteYEstado(filtro: FiltroRegistros) {
    const grupos = await this.prisma.registroProcedimiento.groupBy({
      by: ['residenteId', 'estado'],
      where: dondeRegistros(filtro),
      _count: { _all: true },
    });
    return grupos.map((g) => ({ residenteId: g.residenteId, estado: g.estado, cantidad: g._count._all }));
  }

  async plantilla(id: number): Promise<PlantillaCompleta | null> {
    const p = await this.prisma.plantillaRegistro.findUnique({
      where: { id },
      select: {
        id: true,
        nombre: true,
        descripcion: true,
        esGeneral: true,
        activa: true,
        secciones: {
          orderBy: { orden: 'asc' },
          select: {
            id: true,
            titulo: true,
            activa: true,
            campos: {
              orderBy: { orden: 'asc' },
              select: {
                id: true,
                clave: true,
                etiqueta: true,
                tipo: true,
                obligatorio: true,
                sensible: true,
                esProcedimiento: true,
                ayuda: true,
                opciones: true,
                activo: true,
                condicionCampoId: true,
                condicionValores: true,
              },
            },
          },
        },
      },
    });
    if (!p) return null;
    return { ...p, secciones: p.secciones.map((s) => ({ ...s, campos: s.campos.map(aCampo) })) };
  }

  registro(id: number) {
    return this.prisma.registroProcedimiento.findUnique({ where: { id }, select: seleccionRegistro });
  }

  listar(filtro: FiltroRegistros, pagina?: { saltar: number; tomar: number }) {
    return this.prisma.registroProcedimiento.findMany({
      where: dondeRegistros(filtro),
      select: seleccionRegistro,
      orderBy: [{ fechaDesde: 'desc' }, { numero: 'desc' }],
      skip: pagina?.saltar,
      take: pagina?.tomar,
    });
  }

  contar(filtro: FiltroRegistros) {
    return this.prisma.registroProcedimiento.count({ where: dondeRegistros(filtro) });
  }

  /** El número sale de max + 1 con el residente bloqueado, así dos altas simultáneas no se pisan. */
  async crear(datos: DatosRegistro, valores: Map<number, string>) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM usuario WHERE id = ${datos.residenteId} FOR UPDATE`;
      const ultimo = await tx.registroProcedimiento.aggregate({
        where: { residenteId: datos.residenteId },
        _max: { numero: true },
      });
      const numero = (ultimo._max.numero ?? 0) + 1;
      const r = await tx.registroProcedimiento.create({
        data: {
          ...datos,
          numero,
          valores: { create: [...valores].map(([campoId, valor]) => ({ campoId, valor })) },
        },
        select: { id: true, numero: true },
      });
      return r;
    });
  }

  async actualizar(
    id: number,
    datos: { fechaDesde: Date; fechaHasta: Date | null; estado: EstadoRegistro },
    valores: Map<number, string>,
  ) {
    await this.prisma.$transaction([
      this.prisma.valorRegistro.deleteMany({ where: { registroId: id } }),
      this.prisma.registroProcedimiento.update({
        where: { id },
        data: {
          ...datos,
          revisadoPorId: null,
          fechaRevision: null,
          valores: { create: [...valores].map(([campoId, valor]) => ({ campoId, valor })) },
        },
      }),
    ]);
  }

  async validar(ids: number[], docenteId: number) {
    const r = await this.prisma.registroProcedimiento.updateMany({
      where: { id: { in: ids }, estado: 'PENDIENTE' },
      data: { estado: 'VALIDADO', revisadoPorId: docenteId, fechaRevision: new Date() },
    });
    return r.count;
  }

  async tieneInscripcionActiva(usuarioId: number) {
    return (await this.prisma.inscripcion.count({ where: { residenteId: usuarioId, estado: 'ACTIVA' } })) > 0;
  }

  // -------------------------------------------------------------- Editor de plantillas

  async listarPlantillas(): Promise<ResumenPlantilla[]> {
    const filas = await this.prisma.plantillaRegistro.findMany({
      orderBy: [{ esGeneral: 'desc' }, { nombre: 'asc' }],
      select: {
        id: true,
        nombre: true,
        descripcion: true,
        esGeneral: true,
        activa: true,
        duplicadaDe: { select: { nombre: true } },
        programas: { select: { id: true, nombre: true, tipo: true }, orderBy: { nombre: 'asc' } },
        secciones: { select: { _count: { select: { campos: { where: { activo: true } } } } } },
        _count: { select: { registros: true } },
      },
    });
    return filas.map((f) => ({
      id: f.id,
      nombre: f.nombre,
      descripcion: f.descripcion,
      esGeneral: f.esGeneral,
      activa: f.activa,
      duplicadaDe: f.duplicadaDe?.nombre ?? null,
      cantidadCampos: f.secciones.reduce((t, s) => t + s._count.campos, 0),
      cantidadRegistros: f._count.registros,
      programas: f.programas,
    }));
  }

  async idPlantillaPorNombre(nombre: string) {
    const p = await this.prisma.plantillaRegistro.findFirst({
      where: { nombre: { equals: nombre, mode: 'insensitive' } },
      select: { id: true },
    });
    return p?.id ?? null;
  }

  async camposConValores(plantillaId: number) {
    const filas = await this.prisma.valorRegistro.findMany({
      where: { campo: { seccion: { plantillaId } } },
      distinct: ['campoId'],
      select: { campoId: true },
    });
    return new Set(filas.map((f) => f.campoId));
  }

  async crearPlantilla(datos: DatosPlantilla, secciones: SeccionDestino[], duplicadaDeId?: number) {
    return this.prisma.$transaction(async (tx) => {
      const p = await tx.plantillaRegistro.create({
        data: { ...datos, duplicadaDeId: duplicadaDeId ?? null },
        select: { id: true },
      });
      await this.escribirEstructura(tx, p.id, secciones, new Set());
      return p.id;
    });
  }

  async guardarEstructura(id: number, datos: DatosPlantilla, secciones: SeccionDestino[]) {
    const conValores = await this.camposConValores(id);
    await this.prisma.$transaction(async (tx) => {
      await tx.plantillaRegistro.update({ where: { id }, data: datos });
      await this.escribirEstructura(tx, id, secciones, conValores);
    });
  }

  /**
   * Escribe la estructura destino respetando el versionado: lo que se quitó y ya tiene
   * valores cargados se desactiva (sigue en los registros viejos); lo que no, se borra.
   */
  private async escribirEstructura(
    tx: Tx,
    plantillaId: number,
    destino: SeccionDestino[],
    conValores: Set<number>,
  ) {
    const actuales = await tx.seccionRegistro.findMany({
      where: { plantillaId },
      select: { id: true, campos: { select: { id: true } } },
    });
    const idsSeccionDestino = new Set(destino.filter((s) => s.id).map((s) => s.id!));
    const idsCampoDestino = new Set(destino.flatMap((s) => s.campos.filter((c) => c.id).map((c) => c.id!)));

    // 1. Secciones y campos del destino (con orden según la posición)
    const idPorClave = new Map<string, number>();
    for (const [i, s] of destino.entries()) {
      const seccionId = s.id
        ? (
            await tx.seccionRegistro.update({
              where: { id: s.id },
              data: { titulo: s.titulo, orden: i + 1, activa: true },
            })
          ).id
        : (await tx.seccionRegistro.create({ data: { plantillaId, titulo: s.titulo, orden: i + 1 } })).id;
      for (const [j, c] of s.campos.entries()) {
        const data = datosCampo(c, seccionId, j + 1);
        const campoId = c.id
          ? (await tx.campoRegistro.update({ where: { id: c.id }, data })).id
          : (await tx.campoRegistro.create({ data })).id;
        idPorClave.set(c.clave, campoId);
      }
    }

    // 2. Condiciones (por clave, porque los campos nuevos recién ahora tienen id)
    for (const c of destino.flatMap((s) => s.campos)) {
      await tx.campoRegistro.update({
        where: { id: idPorClave.get(c.clave)! },
        data: { condicionCampoId: c.condicionClave ? idPorClave.get(c.condicionClave)! : null },
      });
    }

    // 3. Campos quitados: desactivar los que tienen valores (o de los que depende uno que queda); borrar el resto
    const quitados = actuales
      .flatMap((s) => s.campos.map((c) => c.id))
      .filter((id) => !idsCampoDestino.has(id));
    const conservar = new Set(quitados.filter((id) => conValores.has(id)));
    let cambio = true;
    while (cambio) {
      cambio = false;
      const referenciados = await tx.campoRegistro.findMany({
        where: {
          condicionCampoId: { in: quitados.filter((id) => !conservar.has(id)) },
          id: { in: [...conservar, ...idsCampoDestino, ...idPorClave.values()] },
        },
        select: { condicionCampoId: true },
      });
      for (const r of referenciados) {
        if (r.condicionCampoId && !conservar.has(r.condicionCampoId)) {
          conservar.add(r.condicionCampoId);
          cambio = true;
        }
      }
    }
    if (conservar.size > 0) {
      await tx.campoRegistro.updateMany({ where: { id: { in: [...conservar] } }, data: { activo: false } });
    }
    const borrar = quitados.filter((id) => !conservar.has(id));
    if (borrar.length > 0) {
      await tx.campoRegistro.updateMany({ where: { id: { in: borrar } }, data: { condicionCampoId: null } });
      await tx.campoRegistro.deleteMany({ where: { id: { in: borrar } } });
    }

    // 4. Secciones quitadas: se desactivan si les quedan campos conservados, si no se borran
    for (const s of actuales.filter((s) => !idsSeccionDestino.has(s.id))) {
      const quedan = await tx.campoRegistro.count({ where: { seccionId: s.id } });
      if (quedan > 0) await tx.seccionRegistro.update({ where: { id: s.id }, data: { activa: false } });
      else await tx.seccionRegistro.delete({ where: { id: s.id } });
    }
  }

  async programasExistentes(ids: number[]) {
    const filas = await this.prisma.programa.findMany({ where: { id: { in: ids } }, select: { id: true } });
    return filas.map((f) => f.id);
  }

  /** Los programas que dejan esta plantilla vuelven a la General. */
  async asignarProgramas(plantillaId: number, programaIds: number[], generalId: number) {
    await this.prisma.$transaction([
      this.prisma.programa.updateMany({
        where: { plantillaRegistroId: plantillaId, id: { notIn: programaIds } },
        data: { plantillaRegistroId: generalId },
      }),
      this.prisma.programa.updateMany({
        where: { id: { in: programaIds } },
        data: { plantillaRegistroId: plantillaId },
      }),
    ]);
  }
}
