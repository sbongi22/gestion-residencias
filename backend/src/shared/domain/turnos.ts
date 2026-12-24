import type { AlcanceTurno, TipoPrograma } from '../../generated/prisma/enums';
import { aniosDelPrograma } from './anio-cursada';
import { calcularProgramaResponsable } from './programa-responsable';

/** Turnos fijos de cada año: residencias en febrero, mayo, agosto y noviembre; fellowships en febrero y julio. */
export const MESES_TURNO: Record<AlcanceTurno, number[]> = {
  RESIDENCIAS: [2, 5, 8, 11],
  FELLOWSHIPS: [2, 7],
};

const NOMBRE_MES = [
  '',
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

/** Siempre igual: "Turno Noviembre 2026 - Residentes" / "Turno Julio 2026 - Fellows". */
export function nombreTurno(alcance: AlcanceTurno, mes: number, anio: number): string {
  return `Turno ${NOMBRE_MES[mes]} ${anio} - ${alcance === 'RESIDENCIAS' ? 'Residentes' : 'Fellows'}`;
}

/** Residencias básicas y postbásicas (incluye JR) van en los turnos de residentes; los fellowships, en los suyos. */
export function alcanceDePrograma(tipo: TipoPrograma): AlcanceTurno {
  return tipo === 'FELLOWSHIP' ? 'FELLOWSHIPS' : 'RESIDENCIAS';
}

/** Un turno se abre el día 1 de su mes y no se cierra nunca. */
export function turnoIniciado(turno: { fechaInicio: Date }, hoy: Date): boolean {
  return turno.fechaInicio <= hoy;
}

export interface TurnoBasico {
  id: number;
  nombre: string;
  alcance: AlcanceTurno;
  fechaInicio: Date;
}

export interface InscripcionEvaluable {
  id: number;
  residenteId: number;
  estado: string;
  anioActual: string;
  fechaInicio: Date;
  fechaFinReal: Date | null;
  programa: {
    id: number;
    tipo: TipoPrograma;
    duracionAnios: number;
    tieneJefeResidentes: boolean;
    programaBaseId: number | null;
    aniosEnProgramaBase: number;
  };
}

/**
 * Año que cursaba en un turno pasado: el año actual menos los ciclos lectivos que empezaron
 * después del turno (hasta hoy, o hasta su egreso). null si en ese turno todavía no cursaba.
 */
export function anioEnTurno(
  i: InscripcionEvaluable,
  turno: { fechaInicio: Date },
  iniciosDeCiclo: Date[],
  hoy: Date,
): string | null {
  const hasta = i.fechaFinReal && i.fechaFinReal < hoy ? i.fechaFinReal : hoy;
  const cambios = iniciosDeCiclo.filter((c) => c > turno.fechaInicio && c <= hasta).length;
  const anios = aniosDelPrograma(i.programa);
  const indice = anios.indexOf(i.anioActual) - cambios;
  return indice >= 0 ? anios[indice] : null;
}

export interface EvaluacionAdeudada {
  inscripcionId: number;
  residenteId: number;
  turno: TurnoBasico;
  anio: string;
  programaResponsableId: number;
}

/**
 * Qué evaluaciones corresponden a cada inscripción: una por cada turno ya iniciado de su tipo,
 * desde que empezó el programa (y hasta su egreso), con el año que cursaba y el programa
 * responsable de ese momento. Las bajas no se evalúan.
 */
export function evaluacionesQueCorresponden(
  inscripciones: InscripcionEvaluable[],
  turnos: TurnoBasico[],
  iniciosDeCiclo: Date[],
  hoy: Date,
): EvaluacionAdeudada[] {
  const resultado: EvaluacionAdeudada[] = [];
  for (const i of inscripciones) {
    if (i.estado !== 'ACTIVA' && i.estado !== 'EGRESADO') continue;
    for (const t of turnos) {
      if (!turnoIniciado(t, hoy) || alcanceDePrograma(i.programa.tipo) !== t.alcance) continue;
      if (t.fechaInicio < mesDe(i.fechaInicio)) continue;
      if (i.fechaFinReal && t.fechaInicio > i.fechaFinReal) continue;
      const anio = anioEnTurno(i, t, iniciosDeCiclo, hoy);
      if (anio === null) continue;
      resultado.push({
        inscripcionId: i.id,
        residenteId: i.residenteId,
        turno: t,
        anio,
        programaResponsableId: calcularProgramaResponsable(i.programa, anio),
      });
    }
  }
  return resultado;
}

/** Primer día del mes (un residente que empieza el 1° de junio no debe el turno de mayo, sí el de junio en adelante). */
function mesDe(fecha: Date): Date {
  return new Date(Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), 1));
}

/**
 * Orden de carga: de cada residente, primero la evaluación más vieja que falta.
 * Devuelve, por inscripción, el turno que hay que cargar primero (entre las pendientes dadas).
 */
export function primeraPendientePorInscripcion(pendientes: EvaluacionAdeudada[]): Map<number, TurnoBasico> {
  const primera = new Map<number, TurnoBasico>();
  for (const p of pendientes) {
    const actual = primera.get(p.inscripcionId);
    if (!actual || p.turno.fechaInicio < actual.fechaInicio) primera.set(p.inscripcionId, p.turno);
  }
  return primera;
}
