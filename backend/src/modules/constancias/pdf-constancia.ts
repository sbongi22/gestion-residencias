import { existsSync } from 'node:fs';
import PDFDocument from 'pdfkit';
import { rutaAsset } from '../../config/rutas';
import { fechaEnLetras, hoyBuenosAires } from '../../shared/domain/fechas';
import { COLOR } from '../../shared/pdf/estilo-pdf';

export interface DatosPdfConstancia {
  /** Cuerpo ya armado (párrafos separados por una línea en blanco). */
  contenido: string;
  fechaEmision: Date;
  firmante: string;
  cargoFirmante: string;
  institucion: {
    nombreInstitucion: string;
    nombreDepartamento: string;
    ciudadEmision: string;
    logoAcreditacionPath: string;
    firmaJefeDocenciaPath: string | null;
    piePaginaTexto: string;
  };
}

const MARGEN_X = 64;

/**
 * PDF A4 de la constancia: logo y barra de color arriba, título centrado, fecha, cuerpo justificado,
 * firma a la derecha y pie con los datos de contacto.
 */
export async function pdfConstancia(d: DatosPdfConstancia): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 48, bottom: 48, left: MARGEN_X, right: MARGEN_X },
    info: { Title: 'Constancia', Author: d.institucion.nombreInstitucion },
  });
  const partes: Buffer[] = [];
  doc.on('data', (p: Buffer) => partes.push(p));
  const fin = new Promise<Buffer>((resolve) => doc.on('end', () => resolve(Buffer.concat(partes))));
  const ancho = doc.page.width - MARGEN_X * 2;
  const i = d.institucion;

  // Encabezado: logo con el departamento y barra de color
  const logo = rutaAsset(i.logoAcreditacionPath);
  if (existsSync(logo)) doc.image(logo, MARGEN_X, 44, { height: 40 });
  doc.rect(MARGEN_X, 96, ancho, 2.5).fill(COLOR.acento);

  // Título y fecha
  doc
    .font('Helvetica-Bold')
    .fontSize(20)
    .fillColor(COLOR.primario)
    .text('CONSTANCIA', MARGEN_X, 150, { width: ancho, align: 'center', characterSpacing: 4 });
  const dia = hoyBuenosAires(d.fechaEmision);
  doc
    .font('Helvetica')
    .fontSize(11)
    .fillColor(COLOR.texto)
    .text(`${i.ciudadEmision}, ${fechaEnLetras(dia)}`, MARGEN_X, doc.y + 30, {
      width: ancho,
      align: 'right',
    });

  // Cuerpo
  doc.moveDown(2.5);
  const parrafos = d.contenido
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean);
  doc.font('Helvetica').fontSize(11.5).fillColor(COLOR.texto);
  for (const p of parrafos) {
    doc.text(p, MARGEN_X, doc.y, { width: ancho, align: 'justify', lineGap: 5 });
    doc.moveDown(1.2);
  }

  // Firma a la derecha
  const anchoFirma = 210;
  const xFirma = MARGEN_X + ancho - anchoFirma;
  const yFirma = Math.max(doc.y + 100, 520);
  const firma = i.firmaJefeDocenciaPath ? rutaAsset(i.firmaJefeDocenciaPath) : null;
  if (firma && existsSync(firma)) {
    doc.image(firma, xFirma + 30, yFirma - 55, { fit: [150, 52], align: 'center', valign: 'bottom' });
  }
  doc
    .moveTo(xFirma, yFirma)
    .lineTo(xFirma + anchoFirma, yFirma)
    .lineWidth(0.7)
    .strokeColor(COLOR.texto)
    .stroke();
  doc.font('Helvetica-Bold').fontSize(10.5).fillColor(COLOR.texto);
  doc.text(d.firmante, xFirma, yFirma + 6, { width: anchoFirma, align: 'center' });
  doc.font('Helvetica').fontSize(9.5).fillColor(COLOR.suave);
  doc.text(d.cargoFirmante, { width: anchoFirma, align: 'center' });

  // Pie (fuera del margen inferior, para que no agregue otra hoja)
  doc.page.margins.bottom = 0;
  const yPie = doc.page.height - 70;
  doc.rect(MARGEN_X, yPie, ancho, 0.8).fill(COLOR.borde);
  doc.font('Helvetica').fontSize(8).fillColor(COLOR.suave);
  doc.text(i.piePaginaTexto, MARGEN_X, yPie + 10, { width: ancho, align: 'center' });

  doc.end();
  return fin;
}
