import { analizarNivel } from '../../../shared/domain/nivel-privilegio';

export interface SeccionMatriz {
  titulo: string;
  privilegios: { texto: string; subgrupo: string | null; niveles: Record<string, string> }[];
}

export interface ItemFicha {
  seccion: string;
  subgrupo: string | null;
  texto: string;
  nivel: string;
  nivelGeneral: string;
  modificado: boolean;
  orden: number;
}

/**
 * Columna de un año de la matriz como copia fija para la ficha.
 * Los privilegios que no aplican en ese año (o que no tienen valor) no se incluyen.
 */
export function columnaDeMatriz(secciones: SeccionMatriz[], anio: string): ItemFicha[] {
  const items: ItemFicha[] = [];
  for (const s of secciones) {
    for (const p of s.privilegios) {
      const valor = p.niveles[anio];
      if (valor === undefined || analizarNivel(valor)?.tipo === 'NO_APLICA') continue;
      items.push({
        seccion: s.titulo,
        subgrupo: p.subgrupo,
        texto: p.texto,
        nivel: valor,
        nivelGeneral: valor,
        modificado: false,
        orden: items.length + 1,
      });
    }
  }
  return items;
}

/**
 * Cuando Docencia corrige la matriz durante el ciclo, la ficha nueva marca qué cambió respecto
 * de la versión anterior del residente (privilegios nuevos o con otro nivel).
 */
export function marcarCambios(
  anteriores: Pick<ItemFicha, 'seccion' | 'texto' | 'nivel'>[],
  nuevos: ItemFicha[],
) {
  const previo = new Map(anteriores.map((i) => [`${i.seccion}|${i.texto}`, i.nivel]));
  return nuevos.map((i) => ({ ...i, modificado: previo.get(`${i.seccion}|${i.texto}`) !== i.nivel }));
}

/** true si las dos fichas tienen exactamente los mismos privilegios y niveles. */
export function mismoContenido(
  a: Pick<ItemFicha, 'seccion' | 'texto' | 'nivel'>[],
  b: Pick<ItemFicha, 'seccion' | 'texto' | 'nivel'>[],
): boolean {
  const clave = (l: typeof a) => l.map((i) => `${i.seccion}|${i.texto}|${i.nivel}`).join('\n');
  return clave(a) === clave(b);
}

/** Errores de una matriz editada: niveles fuera de escala, textos vacíos o años que no existen. */
export function erroresDeMatriz(secciones: SeccionMatriz[], anios: string[]): string[] {
  const errores: string[] = [];
  if (secciones.length === 0) errores.push('La matriz tiene que tener al menos una sección');
  secciones.forEach((s, i) => {
    if (!s.titulo.trim()) errores.push(`La sección ${i + 1} no tiene título`);
    s.privilegios.forEach((p, j) => {
      const donde = `${s.titulo || `Sección ${i + 1}`}, fila ${j + 1}`;
      if (!p.texto.trim()) errores.push(`${donde}: falta el texto del privilegio`);
      for (const [anio, valor] of Object.entries(p.niveles)) {
        if (!anios.includes(anio)) errores.push(`${donde}: el año "${anio}" no es una columna de la matriz`);
        else if (!analizarNivel(valor))
          errores.push(`${donde}, año ${anio}: "${valor}" no es un nivel válido`);
      }
    });
  });
  return errores;
}
