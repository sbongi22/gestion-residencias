import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import type { SeccionMatriz, ItemFicha } from './dominio/fichas';

const seleccionCiclo = { id: true, nombre: true, fechaInicio: true, fechaFin: true, estado: true } as const;

const seleccionPrograma = {
  id: true,
  nombre: true,
  tipo: true,
  servicio: true,
  duracionAnios: true,
  tieneJefeResidentes: true,
  programaBaseId: true,
  aniosEnProgramaBase: true,
  activo: true,
} as const;

const seleccionMatriz = {
  id: true,
  programaId: true,
  version: true,
  estado: true,
  anios: true,
  duracionTexto: true,
  notasImportacion: true,
  copiadaDeId: true,
  fechaValidacion: true,
  actualizadoEn: true,
  programa: { select: seleccionPrograma },
  validadaPor: { select: { id: true, tratamiento: true, apellidos: true, nombres: true } },
  secciones: {
    orderBy: { orden: 'asc' },
    select: {
      titulo: true,
      privilegios: {
        orderBy: { orden: 'asc' },
        select: { texto: true, subgrupo: true, niveles: { select: { anio: true, valor: true } } },
      },
    },
  },
} satisfies Prisma.MatrizPrivilegiosSelect;

export type MatrizCompleta = Prisma.MatrizPrivilegiosGetPayload<{ select: typeof seleccionMatriz }>;

const seleccionResumenMatriz = {
  id: true,
  programaId: true,
  version: true,
  estado: true,
  notasImportacion: true,
  fechaValidacion: true,
  validadaPor: { select: { tratamiento: true, apellidos: true, nombres: true } },
} satisfies Prisma.MatrizPrivilegiosSelect;

export type ResumenMatriz = Prisma.MatrizPrivilegiosGetPayload<{ select: typeof seleccionResumenMatriz }>;

