/**
 * Nivel de autonomía de un privilegio. Se guarda como texto para respetar los
 * documentos de privilegios: un número de 1 a 4, un rango ("2-3", "3 y 4", "1, 2 y 3")
 * o "no aplica" ("-", "–" o vacío).
 */
export type TipoNivel = 'NIVEL' | 'RANGO' | 'NO_APLICA';

export interface NivelAnalizado {
  tipo: TipoNivel;
  /** Niveles incluidos, ordenados (vacío si no aplica). */
  niveles: number[];
}

export const NIVEL_MINIMO = 1;
export const NIVEL_MAXIMO = 4;

const NO_APLICA = new Set(['', '-', '–', '—']);

/** Analiza el texto de una celda. Devuelve `null` si no es un valor válido. */
export function analizarNivel(valor: string | number | null | undefined): NivelAnalizado | null {
  const texto = String(valor ?? '').trim();
  if (NO_APLICA.has(texto)) return { tipo: 'NO_APLICA', niveles: [] };

  // "2-3" o "2 - 4": rango continuo
  const rango = /^(\d)\s*[-–]\s*(\d)$/.exec(texto);
  if (rango) {
    const desde = Number(rango[1]);
    const hasta = Number(rango[2]);
    if (!enEscala(desde) || !enEscala(hasta) || desde >= hasta) return null;
    return { tipo: 'RANGO', niveles: Array.from({ length: hasta - desde + 1 }, (_, i) => desde + i) };
  }

  // "3", "3 y 4", "1, 2 y 3" (también "Y" en mayúscula)
  const partes = texto.split(/\s*(?:,|\sy\s)\s*/i);
  if (partes.every((p) => /^\d$/.test(p))) {
    const niveles = [...new Set(partes.map(Number))].sort((a, b) => a - b);
    if (!niveles.every(enEscala)) return null;
    return { tipo: niveles.length === 1 ? 'NIVEL' : 'RANGO', niveles };
  }

  return null;
}

export function esNivelValido(valor: string | number | null | undefined): boolean {
  return analizarNivel(valor) !== null;
}

function enEscala(n: number): boolean {
  return n >= NIVEL_MINIMO && n <= NIVEL_MAXIMO;
}
