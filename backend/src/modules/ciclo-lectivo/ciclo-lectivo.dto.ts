import { z } from 'zod';
import { fechaIsoSchema } from '../../shared/http/dto-comunes';

/** Fechas del próximo ciclo (por defecto 1/9 al 31/8; el MSAL puede adelantarlo o atrasarlo). */
export const proximoCicloDto = z
  .object({
    nombre: z.string().trim().min(4, 'Escribí el nombre del ciclo (ej. 2027-2028)').max(30),
    fechaInicio: fechaIsoSchema,
    fechaFin: fechaIsoSchema,
  })
  .refine((d) => d.fechaFin > d.fechaInicio, {
    message: 'La fecha de fin tiene que ser posterior a la de inicio',
    path: ['fechaFin'],
  });
export type ProximoCicloDto = z.infer<typeof proximoCicloDto>;
