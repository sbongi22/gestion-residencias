import { existsSync } from 'node:fs';
import PDFDocument from 'pdfkit';
import { fechaHoraBuenosAires } from '../domain/fechas';

/*
 * Estilo común de todos los PDF del sistema: encabezado con logo y título, tarjeta de datos,
 * tablas con cabecera de color y filas alternadas, firmas y pie con la numeración.
 */

export const COLOR = {
  primario: '#17456F',
  acento: '#1A8C99',
  texto: '#1F2933',
  suave: '#5B6770',
  fondo: '#F2F6F9',
  borde: '#D5DEE6',
  blanco: '#FFFFFF',
} as const;

/** Color de fondo de cada nivel de autonomía (1 a 4). */
export const COLOR_NIVEL: Record<string, string> = {
  '1': '#E3E8ED',
  '2': '#FCE7B2',
  '3': '#CDEBF0',
  '4': '#CFEBD7',
};

export const MARGEN = 48;
const PIE = 46;
const NORMAL = 'Helvetica';
const NEGRITA = 'Helvetica-Bold';

export type Documento = PDFKit.PDFDocument;

export function nuevoDocumento(titulo: string): Documento {
  return new PDFDocument({
    size: 'A4',
    margins: { top: MARGEN, bottom: PIE + 14, left: MARGEN, right: MARGEN },
    bufferPages: true,
    info: { Title: titulo, Author: 'Gestión de Residencias' },
  });
}

export function alTerminar(doc: Documento): Promise<Buffer> {
  const partes: Buffer[] = [];
  doc.on('data', (p: Buffer) => partes.push(p));
  return new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(partes))));
}

export function anchoUtil(doc: Documento): number {
  return doc.page.width - MARGEN * 2;
}

function limiteInferior(doc: Documento): number {
  return doc.page.height - PIE - 14;
}

/** Logo a la izquierda, título y subtítulo a la derecha y una barra de color debajo. */
export function encabezado(doc: Documento, o: { logo: string; titulo: string; subtitulo?: string }) {
  const ancho = anchoUtil(doc);
  const y = 34;
  if (existsSync(o.logo)) doc.image(o.logo, MARGEN, y, { height: 32 });
  doc
    .font(NEGRITA)
    .fontSize(15)
    .fillColor(COLOR.primario)
    .text(o.titulo, MARGEN + 150, y + 1, { width: ancho - 150, align: 'right' });
  if (o.subtitulo) {
    doc
      .font(NORMAL)
      .fontSize(9.5)
      .fillColor(COLOR.suave)
      .text(o.subtitulo, MARGEN + 150, doc.y + 1, { width: ancho - 150, align: 'right' });
  }
  const barra = Math.max(doc.y, y + 32) + 8;
  doc.rect(MARGEN, barra, ancho, 2.5).fill(COLOR.acento);
  doc.x = MARGEN;
  doc.y = barra + 18;
  doc.fillColor(COLOR.texto);
}

/** Título de sección en mayúsculas, con una línea fina debajo. */
export function tituloSeccion(doc: Documento, texto: string, alNuevaHoja: () => void) {
  asegurarLugar(doc, 40, alNuevaHoja);
  const ancho = anchoUtil(doc);
  doc
    .font(NEGRITA)
    .fontSize(9)
    .fillColor(COLOR.acento)
    .text(texto.toUpperCase(), MARGEN, doc.y, { width: ancho, characterSpacing: 0.6 });
  const y = doc.y + 2;
  doc
    .moveTo(MARGEN, y)
    .lineTo(MARGEN + ancho, y)
    .lineWidth(0.5)
    .strokeColor(COLOR.borde)
    .stroke();
  doc.y = y + 8;
  doc.fillColor(COLOR.texto);
}

export interface Dato {
  etiqueta: string;
  valor: string;
}

/**
 * Tarjeta gris con datos en columnas (etiqueta chica arriba, valor en negrita abajo).
 * `destacado` agrega un recuadro de color a la derecha (por ejemplo, el puntaje).
 */
