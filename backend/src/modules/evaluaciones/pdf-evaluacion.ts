import { rutaAsset } from '../../config/rutas';
import { fechaHoraBuenosAires } from '../../shared/domain/fechas';
import {
  alTerminar,
  bloqueTexto,
  COLOR,
  type Documento,
  encabezado,
  firmas,
  nuevoDocumento,
  parrafo,
  pies,
  tabla,
  tarjeta,
  tituloSeccion,
} from '../../shared/pdf/estilo-pdf';
import type { detalleEvaluacion } from './vistas';

export type EvaluacionParaImprimir = ReturnType<typeof detalleEvaluacion>;

export interface DatosInstitucionales {
  logoPath: string;
  firmaJefeDocenciaPath: string | null;
  nombreJefeDocencia: string;
  cargoJefeDocencia: string;
}

export interface ExportadorEvaluaciones {
  exportar(evaluaciones: EvaluacionParaImprimir[]): Promise<Buffer>;
}

const TITULO = 'Evaluación de desempeño';

/** "Turno Noviembre 2026 - Residentes" → "Turno Noviembre 2026" . */
export function turnoCorto(nombre: string): string {
  return nombre.replace(/\s*-\s*(Residentes|Fellows)\s*$/i, '');
}

/** "RESIDENCIA CLÍNICA MÉDICA" o "FELLOWSHIP DE CIRUGÍA DE HOMBRO Y CODO". */
export function programaEnMayusculas(programa: string): string {
  return (programa.startsWith('Fellowship') ? programa : `Residencia ${programa}`).toUpperCase();
}

/**
 * PDF de la evaluación: datos y puntaje arriba, tabla de criterios con la opción elegida,
 * devolución del docente, observaciones del residente y firmas. Cada evaluación empieza en hoja nueva.
 */
export class ExportadorPdfEvaluacion implements ExportadorEvaluaciones {
  constructor(private readonly institucion: () => Promise<DatosInstitucionales>) {}

  async exportar(evaluaciones: EvaluacionParaImprimir[]): Promise<Buffer> {
    const inst = await this.institucion();
    const doc = nuevoDocumento(TITULO);
    const fin = alTerminar(doc);
    const inicios: number[] = [];
    evaluaciones.forEach((e, i) => {
      if (i > 0) doc.addPage();
      const r = doc.bufferedPageRange();
      inicios.push(r.start + r.count - 1);
      this.evaluacion(doc, e, inst);
    });
    pies(doc, inicios);
    doc.end();
    return fin;
  }

  private evaluacion(doc: Documento, e: EvaluacionParaImprimir, inst: DatosInstitucionales) {
    const logo = rutaAsset(inst.logoPath);
    const cabecera = () =>
      encabezado(doc, {
        logo,
        titulo: TITULO,
        subtitulo: `${turnoCorto(e.turno.nombre)} · ${e.residente.apellidos}, ${e.residente.nombres}`,
      });
    const nuevaHoja = () => {
      doc.addPage();
      cabecera();
    };
    cabecera();

    tarjeta(
      doc,
      [
        { etiqueta: 'Residente', valor: `${e.residente.apellidos}, ${e.residente.nombres}` },
        { etiqueta: 'Programa', valor: e.programa },
        { etiqueta: 'Año de cursada', valor: e.anio },
        { etiqueta: 'Turno', valor: turnoCorto(e.turno.nombre) },
        { etiqueta: 'Evaluador', valor: e.evaluador ?? '—' },
        { etiqueta: 'Estado', valor: e.etiquetaEstado },
      ],
      {
        columnas: 3,
        destacado: { etiqueta: 'Puntaje', valor: `${e.puntajeTotal ?? 0} / ${e.puntajeMaximo}` },
      },
    );

    tituloSeccion(doc, 'Criterios evaluados', nuevaHoja);
    tabla(
      doc,
      [
        { titulo: 'Nº', ancho: 0.6, alinear: 'center' },
        { titulo: 'Criterio y desempeño observado', ancho: 7 },
        { titulo: 'Puntos', ancho: 1.1, alinear: 'center' },
      ],
      e.criterios.map((c) => {
        if (c.tipo === 'ESCALA') {
          const o = c.opcionElegida;
          return [
            c.numero,
            { texto: c.titulo, negrita: true, detalle: o ? o.descripcion : 'Sin respuesta' },
            o ? { texto: String(o.puntos), chip: '#DCE9F5' } : '—',
          ];
        }
        const realizado = c.realizado === null ? 'Sin respuesta' : c.realizado ? 'Realizado' : 'No realizado';
        return [c.numero, { texto: c.titulo, negrita: true, detalle: realizado }, '—'];
      }),
      nuevaHoja,
    );

    tituloSeccion(doc, 'Devolución', nuevaHoja);
    bloqueTexto(doc, 'Fortalezas', e.fortalezas ?? '', nuevaHoja);
    bloqueTexto(doc, 'Aspectos a mejorar', e.debilidades ?? '', nuevaHoja);
    bloqueTexto(doc, 'Plan de mejora', e.planMejoras ?? '', nuevaHoja);
    bloqueTexto(doc, 'Observaciones del residente', e.observacionResidente ?? '', nuevaHoja);

    firmas(
      doc,
      [
        { texto: 'Residente', aclaracion: `${e.residente.nombres} ${e.residente.apellidos}` },
        { texto: 'Evaluador', aclaracion: e.evaluador ?? undefined },
        {
          texto: inst.nombreJefeDocencia,
          aclaracion: inst.cargoJefeDocencia,
          imagen: inst.firmaJefeDocenciaPath ? rutaAsset(inst.firmaJefeDocenciaPath) : null,
        },
      ],
      nuevaHoja,
    );
    if (e.fechaConformidad) {
      parrafo(
        doc,
        `Conformidad del residente registrada en el sistema el ${fechaHoraBuenosAires(new Date(e.fechaConformidad))}.`,
        { tamanio: 8, color: COLOR.suave },
      );
    }
  }
}
