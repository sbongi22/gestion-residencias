/**
 * Lector de CSV tolerante a lo que sale de Excel: separador ";" (Excel en español),
 * "," o tabulación (copiar y pegar), comillas, BOM y saltos de línea de Windows.
 */
export interface TablaCsv {
  encabezados: string[];
  /** Filas de datos con su número de línea en el archivo (el encabezado es la línea 1). */
  filas: { linea: number; valores: string[] }[];
}

const SEPARADORES = ['\t', ';', ','] as const;

/** Elige el separador que más aparece en la línea de encabezado (fuera de comillas). */
export function detectarSeparador(primeraLinea: string): string {
  let mejor: string = ';';
  let maximo = 0;
  for (const sep of SEPARADORES) {
    const cantidad = dividirLinea(primeraLinea, sep).length - 1;
    if (cantidad > maximo) {
      maximo = cantidad;
      mejor = sep;
    }
  }
  return mejor;
}

/** Divide el texto en registros respetando comillas (una celda puede tener saltos de línea). */
function registros(texto: string): { linea: number; texto: string }[] {
  const resultado: { linea: number; texto: string }[] = [];
  let actual = '';
  let enComillas = false;
  let linea = 1;
  let inicio = 1;
  for (const c of texto) {
    if (c === '"') enComillas = !enComillas;
    if (c === '\n' && !enComillas) {
      resultado.push({ linea: inicio, texto: actual.replace(/\r$/, '') });
      actual = '';
      linea += 1;
      inicio = linea;
      continue;
    }
    if (c === '\n') linea += 1;
    actual += c;
  }
  if (actual.length > 0) resultado.push({ linea: inicio, texto: actual.replace(/\r$/, '') });
  return resultado;
}

function dividirLinea(linea: string, separador: string): string[] {
  const celdas: string[] = [];
  let actual = '';
  let enComillas = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (c === '"') {
      if (enComillas && linea[i + 1] === '"') {
        actual += '"';
        i++;
      } else {
        enComillas = !enComillas;
      }
    } else if (c === separador && !enComillas) {
      celdas.push(actual);
      actual = '';
    } else {
      actual += c;
    }
  }
  celdas.push(actual);
  return celdas.map((v) => v.trim());
}

export function leerCsv(contenido: string): TablaCsv {
  const texto = contenido.replace(/^\uFEFF/, '');
  const lineas = registros(texto).filter((r) => r.texto.trim() !== '');
  if (lineas.length === 0) return { encabezados: [], filas: [] };

  const separador = detectarSeparador(lineas[0].texto);
  const [encabezado, ...datos] = lineas;
  return {
    encabezados: dividirLinea(encabezado.texto, separador),
    filas: datos
      .map((r) => ({ linea: r.linea, valores: dividirLinea(r.texto, separador) }))
      .filter((f) => f.valores.some((v) => v !== '')),
  };
}
