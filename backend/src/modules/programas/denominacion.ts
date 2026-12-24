import type { TipoPrograma } from '../../generated/prisma/enums';

/** Programas que en la constancia dicen "el Programa de Residencia de {nombre}". */
const DENOMINACION_RESIDENCIA = new Set(['Enfermería en Cardiología', 'Bioquímica']);

/** Texto por defecto de {DENOMINACIÓN DEL PROGRAMA} en la constancia, según el tipo. */
export function denominacionPorDefecto(nombre: string, tipo: TipoPrograma): string {
  if (tipo === 'FELLOWSHIP') return `el Programa de Fellowship de ${nombre}`;
  if (DENOMINACION_RESIDENCIA.has(nombre)) return `el Programa de Residencia de ${nombre}`;
  return `el Programa de Residencias Médicas del Servicio de ${nombre}`;
}
