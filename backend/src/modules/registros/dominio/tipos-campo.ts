import type { TipoCampo } from '../../../generated/prisma/enums';

/** Lo que una estrategia necesita saber del campo. */
export interface CampoBasico {
  etiqueta: string;
  opciones: string[];
}

/**
 * Patrón Strategy: cada tipo de campo del formulario dinámico sabe cómo
 * normalizar, validar y mostrar su valor. El valor siempre se guarda como texto.
 */
export interface EstrategiaCampo {
  /** Texto limpio, o null si quedó vacío. */
  normalizar(valor: unknown): string | null;
  /** Mensaje de error, o null si es válido. Se llama solo con valores no vacíos. */
  validar(valor: string, campo: CampoBasico): string | null;
  /** true si el valor cuenta como "procedimiento completado" (ej. una cantidad mayor a 0). */
  cuentaComoProcedimiento(valor: string): boolean;
  /** Valor para mostrar en pantalla y en el PDF. */
  mostrar(valor: string): string;
}

const MAXIMO_TEXTO = 200;
const MAXIMO_TEXTO_LARGO = 2000;
const MAXIMO_CANTIDAD = 9999;

function textoLimpio(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null;
  const t = String(valor).replace(/\s+$/g, '').replace(/^\s+/g, '');
  return t === '' ? null : t;
}

const numero: EstrategiaCampo = {
  normalizar: (v) => {
    const t = textoLimpio(v);
    return t === null ? null : t.replace(/\s/g, '');
  },
  validar: (v, c) => {
    if (!/^\d+$/.test(v)) return `${c.etiqueta}: tiene que ser un número entero`;
    if (Number(v) > MAXIMO_CANTIDAD) return `${c.etiqueta}: el máximo es ${MAXIMO_CANTIDAD}`;
    return null;
  },
  cuentaComoProcedimiento: (v) => Number(v) > 0,
  mostrar: (v) => String(Number(v)),
};

const texto: EstrategiaCampo = {
  normalizar: (v) => textoLimpio(v)?.replace(/\s+/g, ' ') ?? null,
  validar: (v, c) => (v.length > MAXIMO_TEXTO ? `${c.etiqueta}: máximo ${MAXIMO_TEXTO} caracteres` : null),
  cuentaComoProcedimiento: () => true,
  mostrar: (v) => v,
};

const textoLargo: EstrategiaCampo = {
  normalizar: textoLimpio,
  validar: (v, c) =>
    v.length > MAXIMO_TEXTO_LARGO ? `${c.etiqueta}: máximo ${MAXIMO_TEXTO_LARGO} caracteres` : null,
  cuentaComoProcedimiento: () => true,
  mostrar: (v) => v,
};

const desplegable: EstrategiaCampo = {
  normalizar: textoLimpio,
  validar: (v, c) => (c.opciones.includes(v) ? null : `${c.etiqueta}: elegí una de las opciones`),
  cuentaComoProcedimiento: () => true,
  mostrar: (v) => v,
};

const siNo: EstrategiaCampo = {
  normalizar: (v) => {
    if (v === true) return 'SI';
    if (v === false) return 'NO';
    const t = textoLimpio(v)?.toUpperCase().replace('Í', 'I');
    return t ?? null;
  },
  validar: (v, c) => (v === 'SI' || v === 'NO' ? null : `${c.etiqueta}: tiene que ser Sí o No`),
  cuentaComoProcedimiento: (v) => v === 'SI',
  mostrar: (v) => (v === 'SI' ? 'Sí' : 'No'),
};

export const ESTRATEGIAS_CAMPO: Record<TipoCampo, EstrategiaCampo> = {
  NUMERO: numero,
  TEXTO: texto,
  TEXTO_LARGO: textoLargo,
  DESPLEGABLE: desplegable,
  SI_NO: siNo,
};
