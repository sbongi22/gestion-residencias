/** Tratamientos que admite el sistema (salen en la constancia: "el Dr.", "la Lic.", "la Bq."). */
export const TRATAMIENTOS = ['Dr.', 'Dra.', 'Lic.', 'Bq.'] as const;
export type Tratamiento = (typeof TRATAMIENTOS)[number];

/**
 * Tratamiento sugerido según el programa: Bioquímica → Bq.; Enfermería → Lic.; el resto (médicos) →
 * Dr./Dra. según el género.
 */
export function tratamientoSugerido(
  programa: string | null | undefined,
  genero: 'FEMENINO' | 'MASCULINO',
): Tratamiento {
  const p = (programa ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (p.startsWith('bioquimica')) return 'Bq.';
  if (p.startsWith('enfermeria')) return 'Lic.';
  return genero === 'FEMENINO' ? 'Dra.' : 'Dr.';
}

/** Solo residentes y docentes llevan tratamiento; el personal administrativo (solo Admin), ninguno. */
export function llevaTratamiento(roles: readonly string[]): boolean {
  return roles.includes('RESIDENTE') || roles.includes('DOCENTE');
}

/** "Dra. Pérez, Ana" o, sin tratamiento, "Pérez, Ana" (sin espacio de más). */
export function conTratamiento(tratamiento: string | null | undefined, nombre: string): string {
  return tratamiento ? `${tratamiento} ${nombre}` : nombre;
}
