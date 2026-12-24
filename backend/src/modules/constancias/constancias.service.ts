import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { RAIZ_BACKEND, rutaAsset } from '../../config/rutas';
import {
  EJEMPLO_CONSTANCIA,
  renderizarConstancia,
  VARIABLES_CONSTANCIA,
  variablesDesconocidas,
} from '../../shared/domain/constancia';
import { etiquetaInscripcion, nombrePrograma } from '../../shared/domain/etiqueta-inscripcion';
import { AppError } from '../../shared/errors/app-error';
import type { Actor, BusEventos } from '../../shared/events/bus-eventos';
import type { ConfiguracionDto } from './constancias.dto';
import type {
  Configuracion,
  ConstanciaGuardada,
  ConstanciasRepository,
  InscripcionConstancia,
} from './constancias.repository';
import { pdfConstancia } from './pdf-constancia';

export interface Archivo {
  contenido: Buffer;
  tipoContenido: string;
  nombre: string;
}

/**
 * Constancias de residencia: se generan al instante, sin aprobación ni vencimiento, durante la
 * residencia o después. El texto sale de la plantilla editable y queda guardado tal cual se emitió.
 */
export class ConstanciasService {
  constructor(
    private readonly repositorio: ConstanciasRepository,
    private readonly bus: BusEventos,
  ) {}

  // ---------------------------------------------------------------- residente

  /** Programas del residente (para pedir la constancia) e historial de las emitidas. */
  async misConstancias(residenteId: number) {
    const [inscripciones, constancias] = await Promise.all([
      this.repositorio.inscripcionesDe(residenteId),
      this.repositorio.constanciasDe(residenteId),
    ]);
    const orden = (i: InscripcionConstancia) => (i.estado === 'ACTIVA' ? 0 : 1);
    return {
      programas: [...inscripciones]
        .sort((a, b) => orden(a) - orden(b))
        .map((i) => ({
          inscripcionId: i.id,
          etiqueta: etiquetaInscripcion(i),
          estado: i.estado,
          puedeEmitir: i.estado !== 'BAJA',
        })),
      constancias: constancias.map(filaConstancia),
    };
  }

  async emitirPropia(residenteId: number, inscripcionId: number, actor: Actor) {
    const ins = await this.repositorio.inscripcion(inscripcionId);
    if (!ins || ins.residenteId !== residenteId) throw AppError.noEncontrado('Inscripción');
    return this.emitir(ins, actor);
  }

  async pdfPropio(residenteId: number, id: number) {
    const c = await this.repositorio.constancia(id);
    if (!c || c.residenteId !== residenteId) throw AppError.noEncontrado('Constancia');
    return this.pdf(c);
  }

  // ---------------------------------------------------------------- admin

  async listado(busqueda: string | undefined, pagina: number, porPagina: number) {
    const [total, filas] = await Promise.all([
      this.repositorio.contar(busqueda),
      this.repositorio.listado(busqueda, (pagina - 1) * porPagina, porPagina),
    ]);
    return { total, pagina, porPagina, filas: filas.map(filaConstancia) };
  }

  /** Programas de los residentes que coinciden con la búsqueda (DNI, apellido o nombre). */
  async buscarInscripciones(busqueda: string) {
    const inscripciones = await this.repositorio.buscarInscripciones(busqueda);
    return inscripciones.map((i) => ({
      inscripcionId: i.id,
      residente: {
        apellidos: i.residente.apellidos,
        nombres: i.residente.nombres,
        numeroDocumento: i.residente.numeroDocumento,
      },
      etiqueta: etiquetaInscripcion(i),
      estado: i.estado,
      puedeEmitir: i.estado !== 'BAJA',
    }));
  }

  async emitirDesdeAdmin(inscripcionId: number, actor: Actor) {
    const ins = await this.repositorio.inscripcion(inscripcionId);
    if (!ins) throw AppError.noEncontrado('Inscripción');
    return this.emitir(ins, actor);
  }