export function tarjeta(doc: Documento, datos: Dato[], o: { columnas?: number; destacado?: Dato } = {}) {
  const columnas = o.columnas ?? 2;
  const ancho = anchoUtil(doc);
  const anchoDestacado = o.destacado ? 112 : 0;
  const anchoDatos = ancho - anchoDestacado - (o.destacado ? 10 : 0);
  const anchoCol = (anchoDatos - 24) / columnas;
  const filas: Dato[][] = [];
  for (let i = 0; i < datos.length; i += columnas) filas.push(datos.slice(i, i + columnas));

  const altoFila = (fila: Dato[]) =>
    Math.max(
      ...fila.map((d) => {
        doc.font(NEGRITA).fontSize(10);
        return 12 + doc.heightOfString(d.valor || '—', { width: anchoCol - 10 });
      }),
    ) + 5;
  const alto = Math.max(filas.reduce((s, f) => s + altoFila(f), 0) + 16, o.destacado ? 70 : 0);
  const y0 = doc.y;
  doc.roundedRect(MARGEN, y0, anchoDatos, alto, 6).fill(COLOR.fondo);

  let y = y0 + 10;
  for (const fila of filas) {
    const h = altoFila(fila);
    fila.forEach((d, i) => {
      const x = MARGEN + 12 + i * anchoCol;
      doc
        .font(NORMAL)
        .fontSize(7.5)
        .fillColor(COLOR.suave)
        .text(d.etiqueta.toUpperCase(), x, y, { width: anchoCol - 10, characterSpacing: 0.4 });
      doc
        .font(NEGRITA)
        .fontSize(10)
        .fillColor(COLOR.texto)
        .text(d.valor || '—', x, y + 11, { width: anchoCol - 10 });
    });
    y += h;
  }

  if (o.destacado) {
    const x = MARGEN + anchoDatos + 10;
    doc.roundedRect(x, y0, anchoDestacado, alto, 6).fill(COLOR.primario);
    doc
      .font(NORMAL)
      .fontSize(7.5)
      .fillColor(COLOR.blanco)
      .text(o.destacado.etiqueta.toUpperCase(), x, y0 + alto / 2 - 22, {
        width: anchoDestacado,
        align: 'center',
        characterSpacing: 0.4,
      });
    doc
      .font(NEGRITA)
      .fontSize(24)
      .text(o.destacado.valor, x, y0 + alto / 2 - 10, { width: anchoDestacado, align: 'center' });
  }
  doc.x = MARGEN;
  doc.y = y0 + alto + 14;
  doc.fillColor(COLOR.texto);
}

export interface Columna {
  titulo: string;
  /** Proporción del ancho total. */
  ancho: number;
  alinear?: 'left' | 'center' | 'right';
}

export interface Celda {
  texto: string;
  /** Segunda línea más chica y gris (por ejemplo, el detalle de una opción). */
  detalle?: string;
  negrita?: boolean;
  /** Se dibuja como etiqueta redondeada con este fondo (niveles, estados). */
  chip?: string;
}

const PAD = 6;

function cabeceraTabla(doc: Documento, columnas: Columna[], anchos: number[]) {
  doc.font(NEGRITA).fontSize(8.5);
  const alto =
    Math.max(...columnas.map((c, i) => doc.heightOfString(c.titulo, { width: anchos[i] - PAD * 2 }))) + 12;
  const y = doc.y;
  doc.rect(MARGEN, y, anchoUtil(doc), alto).fill(COLOR.primario);
  let x = MARGEN;
  columnas.forEach((c, i) => {
    doc
      .font(NEGRITA)
      .fontSize(8.5)
      .fillColor(COLOR.blanco)
      .text(c.titulo, x + PAD, y + 6, { width: anchos[i] - PAD * 2, align: c.alinear ?? 'left' });
    x += anchos[i];
  });
  doc.y = y + alto;
}

function altoCelda(doc: Documento, c: Celda, w: number): number {
  if (c.chip) return 16;
  doc.font(c.negrita ? NEGRITA : NORMAL).fontSize(9);
  let h = doc.heightOfString(c.texto || ' ', { width: w });
  if (c.detalle) {
    doc.font(NORMAL).fontSize(8);
    h += 2 + doc.heightOfString(c.detalle, { width: w });
  }
  return h;
}

