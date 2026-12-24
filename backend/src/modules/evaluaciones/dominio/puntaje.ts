import type { TipoCriterio } from '../../../generated/prisma/enums';

export interface CriterioPuntuable {
  id: number;
  numero: string;
  titulo: string;
  tipo: TipoCriterio;
  opciones: { id: number; letra: string; puntos: number }[];
}

export interface RespuestaEntrada {
  criterioId: number;
  opcionId?: number | null;
  realizado?: boolean | null;
}

export interface RespuestaValida {
  criterioId: number;
  opcionId: number | null;
  realizado: boolean | null;
}

/**
 * Normaliza las respuestas contra la plantilla: descarta criterios desconocidos, exige que la
 * opción pertenezca a su criterio y ignora lo que no corresponde al tipo (una opción en un
 * criterio "Realizado / No realizado" o al revés). Lanza con el primer error encontrado.
 */
export function normalizarRespuestas(
  criterios: CriterioPuntuable[],
  entrada: RespuestaEntrada[],
): { respuestas: RespuestaValida[]; errores: string[] } {
  const errores: string[] = [];
  const respuestas: RespuestaValida[] = [];
  const porId = new Map(criterios.map((c) => [c.id, c]));
  const vistos = new Set<number>();

  for (const r of entrada) {
    const c = porId.get(r.criterioId);
    if (!c) {
      errores.push('Hay una respuesta para un criterio que no es de esta plantilla');
      continue;
    }
    if (vistos.has(c.id)) continue;
    vistos.add(c.id);
    if (c.tipo === 'ESCALA') {
      if (r.opcionId === null || r.opcionId === undefined) continue;
      if (!c.opciones.some((o) => o.id === r.opcionId)) {
        errores.push(`${c.numero}. ${c.titulo}: la opción elegida no es válida`);
        continue;
      }
      respuestas.push({ criterioId: c.id, opcionId: r.opcionId, realizado: null });
    } else {
      if (r.realizado === null || r.realizado === undefined) continue;
      respuestas.push({ criterioId: c.id, opcionId: null, realizado: r.realizado });
    }
  }
  return { respuestas, errores };
}

/** Criterios sin responder (para poder enviar tienen que estar todos). */
export function criteriosFaltantes(criterios: CriterioPuntuable[], respuestas: RespuestaValida[]): string[] {
  const respondidos = new Set(respuestas.map((r) => r.criterioId));
  return criterios.filter((c) => !respondidos.has(c.id)).map((c) => `${c.numero}. ${c.titulo}`);
}

/**
 * Puntaje total: suma de los criterios con escala A–E (A=1 … E=5; máx. 40 con 8 criterios).
 * Los "Realizado / No realizado" no suman. El valor que se guarda siempre sale de acá.
 */
export function calcularPuntaje(criterios: CriterioPuntuable[], respuestas: RespuestaValida[]): number {
  const puntos = new Map(criterios.flatMap((c) => c.opciones.map((o) => [o.id, o.puntos] as const)));
  return respuestas.reduce((total, r) => total + (r.opcionId ? (puntos.get(r.opcionId) ?? 0) : 0), 0);
}

export function puntajeMaximo(criterios: CriterioPuntuable[]): number {
  return criterios
    .filter((c) => c.tipo === 'ESCALA')
    .reduce((t, c) => t + Math.max(0, ...c.opciones.map((o) => o.puntos)), 0);
}