  async pdfAdmin(id: number) {
    const c = await this.repositorio.constancia(id);
    if (!c) throw AppError.noEncontrado('Constancia');
    return this.pdf(c);
  }

  // ---------------------------------------------------------------- configuración

  async configuracion() {
    const c = await this.repositorio.configuracion();
    return {
      nombreInstitucion: c.nombreInstitucion,
      nombreDepartamento: c.nombreDepartamento,
      nombreJefeDocencia: c.nombreJefeDocencia,
      cargoJefeDocencia: c.cargoJefeDocencia,
      ciudadEmision: c.ciudadEmision,
      piePaginaTexto: c.piePaginaTexto,
      formatoFechaConstancia: c.formatoFechaConstancia,
      plantillaConstancia: c.plantillaConstancia,
      tieneFirma: Boolean(c.firmaJefeDocenciaPath && existsSync(rutaAsset(c.firmaJefeDocenciaPath))),
      variables: VARIABLES_CONSTANCIA,
      actualizadoEn: c.actualizadoEn,
    };
  }

  async guardarConfiguracion(dto: ConfiguracionDto, actor: Actor) {
    validarPlantilla(dto.plantillaConstancia);
    await this.repositorio.actualizarConfiguracion(dto);
    this.auditar(actor, 'CONFIGURACION_MODIFICACION', 'ConfiguracionInstitucional', 1, {
      nombreJefeDocencia: dto.nombreJefeDocencia,
      formatoFechaConstancia: dto.formatoFechaConstancia,
    });
    return this.configuracion();
  }

  /** Guarda la imagen de la firma (las constancias ya emitidas se re-imprimen con la firma vigente). */
  async guardarFirma(dataUrl: string, actor: Actor, carpeta = rutaAsset('assets/subidos')) {
    const [, tipo, base64] = /^data:image\/(png|jpeg);base64,(.+)$/.exec(dataUrl) ?? [];
    const bytes = Buffer.from(base64 ?? '', 'base64');
    const esPng = bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const esJpg = bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
    if (!(tipo === 'png' ? esPng : esJpg))
      throw AppError.solicitudInvalida('La imagen no es un PNG o JPG válido');
    if (bytes.length > 500 * 1024)
      throw AppError.solicitudInvalida('La imagen de la firma puede pesar hasta 500 KB');

    await mkdir(carpeta, { recursive: true });
    const archivo = path.join(carpeta, `firma-${Date.now()}.${tipo === 'png' ? 'png' : 'jpg'}`);
    await writeFile(archivo, bytes);
    const relativa = path.relative(RAIZ_BACKEND, archivo);
    await this.repositorio.actualizarConfiguracion({
      firmaJefeDocenciaPath: relativa.startsWith('..') ? archivo : relativa.split(path.sep).join('/'),
    });
    this.auditar(actor, 'FIRMA_MODIFICACION', 'ConfiguracionInstitucional', 1, {});
    return this.configuracion();
  }

  /** Imagen de la firma vigente (para mostrarla en la pantalla de configuración). */
  async firma(): Promise<Archivo> {
    const c = await this.repositorio.configuracion();
    const ruta = c.firmaJefeDocenciaPath ? rutaAsset(c.firmaJefeDocenciaPath) : null;
    if (!ruta || !existsSync(ruta)) throw AppError.noEncontrado('Firma');
    return {
      contenido: await readFile(ruta),
      tipoContenido: ruta.endsWith('.png') ? 'image/png' : 'image/jpeg',
      nombre: path.basename(ruta),
    };
  }

