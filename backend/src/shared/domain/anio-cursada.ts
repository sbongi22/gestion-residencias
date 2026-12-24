import type { TipoPrograma } from '../../generated/prisma/enums';

/** Año de cursada: "1".."n" o "JR" (jefe de residentes, un año más después del último). */
export type AnioCursada = string;

export const ANIO_JR = 'JR';

interface ProgramaAnios {
  duracionAnios: number;
  tieneJefeResidentes: boolean;
}

/** Años posibles de un programa, en orden: ["1", "2", "3", "4", "JR"]. */
export function aniosDelPrograma({ duracionAnios, tieneJefeResidentes }: ProgramaAnios): AnioCursada[] {
  const anios = Array.from({ length: duracionAnios }, (_, i) => String(i + 1));
  return tieneJefeResidentes ? [...anios, ANIO_JR] : anios;
}

export function esAnioValido(anio: AnioCursada, programa: ProgramaAnios): boolean {
  return aniosDelPrograma(programa).includes(anio);
}

/** Año siguiente al promocionar, o `null` si con ese año termina el programa. */
export function anioSiguiente(anio: AnioCursada, programa: ProgramaAnios): AnioCursada | null {
  const anios = aniosDelPrograma(programa);
  const indice = anios.indexOf(anio);
  if (indice === -1) throw new Error(`Año de cursada inválido: ${anio}`);
  return anios[indice + 1] ?? null;
}

/** Etiqueta para mostrar: "R2" / "JR" en residencias, "2°" en fellowships. */
export function etiquetaAnio(anio: AnioCursada, tipo: TipoPrograma): string {
  if (anio === ANIO_JR) return ANIO_JR;
  return tipo === 'FELLOWSHIP' ? `${anio}°` : `R${anio}`;
}
