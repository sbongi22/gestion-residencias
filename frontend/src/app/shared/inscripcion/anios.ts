import type { TipoPrograma } from '../../core/api/modelos';

interface ProgramaAnios {
  tipo: TipoPrograma;
  duracionAnios: number;
  tieneJefeResidentes: boolean;
}

/** Años del programa para los desplegables: [{ valor: '1', etiqueta: 'R1' }, …, { valor: 'JR', … }]. */
export function opcionesDeAnio(p: ProgramaAnios): { valor: string; etiqueta: string }[] {
  const anios = Array.from({ length: p.duracionAnios }, (_, i) => String(i + 1));
  if (p.tieneJefeResidentes) anios.push('JR');
  return anios.map((valor) => ({ valor, etiqueta: etiquetaAnio(valor, p.tipo) }));
}

export function etiquetaAnio(anio: string, tipo: TipoPrograma): string {
  if (anio === 'JR') return 'JR (jefe de residentes)';
  return tipo === 'FELLOWSHIP' ? `${anio}° año` : `R${anio}`;
}

/** Finalización prevista: el día anterior a cumplir los años que le faltan desde el año en que ingresa. */
export function finPrevista(inicio: string, anio: string, duracion: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio)) return '';
  const restantes = anio === 'JR' ? 1 : Math.max(1, duracion - Number(anio) + 1);
  const d = new Date(`${inicio}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + restantes);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

/** Hoy en Buenos Aires como "aaaa-mm-dd" (para los máximos de los input date). */
export function hoyIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(
    new Date(),
  );
}
