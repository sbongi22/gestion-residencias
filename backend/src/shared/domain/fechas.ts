const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/**
 * Las fechas @db.Date llegan de Prisma como medianoche UTC, por eso se leen
 * siempre con los getters UTC (si no, en Argentina se correrían un día).
 */

/** "1° de septiembre de 2026" (el día 1 se escribe "1°"). */
export function fechaEnLetras(fecha: Date): string {
  const dia = fecha.getUTCDate();
  return `${dia === 1 ? '1°' : dia} de ${MESES[fecha.getUTCMonth()]} de ${fecha.getUTCFullYear()}`;
}

/** "01/09/2026" */
export function fechaNumerica(fecha: Date): string {
  const dd = String(fecha.getUTCDate()).padStart(2, '0');
  const mm = String(fecha.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${fecha.getUTCFullYear()}`;
}

/** "20/11/2026 14:05" en hora de Buenos Aires (para fechas con hora, como un envío o una firma). */
export function fechaHoraBuenosAires(instante: Date): string {
  const partes = new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(instante);
  const v = (t: string) => partes.find((p) => p.type === t)?.value ?? '';
  return `${v('day')}/${v('month')}/${v('year')} ${v('hour')}:${v('minute')}`;
}

/** Crea una fecha sin hora (medianoche UTC) a partir de "aaaa-mm-dd". */
export function fecha(iso: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new Error(`Fecha inválida: ${iso}`);
  return new Date(`${iso}T00:00:00.000Z`);
}

/** Hoy como fecha sin hora, según el día calendario de Buenos Aires. */
export function hoyBuenosAires(ahora = new Date()): Date {
  const iso = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(ahora);
  return fecha(iso);
}

/** "30123456" → "30.123.456" */
export function numeroConPuntos(numero: string): string {
  const soloDigitos = numero.replace(/\D/g, '');
  if (soloDigitos.length !== numero.length || soloDigitos === '') return numero;
  return soloDigitos.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
