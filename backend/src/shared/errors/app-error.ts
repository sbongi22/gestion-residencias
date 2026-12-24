/**
 * Error de negocio con código HTTP. Los services lanzan estos errores y el
 * middleware global los convierte en una respuesta uniforme.
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly codigo: string,
    mensaje: string,
    public readonly detalles?: unknown,
  ) {
    super(mensaje);
    this.name = 'AppError';
  }

  static solicitudInvalida(mensaje: string, detalles?: unknown) {
    return new AppError(400, 'SOLICITUD_INVALIDA', mensaje, detalles);
  }

  static noAutenticado(mensaje = 'Tenés que iniciar sesión') {
    return new AppError(401, 'NO_AUTENTICADO', mensaje);
  }

  static sinPermiso(mensaje = 'No tenés permiso para realizar esta acción') {
    return new AppError(403, 'SIN_PERMISO', mensaje);
  }

  static noEncontrado(recurso: string) {
    return new AppError(404, 'NO_ENCONTRADO', `${recurso} no encontrado`);
  }

  static conflicto(mensaje: string) {
    return new AppError(409, 'CONFLICTO', mensaje);
  }

  static reglaDeNegocio(mensaje: string, detalles?: unknown) {
    return new AppError(422, 'REGLA_DE_NEGOCIO', mensaje, detalles);
  }
}
