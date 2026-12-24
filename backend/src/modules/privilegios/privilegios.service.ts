import { conTratamiento } from '../../shared/domain/tratamiento';
import { readFileSync } from 'node:fs';
import { rutaAsset } from '../../config/rutas';
import { aniosDelPrograma, etiquetaAnio } from '../../shared/domain/anio-cursada';
import { etiquetaInscripcion, nombrePrograma } from '../../shared/domain/etiqueta-inscripcion';
import { calcularProgramaResponsable } from '../../shared/domain/programa-responsable';
import { AppError } from '../../shared/errors/app-error';
import type { Actor, BusEventos } from '../../shared/events/bus-eventos';
import { columnaDeMatriz, erroresDeMatriz, marcarCambios, mismoContenido } from './dominio/fichas';
import type { MatrizDto } from './privilegios.dto';
import {
  type Ciclo,
  type FichaCompleta,
  type InscripcionPrivilegios,
  type MatrizCompleta,
  type PrismaPrivilegiosRepository,
  type ResumenMatriz,
  secciones,
} from './privilegios.repository';
import type { PdfPrivilegios } from './pdf-privilegios';

/** Textos de la escala y de la ficha personal (privilegios.json). */
export interface TextosPrivilegios {
  escala_documento_general: {
    introduccion: string;
    grupos: Record<string, number[]>;
    niveles: Record<string, string>;
  };
  ficha_personal: {
    titulo: string;
    introduccion: string;
    nota: string;
    escala_titulo: string;
    escala: Record<string, string>;
    firmas: string[];
  };
}

let textosCache: TextosPrivilegios | null = null;
export function textosPrivilegios(): TextosPrivilegios {
  textosCache ??= JSON.parse(
    readFileSync(rutaAsset('prisma/seed-data/privilegios.json'), 'utf8'),
  ) as TextosPrivilegios;
  return textosCache;
}

/**
 * Privilegios: matrices por programa y ciclo (Docencia las edita, un docente del programa las valida)
 * y fichas personales, que se generan solas al validar la matriz o al cambiar la inscripción.
 */
export class PrivilegiosService {
  constructor(
    private readonly repositorio: PrismaPrivilegiosRepository,
    private readonly pdf: PdfPrivilegios,
    private readonly bus: BusEventos,
  ) {}

  // ================================================================ fichas (generación)

  /** Genera o actualiza las fichas de los residentes que responden a este programa en el ciclo. */
  async generarFichasDelPrograma(programaId: number, ciclo: Ciclo): Promise<number> {
    const matriz = await this.repositorio.ultimaValidada(programaId);
    if (!matriz) return 0;
    let generadas = 0;
    for (const ins of await this.repositorio.inscripcionesDelPrograma(programaId)) {
      if (calcularProgramaResponsable(ins.programa, ins.anioActual) !== programaId) continue;
      if (await this.fichaPara(ins, ciclo, matriz)) generadas += 1;
    }
    return generadas;
  }

  /** Al empezar un ciclo lectivo: fichas nuevas de todos los programas con matriz validada. */
  async generarFichasDelCiclo(ciclo: Ciclo): Promise<number> {
    let total = 0;
    for (const p of await this.repositorio.programas())
      total += await this.generarFichasDelPrograma(p.id, ciclo);
    return total;
  }

  /** Alta de inscripción o cambio de año a mitad de ciclo: ficha nueva si la matriz ya está validada. */
  async alCambiarInscripcion(inscripcionId: number) {
    const [ciclo, ins] = await Promise.all([
      this.repositorio.cicloActivo(),
      this.repositorio.inscripcion(inscripcionId),
    ]);
    if (!ciclo || !ins || ins.estado !== 'ACTIVA') return;
    const responsable = calcularProgramaResponsable(ins.programa, ins.anioActual);
    const matriz = await this.repositorio.ultimaValidada(responsable);
    if (matriz) await this.fichaPara(ins, ciclo, matriz);
  }

