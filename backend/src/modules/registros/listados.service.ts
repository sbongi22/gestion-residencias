import { AppError } from '../../shared/errors/app-error';
import type { Actor, BusEventos } from '../../shared/events/bus-eventos';
import type { ExportadorRegistros } from './exportadores';
import type { FiltroListadoDto } from './registros.dto';
import type { FiltroRegistros, RegistrosRepository } from './registros.repository';
import { CachePlantillas, detalleRegistro, filaRegistro, tieneSensibles } from './vistas';

/** Tope de una impresión/exportación masiva (para no generar PDFs inmanejables). */
export const MAXIMO_EXPORTACION = 500;

/** Listados, detalle e impresión de registros para Docencia (admin). */
export class ListadosService {
  constructor(
    private readonly repositorio: RegistrosRepository,
    private readonly exportadores: Record<'pdf' | 'csv', ExportadorRegistros>,
    private readonly bus: BusEventos,
  ) {}

  async listar(f: FiltroListadoDto & { pagina: number; porPagina: number }) {
    const filtro = aFiltro(f);
    const [total, registros] = await Promise.all([
      this.repositorio.contar(filtro),
      this.repositorio.listar(filtro, { saltar: (f.pagina - 1) * f.porPagina, tomar: f.porPagina }),
    ]);
    const cache = new CachePlantillas(this.repositorio);
    return {
      total,
      pagina: f.pagina,
      porPagina: f.porPagina,
      registros: await Promise.all(
        registros.map(async (r) => ({
          ...filaRegistro(r, await cache.obtener(r.plantillaId)),
          residente: {
            id: r.residente.id,
            apellidos: r.residente.apellidos,
            nombres: r.residente.nombres,
            numeroDocumento: r.residente.numeroDocumento,
          },
        })),
      ),
    };
  }

  async detalle(id: number, actor: Actor) {
    const { registro, plantilla } = await this.obtener(id);
    if (tieneSensibles(registro, plantilla)) {
      this.auditar(actor, 'REGISTRO_DATO_SENSIBLE_CONSULTADO', id, { residenteId: registro.residenteId });
    }
    return detalleRegistro(registro, plantilla, true);
  }

  /** PDF de un registro (incluye el paciente; queda auditado). */
  async pdfIndividual(id: number, actor: Actor) {
    const { registro, plantilla } = await this.obtener(id);
    if (tieneSensibles(registro, plantilla)) {
      this.auditar(actor, 'REGISTRO_DATO_SENSIBLE_IMPRESO', id, { residenteId: registro.residenteId });
    }
    const contenido = await this.exportadores.pdf.exportar([detalleRegistro(registro, plantilla, true)], {
      unoPorPagina: true,
    });
    return {
      contenido,
      tipoContenido: this.exportadores.pdf.tipoContenido,
      nombre: `registro-${registro.residente.numeroDocumento}-${registro.numero}.pdf`,
    };
  }

  /**
   * Varios registros en un solo archivo. Los datos sensibles no salen salvo que se pidan
   * explícitamente (y solo en PDF); toda exportación queda en auditoría.
   */
  async exportar(
    f: FiltroListadoDto & { unoPorPagina: boolean; incluirSensibles: boolean; formato: 'pdf' | 'csv' },
    actor: Actor,
  ) {
    const filtro = aFiltro(f);
    const total = await this.repositorio.contar(filtro);
    if (total > MAXIMO_EXPORTACION) {
      throw AppError.reglaDeNegocio(
        `Son ${total} registros: el máximo por impresión es ${MAXIMO_EXPORTACION}. Acotá los filtros (residente, período o estado).`,
      );
    }
    const incluirSensibles = f.incluirSensibles && f.formato === 'pdf';
    const registros = await this.repositorio.listar(filtro);
    const cache = new CachePlantillas(this.repositorio);
    const detalles = await Promise.all(
      [...registros]
        .reverse()
        .map(async (r) => detalleRegistro(r, await cache.obtener(r.plantillaId), incluirSensibles)),
    );
    const exportador = this.exportadores[f.formato];
    const contenido = await exportador.exportar(detalles, { unoPorPagina: f.unoPorPagina });

    this.auditar(actor, 'REGISTROS_EXPORTADOS', undefined, {
      formato: f.formato,
      cantidad: detalles.length,
      incluirSensibles,
      filtros: {
        programaId: f.programaId,
        residenteId: f.residenteId,
        buscar: f.buscar,
        estado: f.estado,
        desde: f.desde,
        hasta: f.hasta,
      },
    });
    return {
      contenido,
      tipoContenido: exportador.tipoContenido,
      nombre: `registros.${exportador.extension}`,
    };
  }

  private async obtener(id: number) {
    const registro = await this.repositorio.registro(id);
    if (!registro) throw AppError.noEncontrado('Registro');
    const plantilla = await new CachePlantillas(this.repositorio).obtener(registro.plantillaId);
    return { registro, plantilla };
  }

  private auditar(actor: Actor, accion: string, id: number | undefined, detalle: Record<string, unknown>) {
    this.bus.emitir('accion.auditable', {
      actor,
      accion,
      entidad: 'RegistroProcedimiento',
      entidadId: id,
      detalle,
    });
  }
}

function aFiltro(f: FiltroListadoDto): FiltroRegistros {
  return {
    programaIds: f.programaId ? [f.programaId] : undefined,
    residenteId: f.residenteId,
    buscar: f.buscar,
    estado: f.estado,
    desde: f.desde,
    hasta: f.hasta,
  };
}
