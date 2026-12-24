import { z } from 'zod';

/** :id numérico en la URL. */
export const idParamDto = z.object({ id: z.coerce.number().int().positive() });

/** Fecha sin hora "aaaa-mm-dd" → Date a medianoche UTC (igual que las columnas @db.Date). */
export const fechaIsoSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (aaaa-mm-dd)')
  .transform((v) => new Date(`${v}T00:00:00.000Z`))
  .refine((d) => !Number.isNaN(d.getTime()), 'Fecha inválida');

/** Booleano en query string ("true" / "false"). */
export const booleanoQuery = z
  .enum(['true', 'false'])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === 'true'));

export const paginacion = {
  pagina: z.coerce.number().int().min(1).default(1),
  porPagina: z.coerce.number().int().min(1).max(100).default(20),
};
