// Importa privilegios.json como matrices de privilegios generales (no dependen del ciclo lectivo).
import { analizarNivel } from '../../src/shared/domain/nivel-privilegio';
import { clavePrograma, usuario, type ContextoSeed } from './contexto';
import type { PrivilegiosJson } from './base';

/** Programa que queda en BORRADOR para mostrar la validación por el docente (su docente demo es Varela). */
export const PROGRAMA_MATRIZ_BORRADOR = 'Oftalmología';

export const PROGRAMA_CON_SUBGRUPOS = 'Cirugía General';

/** Correcciones sobre valores fuera de escala del documento cargado. */
const CORRECCIONES: { programa: string; privilegio: string; anio: string; de: string; a: string }[] = [];

export async function cargarPrivilegios(ctx: ContextoSeed, json: PrivilegiosJson): Promise<void> {
  const validadores: Record<string, number> = {
    'Clínica Médica': usuario(ctx, 'sosa'),
    'Terapia Intensiva': usuario(ctx, 'rios'),
  };
  const fechaValidacion = new Date('2026-09-10T13:00:00Z');

  for (const doc of json.programas) {
    const programa = ctx.programas.get(clavePrograma(doc.programa, doc.tipo));
    if (!programa) throw new Error(`privilegios.json trae un programa desconocido: ${doc.programa}`);

    const notas = [...doc.observaciones];
    const borrador = doc.programa === PROGRAMA_MATRIZ_BORRADOR && doc.tipo === 'RESIDENCIA_BASICA';
    const validadaPorId = borrador ? null : (validadores[doc.programa] ?? null);
    if (!borrador && validadaPorId === null) {
      notas.push('Matriz validada en la carga inicial a partir del documento firmado.');
    }

    const matriz = await ctx.prisma.matrizPrivilegios.create({
      data: {
        programaId: programa.id,
        version: 1,
        estado: borrador ? 'BORRADOR' : 'VALIDADA',
        anios: doc.anios,
        duracionTexto: doc.duracion_en_documento,
        archivoOrigen: doc.archivo_origen,
        notasImportacion: notas,
        validadaPorId,
        fechaValidacion: borrador ? null : fechaValidacion,
      },
    });
    ctx.matrices.set(programa.id, matriz.id);

    for (const [ordenSeccion, s] of doc.secciones.entries()) {
      const seccion = await ctx.prisma.seccionPrivilegios.create({
        data: { matrizId: matriz.id, titulo: s.titulo, orden: ordenSeccion + 1 },
      });
      for (const [orden, p] of s.privilegios.entries()) {
        const niveles = Object.entries(p.niveles).map(([anio, valor]) => ({
          anio,
          valor: corregirNivel(doc.programa, p.texto, anio, String(valor), notas),
        }));
        await ctx.prisma.privilegio.create({
          data: {
            seccionId: seccion.id,
            texto: p.texto,
            // Los subgrupos solo se usan en Cirugía General
            subgrupo: doc.programa === PROGRAMA_CON_SUBGRUPOS ? (p.subgrupo ?? null) : null,
            orden: orden + 1,
            niveles: { create: niveles },
          },
        });
      }
    }

    // Las correcciones se registran como nota de importación visible en el editor
    if (notas.length !== doc.observaciones.length) {
      await ctx.prisma.matrizPrivilegios.update({
        where: { id: matriz.id },
        data: { notasImportacion: notas },
      });
    }
  }
}

function corregirNivel(
  programa: string,
  texto: string,
  anio: string,
  valor: string,
  notas: string[],
): string {
  const correccion = CORRECCIONES.find(
    (c) => c.programa === programa && texto.startsWith(c.privilegio) && c.anio === anio && c.de === valor,
  );
  if (correccion) {
    notas.push(
      `Nivel ${correccion.de} corregido a ${correccion.a} por decisión de Docencia en "${correccion.privilegio}" (año ${anio}).`,
    );
    return correccion.a;
  }
  if (!analizarNivel(valor)) {
    throw new Error(`Nivel inválido "${valor}" en ${programa} / "${texto}" / año ${anio}`);
  }
  return valor;
}

/**
 * Copia fija de la columna de un año de la matriz (lo mismo que hará el service
 * al validar una matriz). Los privilegios que no aplican en ese año no se incluyen.
 */
export async function itemsDeFicha(ctx: ContextoSeed, matrizId: number, anio: string) {
  const secciones = await ctx.prisma.seccionPrivilegios.findMany({
    where: { matrizId },
    orderBy: { orden: 'asc' },
    include: { privilegios: { orderBy: { orden: 'asc' }, include: { niveles: { where: { anio } } } } },
  });

  const items: {
    seccion: string;
    subgrupo: string | null;
    texto: string;
    nivel: string;
    nivelGeneral: string;
    orden: number;
  }[] = [];
  for (const s of secciones) {
    for (const p of s.privilegios) {
      const valor = p.niveles[0]?.valor;
      if (valor === undefined || analizarNivel(valor)?.tipo === 'NO_APLICA') continue;
      items.push({
        seccion: s.titulo,
        subgrupo: p.subgrupo,
        texto: p.texto,
        nivel: valor,
        nivelGeneral: valor,
        orden: items.length + 1,
      });
    }
  }
  return items;
}
