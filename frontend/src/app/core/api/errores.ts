import { HttpErrorResponse } from '@angular/common/http';

interface CuerpoError {
  error?: { codigo?: string; mensaje?: string; detalles?: unknown };
}

/** Mensaje para mostrar a partir de un error de la API (formato uniforme del backend). */
export function mensajeDeError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0)
      return 'No hay conexión con el servidor. Verificá que el backend esté levantado.';
    const cuerpo = error.error as CuerpoError | null;
    if (cuerpo?.error?.mensaje) return cuerpo.error.mensaje;
  }
  return 'Ocurrió un error inesperado.';
}

/** Errores de validación por campo ({ campo: mensaje }) para mostrarlos debajo de cada input. */
export function erroresPorCampo(error: unknown): Record<string, string> {
  if (!(error instanceof HttpErrorResponse)) return {};
  const detalles = (error.error as CuerpoError | null)?.error?.detalles;
  if (!Array.isArray(detalles)) return {};
  const resultado: Record<string, string> = {};
  for (const d of detalles as { campo?: string; mensaje?: string }[]) {
    if (d.campo && d.mensaje && !resultado[d.campo]) resultado[d.campo] = d.mensaje;
  }
  return resultado;
}

/** Con responseType blob el error también llega como Blob: se lee para mostrar el mensaje. */
export async function mensajeDeErrorBlob(e: unknown): Promise<string> {
  const cuerpo = (e as { error?: unknown })?.error;
  if (cuerpo instanceof Blob) {
    try {
      const json = JSON.parse(await cuerpo.text()) as { error?: { mensaje?: string } };
      if (json.error?.mensaje) return json.error.mensaje;
    } catch {
      /* no era JSON */
    }
  }
  return mensajeDeError(e);
}
