import { ANIO_JR, type AnioCursada } from './anio-cursada';

export interface ProgramaConBase {
  id: number;
  programaBaseId: number | null;
  aniosEnProgramaBase: number;
}

/**
 * Programa responsable de un residente según el año que cursa.
 * Ej.: Cardiología hace R1 en Clínica Médica → en R1 responde Clínica Médica; desde R2, Cardiología.
 * Es el único lugar donde se calcula esta regla.
 */
export function calcularProgramaResponsable(programa: ProgramaConBase, anio: AnioCursada): number {
  if (programa.programaBaseId === null || anio === ANIO_JR) return programa.id;
  const numero = Number(anio);
  if (!Number.isInteger(numero) || numero < 1) throw new Error(`Año de cursada inválido: ${anio}`);
  return numero <= programa.aniosEnProgramaBase ? programa.programaBaseId : programa.id;
}

/** true si en ese año el residente está en el programa base (para mostrar "Cardiología — R1 en Clínica Médica"). */
export function cursaEnProgramaBase(programa: ProgramaConBase, anio: AnioCursada): boolean {
  return calcularProgramaResponsable(programa, anio) !== programa.id;
}
