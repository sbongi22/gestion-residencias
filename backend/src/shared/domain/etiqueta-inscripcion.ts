import type { EstadoInscripcion, TipoPrograma } from '../../generated/prisma/enums';
import { etiquetaAnio } from './anio-cursada';
import { calcularProgramaResponsable } from './programa-responsable';

export interface InscripcionParaEtiqueta {
  estado: EstadoInscripcion;
  anioActual: string;
  fechaInicio: Date;
  fechaFinPrevista: Date;
  fechaFinReal: Date | null;
  programa: {
    id: number;
    nombre: string;
    tipo: TipoPrograma;
    programaBaseId: number | null;
    aniosEnProgramaBase: number;
    programaBase: { nombre: string } | null;
  };
}

/** Nombre del programa para mostrar: "Fellowship de X" en fellowships. */
export function nombrePrograma(programa: { nombre: string; tipo: TipoPrograma }): string {
  return programa.tipo === 'FELLOWSHIP' ? `Fellowship de ${programa.nombre}` : programa.nombre;
}

/**
 * Texto del selector de programa del residente.
 * En curso: "Cardiología — R1 en Clínica Médica", "Oncología Clínica — R1".
 * Finalizado: "Clínica Médica (2022–2026)".
 */
export function etiquetaInscripcion(i: InscripcionParaEtiqueta): string {
  const nombre = nombrePrograma(i.programa);
  if (i.estado !== 'ACTIVA') {
    const fin = (i.fechaFinReal ?? i.fechaFinPrevista).getUTCFullYear();
    const baja = i.estado === 'BAJA' ? ', baja' : '';
    return `${nombre} (${i.fechaInicio.getUTCFullYear()}–${fin}${baja})`;
  }
  const anio = etiquetaAnio(i.anioActual, i.programa.tipo);
  const enBase =
    i.programa.programaBase && calcularProgramaResponsable(i.programa, i.anioActual) !== i.programa.id;
  return enBase ? `${nombre} — ${anio} en ${i.programa.programaBase!.nombre}` : `${nombre} — ${anio}`;
}
