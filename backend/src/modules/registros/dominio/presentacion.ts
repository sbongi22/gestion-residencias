import { camposVisibles, type CampoFormulario } from './formulario';
import { ESTRATEGIAS_CAMPO } from './tipos-campo';

export interface SeccionConCampos {
  id: number;
  titulo: string;
  activa: boolean;
  campos: (CampoFormulario & { activo: boolean })[];
}

export interface DatoMostrado {
  campoId: number;
  clave: string;
  etiqueta: string;
  valor: string;
  sensible: boolean;
  seccion: string;
}

/**
 * Campos de un registro tal como se muestran en pantalla y en el PDF: los visibles según las condiciones
 * y con valor (una cantidad en cero no se muestra). Un campo desactivado se sigue mostrando si el
 * registro lo usó.
 */
export function datosDelRegistro(
  secciones: SeccionConCampos[],
  valores: Map<number, string>,
): DatoMostrado[] {
  const todos = secciones.flatMap((s) =>
    s.campos.filter((c) => c.activo || valores.has(c.id)).map((c) => ({ c, seccion: s.titulo })),
  );
  const visibles = camposVisibles(
    todos.map((t) => t.c),
    valores,
  );

  return todos
    .filter(({ c }) => visibles.has(c.id) && valores.has(c.id))
    .filter(({ c }) => !(c.tipo === 'NUMERO' && Number(valores.get(c.id)) === 0))
    .map(({ c, seccion }) => {
      const crudo = valores.get(c.id);
      return {
        campoId: c.id,
        clave: c.clave,
        etiqueta: c.etiqueta,
        valor: crudo === undefined ? '' : ESTRATEGIAS_CAMPO[c.tipo].mostrar(crudo),
        sensible: c.sensible,
        seccion,
      };
    });
}