  /**
   * Ficha de una inscripción con la columna de su año. Si ya tenía ficha:
   * - otro año (cambio a mitad de ciclo): versión nueva que tiene que firmar;
   * - mismo año y Docencia corrigió la matriz: versión nueva con los cambios marcados, sin pedir otra firma.
   */
  private async fichaPara(
    ins: InscripcionPrivilegios,
    ciclo: Ciclo,
    matriz: MatrizCompleta,
  ): Promise<boolean> {
    if (!matriz.anios.includes(ins.anioActual)) return false;
    const items = columnaDeMatriz(secciones(matriz), ins.anioActual);
    const vigente = await this.repositorio.fichaVigente(ins.id, ciclo.id);
    const base = {
      inscripcionId: ins.id,
      cicloId: ciclo.id,
      anioCursado: ins.anioActual,
      matrizOrigenId: matriz.id,
    };
    if (!vigente) {
      await this.repositorio.crearFicha({
        ...base,
        estado: 'PENDIENTE_FIRMA',
        motivoCambio: null,
        aceptoTerminos: false,
        comentarioResidente: null,
        fechaFirma: null,
        items,
      });
      return true;
    }
    if (vigente.anioCursado !== ins.anioActual) {
      await this.repositorio.crearFicha(
        {
          ...base,
          estado: 'PENDIENTE_FIRMA',
          motivoCambio: `Cambio de año: ${vigente.anioCursado} → ${ins.anioActual}`,
          aceptoTerminos: false,
          comentarioResidente: null,
          fechaFirma: null,
          items,
        },
        vigente,
      );
      return true;
    }
    if (mismoContenido(vigente.items, items)) return false;
    const firmada = vigente.estado === 'FIRMADA';
    await this.repositorio.crearFicha(
      {
        ...base,
        estado: firmada ? 'FIRMADA' : 'PENDIENTE_FIRMA',
        motivoCambio: `Actualizada por Docencia${firmada ? ': conserva la firma anterior' : ''}`,
        aceptoTerminos: vigente.aceptoTerminos,
        comentarioResidente: vigente.comentarioResidente,
        fechaFirma: vigente.fechaFirma,
        items: marcarCambios(vigente.items, items),
      },
      vigente,
    );
    return true;
  }

  // ================================================================ residente

  async misPrivilegios(residenteId: number, inscripcionId?: number) {
    const ins = inscripcionId
      ? await this.repositorio.inscripcion(inscripcionId)
      : await this.repositorio.inscripcionActiva(residenteId);
    if (!ins || ins.residenteId !== residenteId) {
      throw inscripcionId
        ? AppError.noEncontrado('Inscripción')
        : AppError.reglaDeNegocio('No tenés un programa en curso');
    }
    const fichas = await this.repositorio.fichasDe(ins.id);
    const vigente = fichas.find((f) => f.estado !== 'REEMPLAZADA') ?? null;
    return {
      inscripcion: { id: ins.id, etiqueta: etiquetaInscripcion(ins), soloLectura: ins.estado !== 'ACTIVA' },
      vigente: vigente ? vistaFicha(vigente) : null,
      historial: fichas.filter((f) => f.id !== vigente?.id).map(resumenFicha),
      escala: textosPrivilegios().ficha_personal,
    };
  }

  async miFicha(residenteId: number, id: number) {
    return vistaFicha(await this.fichaPropia(residenteId, id));
  }

  async firmar(residenteId: number, id: number, comentario: string | null, actor: Actor) {
    const f = await this.fichaPropia(residenteId, id);
    if (f.estado === 'REEMPLAZADA')
      throw AppError.reglaDeNegocio('Esa versión de la ficha ya fue reemplazada');
    if (f.estado === 'FIRMADA') throw AppError.reglaDeNegocio('La ficha ya está firmada');
    if (f.inscripcion.estado !== 'ACTIVA') throw AppError.reglaDeNegocio('Es un programa finalizado');
    if (!(await this.repositorio.firmar(id, comentario)))
      throw AppError.conflicto('La ficha cambió: volvé a cargarla');
    this.auditar(actor, 'FICHA_FIRMADA', 'FichaPrivilegios', id, { version: f.version, anio: f.anioCursado });
    return vistaFicha((await this.repositorio.ficha(id))!);
  }

  /** El residente descarga su ficha solo después de dar la conformidad. */
  async pdfPropio(residenteId: number, id: number) {
    const f = await this.fichaPropia(residenteId, id);
    if (!f.fechaFirma)
      throw AppError.reglaDeNegocio('Primero firmá tu conformidad: después podés descargar el PDF');
    return this.pdf.ficha(vistaFicha(f), textosPrivilegios());
  }

  // ================================================================ docente

