import { readFileSync } from 'node:fs';
import path from 'node:path';

/** Carpeta del backend (funciona igual desde src/ con tsx que desde dist/ compilado). */
export const RAIZ_BACKEND = path.resolve(__dirname, '..', '..');

/** Ruta absoluta de un archivo de la carpeta assets del backend. */
export function rutaAsset(relativa: string): string {
  return path.resolve(RAIZ_BACKEND, relativa);
}

/** Versión del sistema, la de backend/package.json (se muestra en /api/salud). */
export function versionDelSistema(): string {
  try {
    return (
      JSON.parse(readFileSync(path.resolve(RAIZ_BACKEND, 'package.json'), 'utf8')) as { version: string }
    ).version;
  } catch {
    return 'desconocida';
  }
}