function dibujarCelda(
  doc: Documento,
  c: Celda,
  caja: { x: number; y: number; ancho: number; alto: number },
  alinear: 'left' | 'center' | 'right',
) {
  const w = caja.ancho - PAD * 2;
  if (c.chip) {
    doc.font(NEGRITA).fontSize(9);
    const anchoChip = Math.max(26, doc.widthOfString(c.texto) + 14);
    const libre = caja.ancho - anchoChip;
    const xc = caja.x + (alinear === 'center' ? libre / 2 : alinear === 'right' ? libre - PAD : PAD);
    const yc = caja.y + (caja.alto - 16) / 2;
    doc.roundedRect(xc, yc, anchoChip, 16, 8).fill(c.chip);
    doc.fillColor(COLOR.texto).text(c.texto, xc, yc + 4, { width: anchoChip, align: 'center' });
    return;
  }
  const yt = caja.y + (caja.alto - altoCelda(doc, c, w)) / 2;
  doc
    .font(c.negrita ? NEGRITA : NORMAL)
    .fontSize(9)
    .fillColor(COLOR.texto)
    .text(c.texto, caja.x + PAD, yt, { width: w, align: alinear });
  if (c.detalle) {
    doc
      .font(NORMAL)
      .fontSize(8)
      .fillColor(COLOR.suave)
      .text(c.detalle, caja.x + PAD, doc.y + 2, { width: w, align: alinear });
  }
}

/** Tabla con cabecera de color y filas alternadas; si no entra, sigue en otra hoja repitiendo la cabecera. */
export function tabla(
  doc: Documento,
  columnas: Columna[],
  filas: (Celda | string)[][],
  alNuevaHoja: () => void,
) {
  const ancho = anchoUtil(doc);
  const total = columnas.reduce((s, c) => s + c.ancho, 0);
  const anchos = columnas.map((c) => (c.ancho / total) * ancho);

  cabeceraTabla(doc, columnas, anchos);
  filas.forEach((fila, k) => {
    const celdas = fila.map((c) => (typeof c === 'string' ? { texto: c } : c));
    const alto = Math.max(...celdas.map((c, i) => altoCelda(doc, c, anchos[i] - PAD * 2))) + 8;
    if (doc.y + alto > limiteInferior(doc)) {
      alNuevaHoja();
      cabeceraTabla(doc, columnas, anchos);
    }
    const y = doc.y;
    if (k % 2 === 1) doc.rect(MARGEN, y, ancho, alto).fill(COLOR.fondo);
    let x = MARGEN;
    celdas.forEach((c, i) => {
      dibujarCelda(doc, c, { x, y, ancho: anchos[i], alto }, columnas[i].alinear ?? 'left');
      x += anchos[i];
    });
    doc
      .moveTo(MARGEN, y + alto)
      .lineTo(MARGEN + ancho, y + alto)
      .lineWidth(0.5)
      .strokeColor(COLOR.borde)
      .stroke();
    doc.y = y + alto;
  });
  doc.x = MARGEN;
  doc.y += 14;
  doc.fillColor(COLOR.texto);
}

/** Bloque de texto con título chico (fortalezas, observaciones, etc.). */
export function bloqueTexto(doc: Documento, titulo: string, texto: string, alNuevaHoja: () => void) {
  const ancho = anchoUtil(doc);
  doc.font(NORMAL).fontSize(9.5);
  const alto = doc.heightOfString(texto || '—', { width: ancho - 20 }) + 21;
  asegurarLugar(doc, Math.min(alto, 120), alNuevaHoja);
  const y = doc.y;
  doc.rect(MARGEN, y, 3, alto - 6).fill(COLOR.acento);
  doc
    .font(NEGRITA)
    .fontSize(8.5)
    .fillColor(COLOR.primario)
    .text(titulo, MARGEN + 12, y, { width: ancho - 20 });
  doc
    .font(NORMAL)
    .fontSize(9.5)
    .fillColor(texto ? COLOR.texto : COLOR.suave)
    .text(texto || '—', MARGEN + 12, doc.y + 3, { width: ancho - 20 });
  doc.x = MARGEN;
  doc.y = Math.max(doc.y, y + alto - 6) + 4;
}