  /** Matrices de sus programas (no ve las fichas de los residentes). */
  async panelDocente(usuarioId: number) {
    const programaIds = await this.repositorio.programasDelDocente(usuarioId);
    if (programaIds.length === 0) return { matrices: [], puedeValidar: false };
    const [programas, matrices, esJR] = await Promise.all([
      this.repositorio.programas(),
      this.repositorio.matrices(programaIds),
      this.repositorio.esResidenteActivo(usuarioId),
    ]);
    return {
      puedeValidar: !esJR,
      matrices: programas
        .filter((p) => programaIds.includes(p.id))
        .map((p) => ({
          programa: { id: p.id, nombre: nombrePrograma(p) },
          matriz: vigenteDe(matrices, p.id),
        })),
    };
  }

  async matrizDocente(usuarioId: number, id: number) {
    const m = await this.matrizExistente(id);
    if (!(await this.repositorio.programasDelDocente(usuarioId)).includes(m.programaId)) {
      throw AppError.noEncontrado('Matriz');
    }
    return vistaMatriz(m, await this.esUltimaVersion(m));
  }

  /** El docente revisa la matriz que armó Docencia y la valida: ahí se generan las fichas. */
  async validar(usuarioId: number, id: number, actor: Actor) {
    const m = await this.matrizExistente(id);
    if (!(await this.repositorio.programasDelDocente(usuarioId)).includes(m.programaId)) {
      throw AppError.noEncontrado('Matriz');
    }
    if (await this.repositorio.esResidenteActivo(usuarioId)) {
      throw AppError.sinPermiso('El jefe de residentes no valida la matriz de privilegios');
    }
    if (m.estado !== 'BORRADOR') throw AppError.reglaDeNegocio('La matriz ya está validada');
    if (!(await this.esUltimaVersion(m)))
      throw AppError.reglaDeNegocio('Hay una versión más nueva de esta matriz');
    if (!m.secciones.some((s) => s.privilegios.length > 0)) {
      throw AppError.reglaDeNegocio('La matriz está vacía: pedile a Docencia que la cargue');
    }
    await this.repositorio.validar(id, usuarioId);
    const ciclo = await this.repositorio.cicloActivo();
    const fichas = ciclo ? await this.generarFichasDelPrograma(m.programaId, ciclo) : 0;
    this.auditar(actor, 'MATRIZ_VALIDADA', 'MatrizPrivilegios', id, {
      programa: m.programa.nombre,
      version: m.version,
      fichasGeneradas: fichas,
    });
    return { fichasGeneradas: fichas };
  }

  // ================================================================ admin

  /** Estado de las matrices de todos los programas en un ciclo, con las fichas firmadas y pendientes. */
  async panelAdmin(cicloId?: number) {
    const ciclos = await this.repositorio.ciclos();
    const ciclo = ciclos.find((c) => (cicloId ? c.id === cicloId : c.estado === 'ACTIVO')) ?? ciclos[0];
    if (!ciclo) return { ciclos, ciclo: null, programas: [] };
    const programas = await this.repositorio.programas();
    const [matrices, fichas] = await Promise.all([
      this.repositorio.matrices(),
      this.repositorio.fichasVigentesDe(
        programas.map((p) => p.id),
        ciclo.id,
      ),
    ]);
    return {
      ciclos,
      ciclo,
      programas: programas
        .filter((p) => p.activo || matrices.some((m) => m.programaId === p.id))
        .map((p) => {
          const propias = fichas.filter((f) => f.matrizOrigen.programa.id === p.id);
          return {
            programa: { id: p.id, nombre: nombrePrograma(p), tipo: p.tipo },
            matriz: vigenteDe(matrices, p.id),
            fichasFirmadas: propias.filter((f) => f.estado === 'FIRMADA').length,
            fichasPendientes: propias.filter((f) => f.estado === 'PENDIENTE_FIRMA').length,
          };
        }),
    };
  }

  async matrizAdmin(id: number) {
    const m = await this.matrizExistente(id);
    return vistaMatriz(m, await this.esUltimaVersion(m));
  }

  /** Docencia edita la matriz en borrador (la validada no se toca: se crea una versión nueva). */
  async guardarMatriz(id: number, dto: MatrizDto, actor: Actor) {
    const m = await this.matrizEditable(id);
    const errores = erroresDeMatriz(dto.secciones, m.anios);
    if (errores.length > 0) throw AppError.reglaDeNegocio(errores[0], { errores });
    await this.repositorio.guardarEstructura(id, dto.secciones);
    this.auditar(actor, 'MATRIZ_EDITADA', 'MatrizPrivilegios', id, {
      programa: m.programa.nombre,
      privilegios: dto.secciones.reduce((n, s) => n + s.privilegios.length, 0),
    });
    return this.matrizAdmin(id);
  }

