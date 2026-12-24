import type { EstadoRegistro } from '../../../generated/prisma/enums';
import { AppError } from '../../../shared/errors/app-error';

/**
 * Patrón State: qué se puede hacer con un registro según su estado.
 * Por decisión de Docencia los registros solo se validan (no hay rechazo):
 *   PENDIENTE ("a validar por docente") → VALIDADO (docente)
 *   PENDIENTE → PENDIENTE (el residente lo edita antes de que lo validen)
 * Un registro validado no se modifica más.
 */
abstract class EstadoBase {
  abstract readonly nombre: EstadoRegistro;

  validar(): EstadoRegistro {
    throw this.invalida('validar');
  }

  /** El residente guarda cambios: sigue a validar. */
  editar(): EstadoRegistro {
    throw this.invalida('modificar');
  }

  get editable(): boolean {
    return false;
  }

  private invalida(accion: string): AppError {
    return AppError.reglaDeNegocio(`No se puede ${accion} un registro ya validado`);
  }
}

class Pendiente extends EstadoBase {
  readonly nombre = 'PENDIENTE' as const;
  override validar() {
    return 'VALIDADO' as const;
  }
  override editar() {
    return 'PENDIENTE' as const;
  }
  override get editable() {
    return true;
  }
}

class Validado extends EstadoBase {
  readonly nombre = 'VALIDADO' as const;
}

export const ETIQUETA: Record<EstadoRegistro, string> = {
  PENDIENTE: 'A validar por docente',
  VALIDADO: 'Validado',
};

const ESTADOS: Record<EstadoRegistro, EstadoBase> = {
  PENDIENTE: new Pendiente(),
  VALIDADO: new Validado(),
};

export function estadoRegistro(nombre: EstadoRegistro): EstadoBase {
  return ESTADOS[nombre];
}
