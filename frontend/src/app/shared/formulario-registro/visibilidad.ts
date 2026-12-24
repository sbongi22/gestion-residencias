import type { CampoFormulario } from '../../core/api/registros-modelos';

/**
 * Misma regla que el backend: un campo se ve si no tiene condición, o si el campo del que
 * depende se ve y tiene uno de los valores indicados (las condiciones pueden encadenarse).
 */
export function camposVisibles(
  campos: CampoFormulario[],
  valores: Record<string, string>,
): Set<number> {
  const porId = new Map(campos.map((c) => [c.id, c]));
  const memo = new Map<number, boolean>();

  const visible = (campo: CampoFormulario, visitados: Set<number>): boolean => {
    const guardado = memo.get(campo.id);
    if (guardado !== undefined) return guardado;
    if (campo.condicionCampoId === null) return true;
    const padre = porId.get(campo.condicionCampoId);
    if (!padre || visitados.has(campo.id)) return false;
    visitados.add(campo.id);
    const resultado =
      visible(padre, visitados) && campo.condicionValores.includes(valores[String(padre.id)] ?? '');
    memo.set(campo.id, resultado);
    return resultado;
  };

  return new Set(campos.filter((c) => visible(c, new Set())).map((c) => c.id));
}

/** Valores de los campos visibles (lo oculto no se envía). */
export function valoresVisibles(
  campos: CampoFormulario[],
  valores: Record<string, string>,
): Record<string, string> {
  const visibles = camposVisibles(campos, valores);
  return Object.fromEntries(
    Object.entries(valores).filter(([id, v]) => visibles.has(Number(id)) && v.trim() !== ''),
  );
}
