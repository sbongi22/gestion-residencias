import { fechaNumerica } from '../../../shared/domain/fechas';

export interface PeriodoInscripcion {
  fechaInicio: Date;
  /** Fin real si egresó o se dio de baja; si no, el fin previsto. */
  fechaFin: Date;
}

/**
 * Reglas de fechas del registro: no futuras, "hasta" >= "desde"
 * y dentro del período de la inscripción. Devuelve los errores encontrados.
 */
export function validarFechasRegistro(
  desde: Date,
  hasta: Date | null,
  hoy: Date,
  periodo: PeriodoInscripcion,
): string[] {
  const errores: string[] = [];
  if (desde > hoy) errores.push('La fecha de registro no puede ser futura');
  if (hasta) {
    if (hasta < desde) errores.push('La fecha "hasta" no puede ser anterior a la fecha de registro');
    if (hasta > hoy) errores.push('La fecha "hasta" no puede ser futura');
  }
  const ultima = hasta ?? desde;
  if (desde < periodo.fechaInicio || ultima > periodo.fechaFin) {
    errores.push(
      `Las fechas tienen que estar dentro del período de la inscripción (${fechaNumerica(periodo.fechaInicio)} al ${fechaNumerica(periodo.fechaFin)})`,
    );
  }
  return errores;
}