/** Líneas de firma repartidas en el ancho, con la leyenda debajo (y una imagen opcional encima). */
export function firmas(
  doc: Documento,
  leyendas: { texto: string; aclaracion?: string; imagen?: string | null }[],
  alNuevaHoja: () => void,
) {
  asegurarLugar(doc, 80, alNuevaHoja);
  const ancho = anchoUtil(doc);
  const hueco = 24;
  const w = (ancho - hueco * (leyendas.length - 1)) / leyendas.length;
  const y = doc.y + 44;
  let fondo = y;
  leyendas.forEach((l, i) => {
    const x = MARGEN + i * (w + hueco);
    if (l.imagen && existsSync(l.imagen)) {
      doc.image(l.imagen, x + (w - 120) / 2, y - 42, { fit: [120, 40], align: 'center', valign: 'bottom' });
    }
    doc
      .moveTo(x, y)
      .lineTo(x + w, y)
      .lineWidth(0.7)
      .strokeColor(COLOR.texto)
      .stroke();
    doc
      .font(NEGRITA)
      .fontSize(8.5)
      .fillColor(COLOR.texto)
      .text(l.texto, x, y + 5, { width: w, align: 'center' });
    if (l.aclaracion) {
      doc
        .font(NORMAL)
        .fontSize(8)
        .fillColor(COLOR.suave)
        .text(l.aclaracion, x, doc.y + 1, { width: w, align: 'center' });
    }
    fondo = Math.max(fondo, doc.y);
  });
  doc.x = MARGEN;
  doc.y = fondo + 8;
  doc.fillColor(COLOR.texto);
}

/** Texto común en el ancho útil. */
export function parrafo(doc: Documento, texto: string, o: { tamanio?: number; color?: string } = {}) {
  doc
    .font(NORMAL)
    .fontSize(o.tamanio ?? 9.5)
    .fillColor(o.color ?? COLOR.texto)
    .text(texto, MARGEN, doc.y, { width: anchoUtil(doc), lineGap: 1.5 });
  doc.moveDown(0.6);
}

export function asegurarLugar(doc: Documento, alto: number, alNuevaHoja: () => void) {
  if (doc.y + alto > limiteInferior(doc)) alNuevaHoja();
}

/**
 * Pie de cada hoja: leyenda a la izquierda y "Página X de Y" a la derecha, contado dentro de cada
 * documento del lote (`inicios` = hoja donde empieza cada uno).
 */
export function pies(doc: Documento, inicios: number[] = [0], ahora = new Date()) {
  const { start, count } = doc.bufferedPageRange();
  const fin = start + count;
  const leyenda = `Gestión de Residencias · generado el ${fechaHoraBuenosAires(ahora)}`;
  for (let i = start; i < fin; i++) {
    const k = inicios.filter((x) => x <= i).length - 1;
    const desde = inicios[k] ?? start;
    const hasta = inicios[k + 1] ?? fin;
    doc.switchToPage(i);
    const margen = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = doc.page.height - PIE + 8;
    const ancho = anchoUtil(doc);
    doc
      .moveTo(MARGEN, y)
      .lineTo(MARGEN + ancho, y)
      .lineWidth(0.5)
      .strokeColor(COLOR.borde)
      .stroke();
    doc.font(NORMAL).fontSize(7.5).fillColor(COLOR.suave);
    doc.text(leyenda, MARGEN, y + 7, { width: ancho * 0.7, lineBreak: false });
    doc.text(`Página ${i - desde + 1} de ${hasta - desde}`, MARGEN + ancho * 0.7, y + 7, {
      width: ancho * 0.3,
      align: 'right',
      lineBreak: false,
    });
    doc.page.margins.bottom = margen;
  }
}