  async nuevaVersion(id: number, actor: Actor) {
    const m = await this.matrizExistente(id);
    if (m.estado !== 'VALIDADA')
      throw AppError.reglaDeNegocio('La matriz está en borrador: se edita directamente');
    if (!(await this.esUltimaVersion(m)))
      throw AppError.conflicto('Ya hay una versión más nueva de esta matriz');
    const nueva = await this.repositorio.copiar(m, m.version + 1);
    this.auditar(actor, 'MATRIZ_NUEVA_VERSION', 'MatrizPrivilegios', nueva.id, {
      programa: m.programa.nombre,
      version: m.version + 1,
    });
    return { id: nueva.id };
  }

  /** Programa sin matriz (no tenía documento): se crea vacía para cargarla. */
  async crearMatriz(programaId: number, actor: Actor) {
    const programa = await this.repositorio.programa(programaId);
    if (!programa) throw AppError.noEncontrado('Programa');
    if (await this.repositorio.ultimaVersion(programaId))
      throw AppError.conflicto('El programa ya tiene matriz');
    // Si hace los primeros años en el programa base, su matriz empieza después (Cardiología: desde R2)
    const anios = aniosDelPrograma(programa).filter(
      (a) => !(programa.programaBaseId && a !== 'JR' && Number(a) <= programa.aniosEnProgramaBase),
    );
    const nueva = await this.repositorio.crearVacia(programaId, anios);
    this.auditar(actor, 'MATRIZ_ALTA', 'MatrizPrivilegios', nueva.id, { programa: programa.nombre });
    return nueva;
  }

  async fichasDelPrograma(programaId: number, cicloId?: number, estado?: 'PENDIENTE_FIRMA' | 'FIRMADA') {
    const ciclo = await this.cicloOActivo(cicloId);
    if (!ciclo) return { ciclo: null, fichas: [] };
    const fichas = await this.repositorio.fichasVigentesDe([programaId], ciclo.id, estado);
    return { ciclo, fichas: fichas.map(resumenFichaDeResidente) };
  }

  /** Varias fichas de un programa en un solo PDF (ej. todas las firmadas de una residencia). */
  async pdfFichasDelPrograma(programaId: number, cicloId?: number, estado?: 'PENDIENTE_FIRMA' | 'FIRMADA') {
    const ciclo = await this.cicloOActivo(cicloId);
    const fichas = ciclo ? await this.repositorio.fichasVigentesDe([programaId], ciclo.id, estado) : [];
    if (fichas.length === 0) throw AppError.reglaDeNegocio('No hay fichas para imprimir con ese filtro');
    return this.pdf.fichas(fichas.map(vistaFicha), textosPrivilegios());
  }

  async fichaAdmin(id: number) {
    const f = await this.repositorio.ficha(id);
    if (!f) throw AppError.noEncontrado('Ficha');
    return vistaFicha(f);
  }

  async pdfFicha(id: number) {
    return this.pdf.ficha(await this.fichaAdmin(id), textosPrivilegios());
  }

  async pdfMatriz(id: number) {
    return this.pdf.matriz(await this.matrizAdmin(id), textosPrivilegios());
  }

  // ================================================================ privados

  private async cicloOActivo(cicloId?: number) {
    return cicloId
      ? (await this.repositorio.ciclos()).find((c) => c.id === cicloId)
      : this.repositorio.cicloActivo();
  }

  private async matrizExistente(id: number) {
    const m = await this.repositorio.matriz(id);
    if (!m) throw AppError.noEncontrado('Matriz');
    return m;
  }

  private async matrizEditable(id: number) {
    const m = await this.matrizExistente(id);
    if (m.estado !== 'BORRADOR') {
      throw AppError.reglaDeNegocio('La matriz está validada: para corregirla, creá una versión nueva');
    }
    if (!(await this.esUltimaVersion(m)))
      throw AppError.reglaDeNegocio('Hay una versión más nueva de esta matriz');
    return m;
  }

  private async esUltimaVersion(m: MatrizCompleta) {
    return (await this.repositorio.ultimaVersion(m.programaId))?.id === m.id;
  }

  private async fichaPropia(residenteId: number, id: number) {
    const f = await this.repositorio.ficha(id);
    if (!f || f.inscripcion.residenteId !== residenteId) throw AppError.noEncontrado('Ficha');
    return f;
  }

  private auditar(
    actor: Actor,
    accion: string,
    entidad: string,
    id: number,
    detalle: Record<string, unknown>,
  ) {
    this.bus.emitir('accion.auditable', { actor, accion, entidad, entidadId: id, detalle });
  }
}

