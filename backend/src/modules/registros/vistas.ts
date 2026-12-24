import { conTratamiento } from '../../shared/domain/tratamiento';
import { fechaNumerica } from '../../shared/domain/fechas';
import { nombrePrograma } from '../../shared/domain/etiqueta-inscripcion';
import { AppError } from '../../shared/errors/app-error';
import { estadoRegistro } from './dominio/estado-registro';
import { datosDelRegistro, type DatoMostrado } from './dominio/presentacion';
import type {
  CampoCompleto,
  PlantillaCompleta,
  RegistroCompleto,
  RegistrosRepository,
} from './registros.repository';

/** Lee plantillas una sola vez por request (un listado suele repetir la misma). */
export class CachePlantillas {
  private readonly cache = new Map<number, Promise<PlantillaCompleta | null>>();

  constructor(private readonly repositorio: RegistrosRepository) {}

  async obtener(id: number): Promise<PlantillaCompleta> {
    if (!this.cache.has(id)) this.cache.set(id, this.repositorio.plantilla(id));
    const p = await this.cache.get(id)!;
    if (!p) throw AppError.noEncontrado('Plantilla de registro');
    return p;
  }
}

export function valoresDe(r: RegistroCompleto): Map<number, string> {
  return new Map(r.valores.map((v) => [v.campoId, v.valor]));
}

/** Campos que se pueden cargar: los activos de secciones activas, más los que el registro ya usa. */
export function camposCargables(p: PlantillaCompleta, usados: Set<number> = new Set()): CampoCompleto[] {
  return p.secciones.flatMap((s) => s.campos.filter((c) => (s.activa && c.activo) || usados.has(c.id)));
}

/** Plantilla para dibujar el formulario: solo secciones y campos cargables. */
export function plantillaParaFormulario(p: PlantillaCompleta, usados: Set<number> = new Set()) {
  return {
    id: p.id,
    nombre: p.nombre,
    secciones: p.secciones
      .map((s) => ({
        id: s.id,
        titulo: s.titulo,
        campos: s.campos.filter((c) => (s.activa && c.activo) || usados.has(c.id)).map(campoPublico),
      }))
      .filter((s) => s.campos.length > 0),
  };
}

export function campoPublico(c: CampoCompleto) {
  return {
    id: c.id,
    clave: c.clave,
    etiqueta: c.etiqueta,
    tipo: c.tipo,
    obligatorio: c.obligatorio,
    sensible: c.sensible,
    esProcedimiento: c.esProcedimiento,
    ayuda: c.ayuda,
    opciones: c.opciones,
    condicionCampoId: c.condicionCampoId,
    condicionValores: c.condicionValores,
  };
}

/** Fila de un listado: nunca incluye datos sensibles. */
export function filaRegistro(r: RegistroCompleto, p: PlantillaCompleta) {
  return {
    id: r.id,
    numero: r.numero,
    fechaDesde: r.fechaDesde,
    fechaHasta: r.fechaHasta,
    estado: r.estado,
    anioCursado: r.anioCursado,
    programaResponsable: nombrePrograma(r.programaResponsable),
    plantilla: p.nombre,
    editable: estadoRegistro(r.estado).editable && r.inscripcion.estado === 'ACTIVA',
  };
}

/** Detalle completo; los sensibles se quitan cuando no corresponde mostrarlos. */
export function detalleRegistro(r: RegistroCompleto, p: PlantillaCompleta, incluirSensibles: boolean) {
  const datos: DatoMostrado[] = datosDelRegistro(p.secciones, valoresDe(r)).filter(
    (d) => incluirSensibles || !d.sensible,
  );
  return {
    ...filaRegistro(r, p),
    residente: {
      id: r.residente.id,
      apellidos: r.residente.apellidos,
      nombres: r.residente.nombres,
      numeroDocumento: r.residente.numeroDocumento,
    },
    servicio: nombrePrograma(r.inscripcion.programa),
    fechaValidacion: r.fechaRevision,
    validadoPor: r.revisadoPor
      ? conTratamiento(r.revisadoPor.tratamiento, `${r.revisadoPor.nombres} ${r.revisadoPor.apellidos}`)
      : null,
    datos,
  };
}

export function tieneSensibles(r: RegistroCompleto, p: PlantillaCompleta): boolean {
  const sensibles = new Set(p.secciones.flatMap((s) => s.campos.filter((c) => c.sensible).map((c) => c.id)));
  return r.valores.some((v) => sensibles.has(v.campoId));
}

/** "12/11/2026" o "02/11/2026 al 08/11/2026". */
export function periodoTexto(desde: Date, hasta: Date | null): string {
  return hasta && hasta.getTime() !== desde.getTime()
    ? `${fechaNumerica(desde)} al ${fechaNumerica(hasta)}`
    : fechaNumerica(desde);
}
