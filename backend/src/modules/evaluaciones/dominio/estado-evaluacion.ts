import type { EstadoEvaluacion } from '../../../generated/prisma/enums';
import { AppError } from '../../../shared/errors/app-error';

/**
 * Patrón State: qué se puede hacer con una evaluación según su estado.
 *   NO_CARGADA ── docente envía ──▶ DOCENTE_CARGO_EVALUACION ── residente da conformidad ──▶ EVALUACION_CERRADA
 *        ▲                                   │
 *        └──── admin habilita reedición ─────┘          (cerrada: nadie la reabre)
 */
abstract class EstadoBase {
  abstract readonly nombre: EstadoEvaluacion;

  /** El docente puede guardar borrador o enviarla. */
  get editablePorDocente(): boolean {
    return false;
  }

  enviar(): EstadoEvaluacion {
    throw this.invalida('El docente ya envió la evaluación: solo Docencia puede habilitar la reedición');
  }

  darConformidad(): EstadoEvaluacion {
    throw this.invalida('La evaluación no está esperando tu conformidad');
  }

  reabrir(): EstadoEvaluacion {
    throw this.invalida('Solo se puede habilitar la reedición de una evaluación enviada y sin conformidad');
  }

  protected invalida(mensaje: string): AppError {
    return AppError.reglaDeNegocio(mensaje);
  }
}

class NoCargada extends EstadoBase {
  readonly nombre = 'NO_CARGADA' as const;
  override get editablePorDocente() {
    return true;
  }
  override enviar() {
    return 'DOCENTE_CARGO_EVALUACION' as const;
  }
}

class DocenteCargo extends EstadoBase {
  readonly nombre = 'DOCENTE_CARGO_EVALUACION' as const;
  override darConformidad() {
    return 'EVALUACION_CERRADA' as const;
  }
  override reabrir() {
    return 'NO_CARGADA' as const;
  }
}

class Cerrada extends EstadoBase {
  readonly nombre = 'EVALUACION_CERRADA' as const;
  override enviar(): never {
    throw this.invalida('La evaluación está cerrada: no se puede modificar');
  }
  override darConformidad(): never {
    throw this.invalida('Ya diste conformidad a esta evaluación');
  }
  override reabrir(): never {
    throw this.invalida('La evaluación está cerrada (el residente ya dio conformidad): no se puede reabrir');
  }
}

const ESTADOS: Record<EstadoEvaluacion, EstadoBase> = {
  NO_CARGADA: new NoCargada(),
  DOCENTE_CARGO_EVALUACION: new DocenteCargo(),
  EVALUACION_CERRADA: new Cerrada(),
};

export function estadoEvaluacion(nombre: EstadoEvaluacion): EstadoBase {
  return ESTADOS[nombre];
}

export const ETIQUETA_ESTADO_EVALUACION: Record<EstadoEvaluacion, string> = {
  NO_CARGADA: 'No cargada',
  DOCENTE_CARGO_EVALUACION: 'Docente cargó evaluación',
  EVALUACION_CERRADA: 'Evaluación cerrada',
};