// ================================================================ vistas

function vigenteDe(matrices: ResumenMatriz[], programaId: number) {
  const m = matrices.find((x) => x.programaId === programaId); // vienen ordenadas por versión desc
  if (!m) return null;
  return {
    id: m.id,
    version: m.version,
    estado: m.estado,
    notas: m.notasImportacion.length,
    fechaValidacion: m.fechaValidacion,
    validadaPor: m.validadaPor
      ? conTratamiento(m.validadaPor.tratamiento, `${m.validadaPor.apellidos}, ${m.validadaPor.nombres}`)
      : null,
  };
}

export function vistaMatriz(m: MatrizCompleta, esUltimaVersion: boolean) {
  return {
    id: m.id,
    version: m.version,
    estado: m.estado,
    editable: m.estado === 'BORRADOR' && esUltimaVersion,
    esUltimaVersion,
    anios: m.anios,
    etiquetasAnios: m.anios.map((a) => etiquetaAnio(a, m.programa.tipo)),
    duracionTexto: m.duracionTexto,
    /** Subgrupos (en la práctica, solo Cirugía General). */
    usaSubgrupos: m.secciones.some((s) => s.privilegios.some((p) => p.subgrupo)),
    programa: {
      id: m.programa.id,
      nombre: nombrePrograma(m.programa),
      tipo: m.programa.tipo,
      servicio: m.programa.servicio,
    },
    validadaPor: m.validadaPor
      ? conTratamiento(m.validadaPor.tratamiento, `${m.validadaPor.apellidos}, ${m.validadaPor.nombres}`)
      : null,
    fechaValidacion: m.fechaValidacion,
    actualizadoEn: m.actualizadoEn,
    secciones: secciones(m),
    /** Referencia de los niveles de autonomía (texto del documento general). */
    escala: textosPrivilegios().escala_documento_general,
  };
}
export type VistaMatriz = ReturnType<typeof vistaMatriz>;

export function vistaFicha(f: FichaCompleta) {
  const grupos: {
    titulo: string;
    items: { subgrupo: string | null; texto: string; nivel: string; modificado: boolean }[];
  }[] = [];
  for (const i of f.items) {
    let g = grupos.find((x) => x.titulo === i.seccion);
    if (!g) grupos.push((g = { titulo: i.seccion, items: [] }));
    g.items.push({ subgrupo: i.subgrupo, texto: i.texto, nivel: i.nivel, modificado: i.modificado });
  }
  const v = f.matrizOrigen.validadaPor;
  return {
    id: f.id,
    version: f.version,
    estado: f.estado,
    anioCursado: f.anioCursado,
    anio: etiquetaAnio(f.anioCursado, f.inscripcion.programa.tipo),
    ciclo: f.ciclo,
    residente: f.inscripcion.residente,
    programa: nombrePrograma(f.inscripcion.programa),
    /** Programa de la matriz (en R1 con programa base, el programa base). */
    programaMatriz: nombrePrograma(f.matrizOrigen.programa),
    validadaPor: v ? conTratamiento(v.tratamiento, `${v.apellidos}, ${v.nombres}`) : null,
    fechaValidacion: f.matrizOrigen.fechaValidacion,
    motivoCambio: f.motivoCambio,
    fechaFirma: f.fechaFirma,
    comentarioResidente: f.comentarioResidente,
    creadoEn: f.creadoEn,
    conservaFirmaAnterior:
      f.estado === 'FIRMADA' && f.version > 1 && !!f.fechaFirma && f.fechaFirma < f.creadoEn,
    puedeFirmar: f.estado === 'PENDIENTE_FIRMA' && f.inscripcion.estado === 'ACTIVA',
    secciones: grupos,
  };
}
export type VistaFicha = ReturnType<typeof vistaFicha>;

function resumenFicha(f: FichaCompleta) {
  return {
    id: f.id,
    version: f.version,
    estado: f.estado,
    ciclo: f.ciclo.nombre,
    anio: etiquetaAnio(f.anioCursado, f.inscripcion.programa.tipo),
    fechaFirma: f.fechaFirma,
    creadoEn: f.creadoEn,
    motivoCambio: f.motivoCambio,
  };
}

function resumenFichaDeResidente(f: FichaCompleta) {
  return {
    ...resumenFicha(f),
    residente: f.inscripcion.residente,
    programa: etiquetaInscripcion(f.inscripcion),
  };
}