  /** Vista previa con datos de ejemplo y la configuración que se está editando (sin guardarla). */
  async vistaPrevia(dto: ConfiguracionDto): Promise<Archivo> {
    validarPlantilla(dto.plantillaConstancia);
    const c = await this.repositorio.configuracion();
    const contenido = renderizarConstancia(
      dto.plantillaConstancia,
      EJEMPLO_CONSTANCIA,
      dto.formatoFechaConstancia,
    );
    return {
      contenido: await pdfConstancia({
        contenido,
        fechaEmision: new Date(),
        firmante: dto.nombreJefeDocencia,
        cargoFirmante: dto.cargoJefeDocencia,
        institucion: {
          ...institucion(c),
          ciudadEmision: dto.ciudadEmision,
          piePaginaTexto: dto.piePaginaTexto,
        },
      }),
      tipoContenido: 'application/pdf',
      nombre: 'constancia-vista-previa.pdf',
    };
  }

  // ---------------------------------------------------------------- privados

  private async emitir(ins: InscripcionConstancia, actor: Actor) {
    if (ins.estado === 'BAJA') {
      throw AppError.reglaDeNegocio('No se emiten constancias de un programa dado de baja');
    }
    if (ins.estado === 'EGRESADO' && !ins.fechaFinReal) {
      throw AppError.reglaDeNegocio('El programa finalizado no tiene cargada la fecha de egreso');
    }
    const c = await this.repositorio.configuracion();
    const r = ins.residente;
    const contenido = renderizarConstancia(
      c.plantillaConstancia,
      {
        tratamiento: r.tratamiento,
        genero: r.genero,
        apellidos: r.apellidos,
        nombres: r.nombres,
        numeroDocumento: r.numeroDocumento,
        matriculaNacional: r.matriculaNacional,
        denominacion: ins.programa.denominacionConstancia,
        estado: ins.estado,
        fechaInicio: ins.fechaInicio,
        fechaFinPrevista: ins.fechaFinPrevista,
        fechaFinReal: ins.fechaFinReal,
      },
      c.formatoFechaConstancia,
    );
    const creada = await this.repositorio.emitir({
      residenteId: ins.residenteId,
      inscripcionId: ins.id,
      emitidaPorId: actor.usuarioId!,
      contenido,
      firmante: c.nombreJefeDocencia,
      cargoFirmante: c.cargoJefeDocencia,
    });
    this.auditar(actor, 'CONSTANCIA_EMITIDA', 'Constancia', creada.id, {
      numero: creada.numero,
      programa: nombrePrograma(ins.programa),
      residenteId: ins.residenteId,
    });
    return creada;
  }

  private async pdf(c: ConstanciaGuardada): Promise<Archivo> {
    const config = await this.repositorio.configuracion();
    return {
      contenido: await pdfConstancia({
        contenido: c.contenido,
        fechaEmision: c.fechaEmision,
        firmante: c.firmante,
        cargoFirmante: c.cargoFirmante,
        institucion: institucion(config),
      }),
      tipoContenido: 'application/pdf',
      nombre: `constancia-${c.residente.numeroDocumento}-${c.numero}.pdf`,
    };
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

function institucion(c: Configuracion) {
  return {
    nombreInstitucion: c.nombreInstitucion,
    nombreDepartamento: c.nombreDepartamento,
    ciudadEmision: c.ciudadEmision,
    logoAcreditacionPath: c.logoAcreditacionPath,
    firmaJefeDocenciaPath: c.firmaJefeDocenciaPath,
    piePaginaTexto: c.piePaginaTexto,
  };
}

function validarPlantilla(plantilla: string) {
  const desconocidas = variablesDesconocidas(plantilla);
  if (desconocidas.length > 0) {
    throw AppError.solicitudInvalida(
      `La plantilla usa variables que no existen: ${desconocidas.map((v) => `{${v}}`).join(', ')}`,
    );
  }
}

function filaConstancia(c: ConstanciaGuardada) {
  return {
    id: c.id,
    numero: c.numero,
    fechaEmision: c.fechaEmision,
    residente: c.residente,
    programa: etiquetaInscripcion(c.inscripcion),
    emitidaPorElResidente: c.emitidaPor.id === c.residenteId,
    emitidaPor: `${c.emitidaPor.apellidos}, ${c.emitidaPor.nombres}`,
  };
}