const seleccionInscripcion = {
  id: true,
  residenteId: true,
  estado: true,
  anioActual: true,
  fechaInicio: true,
  fechaFinPrevista: true,
  fechaFinReal: true,
  residente: { select: { apellidos: true, nombres: true, numeroDocumento: true } },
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

export type InscripcionPrivilegios = Prisma.InscripcionGetPayload<{ select: typeof seleccionInscripcion }>;

const seleccionFicha = {
  id: true,
  inscripcionId: true,
  cicloId: true,
  anioCursado: true,
  version: true,
  estado: true,
  motivoCambio: true,
  aceptoTerminos: true,
  comentarioResidente: true,
  fechaFirma: true,
  creadoEn: true,
  creadaPorId: true,
  ciclo: { select: seleccionCiclo },
  inscripcion: { select: seleccionInscripcion },
  matrizOrigen: {
    select: {
      id: true,
      version: true,
      fechaValidacion: true,
      programa: { select: { id: true, nombre: true, tipo: true } },
      validadaPor: { select: { tratamiento: true, apellidos: true, nombres: true } },
    },
  },
  items: {
    orderBy: { orden: 'asc' },
    select: {
      seccion: true,
      subgrupo: true,
      texto: true,
      nivel: true,
      nivelGeneral: true,
      modificado: true,
      orden: true,
    },
  },
} satisfies Prisma.FichaPrivilegiosSelect;

export type FichaCompleta = Prisma.FichaPrivilegiosGetPayload<{ select: typeof seleccionFicha }>;

export interface DatosFicha {
  inscripcionId: number;
  cicloId: number;
  anioCursado: string;
  matrizOrigenId: number;
  estado: 'PENDIENTE_FIRMA' | 'FIRMADA';
  motivoCambio: string | null;
  aceptoTerminos: boolean;
  comentarioResidente: string | null;
  fechaFirma: Date | null;
  items: ItemFicha[];
}

export type Ciclo = Prisma.CicloLectivoGetPayload<{ select: typeof seleccionCiclo }>;
export type ProgramaPrivilegios = Prisma.ProgramaGetPayload<{ select: typeof seleccionPrograma }>;

export class PrismaPrivilegiosRepository {
  constructor(private readonly prisma: PrismaClient) {}

  cicloActivo() {
    return this.prisma.cicloLectivo.findFirst({ where: { estado: 'ACTIVO' }, select: seleccionCiclo });
  }

  ciclos() {
    return this.prisma.cicloLectivo.findMany({ select: seleccionCiclo, orderBy: { fechaInicio: 'desc' } });
  }

  programas() {
    return this.prisma.programa.findMany({
      select: seleccionPrograma,
      orderBy: [{ tipo: 'asc' }, { nombre: 'asc' }],
    });
  }

  programa(id: number) {
    return this.prisma.programa.findUnique({ where: { id }, select: seleccionPrograma });
  }

  matriz(id: number) {
    return this.prisma.matrizPrivilegios.findUnique({ where: { id }, select: seleccionMatriz });
  }

  /** Todas las versiones (la vigente de cada programa es la de versión más alta). */
  matrices(programaIds?: number[]) {
    return this.prisma.matrizPrivilegios.findMany({
      where: { programaId: programaIds ? { in: programaIds } : undefined },
      select: seleccionResumenMatriz,
      orderBy: [{ programaId: 'asc' }, { version: 'desc' }],
    });
  }

  ultimaVersion(programaId: number) {
    return this.prisma.matrizPrivilegios.findFirst({
      where: { programaId },
      orderBy: { version: 'desc' },
      select: { id: true, version: true, estado: true },
    });
  }

  ultimaValidada(programaId: number) {
    return this.prisma.matrizPrivilegios.findFirst({
      where: { programaId, estado: 'VALIDADA' },
      orderBy: { version: 'desc' },
      select: seleccionMatriz,
    });
  }

  /** Reemplaza secciones, privilegios y niveles de una matriz en borrador. */
  async guardarEstructura(matrizId: number, secciones: SeccionMatriz[]) {
    await this.prisma.$transaction(async (tx) => {
      await tx.seccionPrivilegios.deleteMany({ where: { matrizId } });
      for (const [i, s] of secciones.entries()) {
        await tx.seccionPrivilegios.create({
          data: {
            matrizId,
            titulo: s.titulo.trim(),
            orden: i + 1,
            privilegios: {
              create: s.privilegios.map((p, j) => ({
                texto: p.texto.trim(),
                subgrupo: p.subgrupo?.trim() || null,
                orden: j + 1,
                niveles: {
                  create: Object.entries(p.niveles)
                    .filter(([, valor]) => valor.trim() !== '')
                    .map(([anio, valor]) => ({ anio, valor: valor.trim() })),
                },
              })),
            },
          },
        });
      }
      await tx.matrizPrivilegios.update({ where: { id: matrizId }, data: { actualizadoEn: new Date() } });
    });
  }

  /** Copia una matriz (estructura y niveles) como borrador nuevo. */
  async copiar(origen: MatrizCompleta, version: number) {
    const nueva = await this.prisma.matrizPrivilegios.create({
      data: {
        programaId: origen.programaId,
        version,
        estado: 'BORRADOR',
        anios: origen.anios,
        duracionTexto: origen.duracionTexto,
        notasImportacion: origen.notasImportacion,
        copiadaDeId: origen.id,
      },
      select: { id: true },
    });
    await this.guardarEstructura(nueva.id, secciones(origen));
    return nueva;
  }

  crearVacia(programaId: number, anios: string[]) {
    return this.prisma.matrizPrivilegios.create({
      data: { programaId, version: 1, estado: 'BORRADOR', anios },
      select: { id: true },
    });
  }

  async validar(matrizId: number, validadaPorId: number) {
    await this.prisma.matrizPrivilegios.update({
      where: { id: matrizId },
      data: { estado: 'VALIDADA', validadaPorId, fechaValidacion: new Date() },
    });
  }

  /** Activas cuyo programa es este o lo tiene como programa base (los R1 de Cardiología en Clínica Médica). */
  inscripcionesDelPrograma(programaId: number) {
    return this.prisma.inscripcion.findMany({
      where: { estado: 'ACTIVA', OR: [{ programaId }, { programa: { programaBaseId: programaId } }] },
      select: seleccionInscripcion,
    });
  }

  inscripcion(id: number) {
    return this.prisma.inscripcion.findUnique({ where: { id }, select: seleccionInscripcion });
  }

  inscripcionesDe(residenteId: number) {
    return this.prisma.inscripcion.findMany({ where: { residenteId }, select: seleccionInscripcion });
  }

  inscripcionActiva(residenteId: number) {
    return this.prisma.inscripcion.findFirst({
      where: { residenteId, estado: 'ACTIVA' },
      select: seleccionInscripcion,
    });
  }

  /** Ficha vigente (la última versión) de una inscripción en un ciclo. */
  fichaVigente(inscripcionId: number, cicloId: number) {
    return this.prisma.fichaPrivilegios.findFirst({
      where: { inscripcionId, cicloId, estado: { not: 'REEMPLAZADA' } },
      orderBy: { version: 'desc' },
      select: seleccionFicha,
    });
  }

  fichasDe(inscripcionId: number) {
    return this.prisma.fichaPrivilegios.findMany({
      where: { inscripcionId },
      orderBy: [{ ciclo: { fechaInicio: 'desc' } }, { version: 'desc' }],
      select: seleccionFicha,
    });
  }

  ficha(id: number) {
    return this.prisma.fichaPrivilegios.findUnique({ where: { id }, select: seleccionFicha });
  }

  /** Fichas vigentes del ciclo armadas con la matriz de estos programas (opcional: solo en un estado). */
  fichasVigentesDe(programaIds: number[], cicloId: number, estado?: 'PENDIENTE_FIRMA' | 'FIRMADA') {
    return this.prisma.fichaPrivilegios.findMany({
      where: {
        cicloId,
        estado: estado ?? { not: 'REEMPLAZADA' },
        matrizOrigen: { programaId: { in: programaIds } },
      },
      orderBy: [{ inscripcion: { residente: { apellidos: 'asc' } } }],
      select: seleccionFicha,
    });
  }

  /** Crea una ficha; si reemplaza a otra, la anterior queda REEMPLAZADA (todo junto). */
  async crearFicha(datos: DatosFicha, reemplazaA?: { id: number; version: number }) {
    const { items, ...ficha } = datos;
    return this.prisma.$transaction(async (tx) => {
      if (reemplazaA) {
        await tx.fichaPrivilegios.update({ where: { id: reemplazaA.id }, data: { estado: 'REEMPLAZADA' } });
      }
      return tx.fichaPrivilegios.create({
        data: {
          ...ficha,
          version: reemplazaA ? reemplazaA.version + 1 : 1,
          reemplazaAId: reemplazaA?.id ?? null,
          items: { create: items },
        },
        select: { id: true, version: true },
      });
    });
  }

  async firmar(id: number, comentario: string | null) {
    const r = await this.prisma.fichaPrivilegios.updateMany({
      where: { id, estado: 'PENDIENTE_FIRMA' },
      data: {
        estado: 'FIRMADA',
        aceptoTerminos: true,
        comentarioResidente: comentario,
        fechaFirma: new Date(),
      },
    });
    return r.count === 1;
  }

  async programasDelDocente(usuarioId: number) {
    const filas = await this.prisma.programaDocente.findMany({
      where: { docenteId: usuarioId },
      select: { programaId: true },
    });
    return filas.map((f) => f.programaId);
  }

  async esResidenteActivo(usuarioId: number) {
    return (await this.prisma.inscripcion.count({ where: { residenteId: usuarioId, estado: 'ACTIVA' } })) > 0;
  }
}

/** Estructura editable de una matriz (secciones → privilegios → nivel por año). */
export function secciones(m: MatrizCompleta): SeccionMatriz[] {
  return m.secciones.map((s) => ({
    titulo: s.titulo,
    privilegios: s.privilegios.map((p) => ({
      texto: p.texto,
      subgrupo: p.subgrupo,
      niveles: Object.fromEntries(p.niveles.map((n) => [n.anio, n.valor])),
    })),
  }));
}
