import { etiquetaInscripcion } from '../../shared/domain/etiqueta-inscripcion';
import { AppError } from '../../shared/errors/app-error';
import type { Actor, BusEventos } from '../../shared/events/bus-eventos';
import { estadoEvaluacion } from './dominio/estado-evaluacion';
import type { EvaluacionCompleta, EvaluacionesRepository } from './evaluaciones.repository';
import type { ExportadorEvaluaciones } from './pdf-evaluacion';
import { detalleEvaluacion, filaEvaluacion } from './vistas';

/** El residente ve sus evaluaciones ya enviadas (nunca los borradores) y da su conformidad. */
export class MisEvaluacionesService {
  constructor(
    private readonly repositorio: EvaluacionesRepository,
    private readonly bus: BusEventos,
    private readonly exportador: ExportadorEvaluaciones,
  ) {}

  /** De la inscripción elegida en el encabezado (por defecto, la activa). */
  async listar(residenteId: number, inscripcionId?: number) {
    const ins = inscripcionId
      ? await this.repositorio.inscripcion(inscripcionId)
      : (await this.repositorio.inscripcionesActivas()).find((i) => i.residenteId === residenteId);
    if (!ins || ins.residenteId !== residenteId) {
      throw inscripcionId
        ? AppError.noEncontrado('Inscripción')
        : AppError.reglaDeNegocio('No tenés un programa en curso');
    }
    const evaluaciones = await this.repositorio.listar({
      inscripcionId: ins.id,
      estados: ['DOCENTE_CARGO_EVALUACION', 'EVALUACION_CERRADA'],
    });
    const primera = masViejaSinConformidad(evaluaciones);
    return {
      inscripcion: { id: ins.id, etiqueta: etiquetaInscripcion(ins), soloLectura: ins.estado !== 'ACTIVA' },
      evaluaciones: evaluaciones.map((e) => ({
        ...filaEvaluacion(e),
        pendienteConformidad: e.estado === 'DOCENTE_CARGO_EVALUACION',
        bloqueadaPor:
          e.estado === 'DOCENTE_CARGO_EVALUACION' && primera && primera.id !== e.id
            ? primera.periodo.nombre
            : null,
      })),
    };
  }

  async detalle(residenteId: number, id: number) {
    const e = await this.repositorio.evaluacion(id);
    if (!e || e.inscripcion.residenteId !== residenteId || e.estado === 'NO_CARGADA') {
      throw AppError.noEncontrado('Evaluación');
    }
    return detalleEvaluacion(e, (await this.repositorio.plantilla(e.plantillaId))!);
  }

  /** PDF de una evaluación propia, recién cuando está cerrada (con su conformidad, como la imprime Docencia). */
  async pdf(residenteId: number, id: number) {
    const d = await this.detalle(residenteId, id);
    if (d.estado !== 'EVALUACION_CERRADA') {
      throw AppError.reglaDeNegocio('Primero tenés que dar tu conformidad a la evaluación');
    }
    return {
      contenido: await this.exportador.exportar([d]),
      tipoContenido: 'application/pdf',
      nombre: `evaluacion-${d.id}.pdf`,
    };
  }

  /** La observación es obligatoria y funciona como firma de conformidad: la evaluación queda cerrada. */
  async darConformidad(residenteId: number, id: number, observacion: string, actor: Actor) {
    const e = await this.repositorio.evaluacion(id);
    if (!e || e.inscripcion.residenteId !== residenteId || e.estado === 'NO_CARGADA') {
      throw AppError.noEncontrado('Evaluación');
    }
    estadoEvaluacion(e.estado).darConformidad();
    const primera = masViejaSinConformidad(
      await this.repositorio.listar({ inscripcionId: e.inscripcionId, estado: 'DOCENTE_CARGO_EVALUACION' }),
    );
    if (primera && primera.id !== e.id) {
      throw AppError.reglaDeNegocio(
        `Las conformidades se dan de la más vieja a la más nueva: primero la del ${primera.periodo.nombre}`,
      );
    }
    if (!(await this.repositorio.darConformidad(id, observacion))) {
      throw AppError.conflicto('La evaluación cambió de estado mientras tanto. Actualizá la pantalla.');
    }
    this.bus.emitir('evaluacion.conformada', { evaluacionId: id, residenteId });
    this.bus.emitir('accion.auditable', {
      actor,
      accion: 'EVALUACION_CONFORMIDAD',
      entidad: 'Evaluacion',
      entidadId: id,
      detalle: { turno: e.periodo.nombre },
    });
    return this.detalle(residenteId, id);
  }
}

/** La evaluación enviada más vieja que todavía espera conformidad (se responden en orden). */
function masViejaSinConformidad(evaluaciones: EvaluacionCompleta[]): EvaluacionCompleta | null {
  return (
    evaluaciones
      .filter((e) => e.estado === 'DOCENTE_CARGO_EVALUACION')
      .sort((a, b) => +a.periodo.fechaInicio - +b.periodo.fechaInicio)[0] ?? null
  );
}
