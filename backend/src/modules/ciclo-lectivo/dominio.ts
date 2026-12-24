import { ANIO_JR } from '../../shared/domain/anio-cursada';

export interface InscripcionAPromover {
  anioActual: string;
  proximoJR: boolean;
  programa: { duracionAnios: number; tieneJefeResidentes: boolean };
}

/**
 * Año que queda al empezar el ciclo siguiente (el cambio es automático, nadie egresa solo):
 * - JR: sigue igual (puede repetir el año de jefe; el egreso es manual);
 * - R1..Rn-1: pasa al año siguiente;
 * - último año: pasa a JR si estaba marcado "Próximo JR"; si no, sigue igual hasta el egreso manual.
 */
export function anioAlEmpezarCiclo(i: InscripcionAPromover): string {
  if (i.anioActual === ANIO_JR) return i.anioActual;
  const n = Number(i.anioActual);
  if (n < i.programa.duracionAnios) return String(n + 1);
  return i.proximoJR && i.programa.tieneJefeResidentes ? ANIO_JR : i.anioActual;
}

/** Mismo día y mes, un año después (29/2 → 28/2). */
export function sumarUnAnio(fecha: Date): Date {
  const d = new Date(Date.UTC(fecha.getUTCFullYear() + 1, fecha.getUTCMonth(), fecha.getUTCDate()));
  return d.getUTCMonth() === fecha.getUTCMonth()
    ? d
    : new Date(Date.UTC(fecha.getUTCFullYear() + 1, fecha.getUTCMonth() + 1, 0));
}

/** El día anterior (fin del ciclo que termina cuando empieza el siguiente). */
export function diaAnterior(fecha: Date): Date {
  return new Date(fecha.getTime() - 86_400_000);
}
