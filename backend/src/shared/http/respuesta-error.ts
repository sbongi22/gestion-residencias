/** Formato único de todas las respuestas de error de la API. */
export interface RespuestaError {
  error: {
    codigo: string;
    mensaje: string;
    detalles?: unknown;
  };
}

export function respuestaError(codigo: string, mensaje: string, detalles?: unknown): RespuestaError {
  return { error: { codigo, mensaje, ...(detalles !== undefined ? { detalles } : {}) } };
}
