import type { TipoCampo } from '../../../generated/prisma/enums';
import { ESTRATEGIAS_CAMPO } from './tipos-campo';

/** Campo de una plantilla tal como lo usa el motor del formulario. */
export interface CampoFormulario {
  id: number;
  clave: string;
  etiqueta: string;
  tipo: TipoCampo;
  obligatorio: boolean;
  sensible: boolean;
  esProcedimiento: boolean;
  opciones: string[];
  condicionCampoId: number | null;
  condicionValores: string[];
}

export interface ErrorCampo {
  campoId: number | null;
  mensaje: string;
}

/**
 * Un campo es visible si no tiene condición, o si el campo del que depende es visible
 * y tiene uno de los valores indicados (las condiciones pueden encadenarse).
 */
export function camposVisibles(campos: CampoFormulario[], valores: Map<number, string>): Set<number> {
  const porId = new Map(campos.map((c) => [c.id, c]));
  const memo = new Map<number, boolean>();

  const visible = (campo: CampoFormulario, visitados: Set<number>): boolean => {
    if (memo.has(campo.id)) return memo.get(campo.id)!;
    if (campo.condicionCampoId === null) return true;
    const padre = porId.get(campo.condicionCampoId);
    // Condición rota (campo padre inexistente o ciclo): se oculta para no pedir datos imposibles
    if (!padre || visitados.has(campo.id)) return false;
    visitados.add(campo.id);
    const resultado =
      visible(padre, visitados) && campo.condicionValores.includes(valores.get(padre.id) ?? '');
    memo.set(campo.id, resultado);
    return resultado;
  };

  return new Set(campos.filter((c) => visible(c, new Set())).map((c) => c.id));
}

/**
 * Normaliza y valida lo que cargó el residente contra la plantilla:
 * descarta valores de campos ocultos o desconocidos, exige los obligatorios visibles,
 * valida cada tipo con su estrategia y pide al menos un procedimiento completado.
 */
export function validarValores(
  campos: CampoFormulario[],
  entrada: Record<string, unknown>,
): { valores: Map<number, string>; errores: ErrorCampo[] } {
  const normalizados = new Map<number, string>();
  for (const c of campos) {
    const valor = ESTRATEGIAS_CAMPO[c.tipo].normalizar(entrada[String(c.id)]);
    if (valor !== null) normalizados.set(c.id, valor);
  }

  const visibles = camposVisibles(campos, normalizados);
  const valores = new Map<number, string>();
  const errores: ErrorCampo[] = [];

  for (const c of campos) {
    if (!visibles.has(c.id)) continue;
    const valor = normalizados.get(c.id);
    if (valor === undefined) {
      if (c.obligatorio) errores.push({ campoId: c.id, mensaje: `${c.etiqueta}: es obligatorio` });
      continue;
    }
    const error = ESTRATEGIAS_CAMPO[c.tipo].validar(valor, c);
    if (error) errores.push({ campoId: c.id, mensaje: error });
    else valores.set(c.id, valor);
  }

  const hayProcedimiento = campos.some((c) => {
    const v = valores.get(c.id);
    return c.esProcedimiento && v !== undefined && ESTRATEGIAS_CAMPO[c.tipo].cuentaComoProcedimiento(v);
  });
  if (!hayProcedimiento && errores.length === 0) {
    errores.push({ campoId: null, mensaje: 'Completá al menos un procedimiento' });
  }

  return { valores, errores };
}
