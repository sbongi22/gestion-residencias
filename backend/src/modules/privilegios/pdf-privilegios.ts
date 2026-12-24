import { rutaAsset } from '../../config/rutas';
import { fechaHoraBuenosAires, fechaNumerica } from '../../shared/domain/fechas';
import {
  alTerminar,
  bloqueTexto,
  type Celda,
  COLOR,
  COLOR_NIVEL,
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
import type { TextosPrivilegios, VistaFicha, VistaMatriz } from './privilegios.service';

export interface Archivo {
  contenido: Buffer;
  tipoContenido: string;
  nombre: string;
}

const TIPO: Record<string, string> = {
  RESIDENCIA_BASICA: 'Residencia básica',
  RESIDENCIA_POSTBASICA: 'Residencia postbásica',
  FELLOWSHIP: 'Fellowship',
};

/** Nivel como etiqueta de color (los valores fuera de 1 a 4, o vacíos, van como texto). */
function nivel(valor: string | undefined): Celda | string {
  if (!valor) return '—';
  return COLOR_NIVEL[valor] ? { texto: valor, chip: COLOR_NIVEL[valor] } : valor;
}

/** PDF de la matriz general de un programa y de las fichas personales. */
export class PdfPrivilegios {
  constructor(private readonly logo = rutaAsset('assets/logo.png')) {}

  async matriz(m: VistaMatriz, t: TextosPrivilegios): Promise<Archivo> {
    const doc = nuevoDocumento(`Privilegios generales - ${m.programa.nombre}`);
    const fin = alTerminar(doc);
    const cabecera = () =>
      encabezado(doc, { logo: this.logo, titulo: 'Privilegios del programa', subtitulo: m.programa.nombre });
    const nuevaHoja = () => {
      doc.addPage();
      cabecera();
    };
    cabecera();

    tarjeta(
      doc,
      [
        { etiqueta: 'Programa', valor: m.programa.nombre },
        { etiqueta: 'Tipo', valor: TIPO[m.programa.tipo] ?? m.programa.tipo },
        { etiqueta: 'Duración', valor: m.duracionTexto ?? '—' },
        { etiqueta: 'Versión', valor: `${m.version} (${m.estado === 'VALIDADA' ? 'validada' : 'borrador'})` },
        {
          etiqueta: 'Validada por',
          valor: m.validadaPor
            ? `${m.validadaPor}${m.fechaValidacion ? ` el ${fechaNumerica(new Date(m.fechaValidacion))}` : ''}`
            : 'Pendiente',
        },
      ],
      { columnas: 3 },
    );

    this.escala(doc, t, nuevaHoja);

    for (const s of m.secciones) {
      tituloSeccion(doc, s.titulo, nuevaHoja);
      tabla(
        doc,
        [
          { titulo: 'Privilegio', ancho: 6 },
          ...m.etiquetasAnios.map((e) => ({ titulo: e, ancho: 0.9, alinear: 'center' as const })),
        ],
        s.privilegios.map((p) => [
          { texto: p.texto, detalle: p.subgrupo ?? undefined },
          ...m.anios.map((a) => nivel(p.niveles[a])),
        ]),
        nuevaHoja,
      );
    }

    firmas(
      doc,
      [{ texto: 'Director del programa', aclaracion: 'Firma y aclaración' }, { texto: 'Fecha' }],
      nuevaHoja,
    );

    pies(doc);
    doc.end();
    return {
      contenido: await fin,
      tipoContenido: 'application/pdf',
      nombre: `privilegios-${slug(m.programa.nombre)}.pdf`,
    };
  }

  async ficha(f: VistaFicha, t: TextosPrivilegios): Promise<Archivo> {
    return this.fichas([f], t);
  }

  /** Una o varias fichas en un solo PDF (cada una empieza en hoja nueva y tiene su propia numeración). */
  async fichas(lista: VistaFicha[], t: TextosPrivilegios): Promise<Archivo> {
    const doc = nuevoDocumento(
      lista.length === 1 ? `Ficha de privilegios - ${lista[0].residente.apellidos}` : 'Fichas de privilegios',
    );
    const fin = alTerminar(doc);
    const inicios: number[] = [];
    lista.forEach((f, i) => {
      if (i > 0) doc.addPage();
      const r = doc.bufferedPageRange();
      inicios.push(r.start + r.count - 1);
      this.dibujarFicha(doc, f, t);
    });
    pies(doc, inicios);
    doc.end();
    const f = lista[0];
    return {
      contenido: await fin,
      tipoContenido: 'application/pdf',
      nombre:
        lista.length === 1
          ? `ficha-privilegios-${f.residente.numeroDocumento}-${slug(f.ciclo.nombre)}.pdf`
          : `fichas-privilegios-${slug(f.programaMatriz)}-${slug(f.ciclo.nombre)}.pdf`,
    };
  }

  private dibujarFicha(doc: Documento, f: VistaFicha, t: TextosPrivilegios) {
    const fp = t.ficha_personal;
    const residente = `${f.residente.apellidos}, ${f.residente.nombres}`;
    const cabecera = () =>
      encabezado(doc, {
        logo: this.logo,
        titulo: 'Ficha de privilegios',
        subtitulo: `${residente} · ${f.ciclo.nombre}`,
      });
    const nuevaHoja = () => {
      doc.addPage();
      cabecera();
    };
    cabecera();

    const datos = [
      { etiqueta: 'Residente', valor: residente },
      { etiqueta: 'Programa', valor: f.programa },
      { etiqueta: 'Año de cursada', valor: f.anio },
      {
        etiqueta: 'Período',
        valor: `${fechaNumerica(new Date(f.ciclo.fechaInicio))} al ${fechaNumerica(new Date(f.ciclo.fechaFin))}`,
      },
    ];
    if (f.programaMatriz !== f.programa) datos.push({ etiqueta: 'Privilegios de', valor: f.programaMatriz });
    tarjeta(doc, datos, { columnas: 2 });

    parrafo(doc, fp.introduccion);
    doc.moveDown(0.4);

    for (const s of f.secciones) {
      tituloSeccion(doc, s.titulo, nuevaHoja);
      tabla(
        doc,
        [
          { titulo: 'Privilegio', ancho: 5.5 },
          { titulo: 'Nivel', ancho: 0.9, alinear: 'center' },
          { titulo: 'Supervisión', ancho: 2.6 },
        ],
        s.items.map((i) => [
          { texto: i.texto, detalle: i.subgrupo ?? undefined },
          nivel(i.nivel),
          { texto: fp.escala[i.nivel] ?? '', detalle: undefined },
        ]),
        nuevaHoja,
      );
    }

    bloqueTexto(doc, 'Importante', fp.nota, nuevaHoja);
    firmas(
      doc,
      fp.firmas.map((texto) => ({ texto })),
      nuevaHoja,
    );

    // Conformidad dada en el sistema (el PDF se descarga después de firmar)
    if (f.fechaFirma) {
      parrafo(
        doc,
        `Conformidad del profesional en formación registrada en el sistema el ${fechaHoraBuenosAires(new Date(f.fechaFirma))}.`,
        { tamanio: 8, color: COLOR.suave },
      );
    }
  }

  /** Escala de niveles de autonomía como tabla de referencia con los colores de la matriz. */
  private escala(doc: Documento, t: TextosPrivilegios, nuevaHoja: () => void) {
    const e = t.escala_documento_general;
    const grupoDe = (n: string) =>
      Object.entries(e.grupos).find(([, niveles]) => niveles.map(String).includes(n))?.[0] ?? '';
    tituloSeccion(doc, 'Niveles de autonomía', nuevaHoja);
    parrafo(doc, e.introduccion);
    tabla(
      doc,
      [
        { titulo: 'Nivel', ancho: 0.9, alinear: 'center' },
        { titulo: 'Qué puede hacer', ancho: 6 },
        { titulo: 'Supervisión', ancho: 2.2 },
      ],
      Object.entries(e.niveles).map(([n, texto]) => [nivel(n), texto, grupoDe(n)]),
      nuevaHoja,
    );
  }
}

function slug(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
