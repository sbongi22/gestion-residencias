import { rutaAsset } from '../../config/rutas';
import { fechaNumerica } from '../../shared/domain/fechas';
import {
  alTerminar,
  anchoUtil,
  asegurarLugar,
  COLOR,
  type Documento,
  encabezado,
  MARGEN,
  nuevoDocumento,
  parrafo,
  pies,
  tabla,
  tarjeta,
} from '../../shared/pdf/estilo-pdf';
import { ETIQUETA } from './dominio/estado-registro';
import type { detalleRegistro } from './vistas';
import { periodoTexto } from './vistas';

export type RegistroParaExportar = ReturnType<typeof detalleRegistro>;

export interface OpcionesExportacion {
  unoPorPagina: boolean;
}

/** Patrón Strategy: cada formato de exportación de registros (PDF, CSV para Excel). */
export interface ExportadorRegistros {
  readonly tipoContenido: string;
  readonly extension: string;
  exportar(registros: RegistroParaExportar[], opciones: OpcionesExportacion): Promise<Buffer>;
}

// ------------------------------------------------------------------ PDF

const ESTADO_CHIP: Record<string, string> = {
  PENDIENTE: '#FCE7B2',
  VALIDADO: '#CFEBD7',
};

/** PDF de registros: cada uno con su número, estado, datos del residente y tabla de lo cargado. */
export class ExportadorPdf implements ExportadorRegistros {
  readonly tipoContenido = 'application/pdf';
  readonly extension = 'pdf';

  constructor(private readonly logo = rutaAsset('assets/logo.png')) {}

  exportar(registros: RegistroParaExportar[], opciones: OpcionesExportacion): Promise<Buffer> {
    const doc = nuevoDocumento('Registro de procedimientos');
    const fin = alTerminar(doc);
    const subtitulo =
      registros.length === 1
        ? `${registros[0].residente.apellidos}, ${registros[0].residente.nombres}`
        : `${registros.length} registros`;
    const nuevaHoja = () => {
      doc.addPage();
      encabezado(doc, { logo: this.logo, titulo: 'Registro de procedimientos', subtitulo });
    };
    encabezado(doc, { logo: this.logo, titulo: 'Registro de procedimientos', subtitulo });

    if (registros.length === 0) parrafo(doc, 'No hay registros para los filtros elegidos.');
    registros.forEach((r, i) => {
      if (i > 0) {
        if (opciones.unoPorPagina) nuevaHoja();
        else asegurarLugar(doc, 200, nuevaHoja);
      }
      this.registro(doc, r, nuevaHoja);
    });

    pies(doc);
    doc.end();
    return fin;
  }

  private registro(doc: Documento, r: RegistroParaExportar, nuevaHoja: () => void) {
    const ancho = anchoUtil(doc);
    const y = doc.y;
    doc
      .font('Helvetica-Bold')
      .fontSize(12)
      .fillColor(COLOR.primario)
      .text(`Registro Nº ${r.numero}`, MARGEN, y, { width: ancho - 120 });
    const estado = ETIQUETA[r.estado];
    doc.font('Helvetica-Bold').fontSize(8.5);
    const anchoChip = doc.widthOfString(estado) + 16;
    doc
      .roundedRect(MARGEN + ancho - anchoChip, y - 1, anchoChip, 16, 8)
      .fill(ESTADO_CHIP[r.estado] ?? COLOR.fondo);
    doc
      .fillColor(COLOR.texto)
      .text(estado, MARGEN + ancho - anchoChip, y + 3.5, { width: anchoChip, align: 'center' });
    doc.y = y + 22;

    tarjeta(
      doc,
      [
        { etiqueta: 'Residente', valor: `${r.residente.apellidos}, ${r.residente.nombres}` },
        { etiqueta: 'Fecha', valor: periodoTexto(r.fechaDesde, r.fechaHasta) },
        { etiqueta: 'Programa', valor: r.servicio },
        {
          etiqueta: 'Año de cursada',
          valor: r.anioCursado === 'JR' ? 'Jefe de residentes' : `${r.anioCursado}° año`,
        },
      ],
      { columnas: 2 },
    );

    tabla(
      doc,
      [
        { titulo: 'Dato', ancho: 2 },
        { titulo: 'Valor', ancho: 3 },
      ],
      r.datos.map((d) => [{ texto: d.etiqueta, negrita: true }, d.valor || '—']),
      nuevaHoja,
    );

    let pie = `Plantilla: ${r.plantilla}. Programa responsable: ${r.programaResponsable}.`;
    if (r.validadoPor && r.fechaValidacion) {
      pie += ` Validado por ${r.validadoPor} el ${fechaNumerica(r.fechaValidacion)}.`;
    }
    parrafo(doc, pie, { tamanio: 8, color: COLOR.suave });
    doc.moveDown(0.8);
  }
}

// ------------------------------------------------------------------ CSV (se abre con Excel)

/** CSV con ";" y BOM, que Excel en español abre directo con acentos. Nunca incluye datos sensibles. */
export class ExportadorCsv implements ExportadorRegistros {
  readonly tipoContenido = 'text/csv; charset=utf-8';
  readonly extension = 'csv';

  async exportar(registros: RegistroParaExportar[]): Promise<Buffer> {
    const encabezado = [
      'Registro Nº',
      'DNI',
      'Residente',
      'Servicio',
      'Año',
      'Fecha desde',
      'Fecha hasta',
      'Detalle',
      'Estado',
      'Validado por',
      'Fecha de validación',
    ];
    const filas = registros.map((r) => [
      String(r.numero),
      r.residente.numeroDocumento,
      `${r.residente.apellidos}, ${r.residente.nombres}`,
      r.programaResponsable,
      r.anioCursado,
      fechaNumerica(r.fechaDesde),
      r.fechaHasta ? fechaNumerica(r.fechaHasta) : '',
      // Todos los datos cargados, sin los del paciente (el CSV nunca los lleva)
      r.datos.map((d) => `${d.etiqueta}: ${d.valor}`).join(' | '),
      ETIQUETA[r.estado],
      r.validadoPor ?? '',
      r.fechaValidacion ? fechaNumerica(r.fechaValidacion) : '',
    ]);
    const texto = [encabezado, ...filas].map((f) => f.map(celdaCsv).join(';')).join('\r\n');
    return Buffer.from(`\uFEFF${texto}\r\n`, 'utf8');
  }
}

function celdaCsv(valor: string): string {
  // Evita inyección de fórmulas al abrir en Excel
  const seguro = /^[=+\-@]/.test(valor) ? `'${valor}` : valor;
  return /[";\r\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}
