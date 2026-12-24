import { z } from 'zod';
import { fechaIsoSchema, paginacion } from '../../shared/http/dto-comunes';

const anioSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^(\d{1,2}|JR)$/, 'Año inválido');

export const crearInscripcionDto = z
  .object({
    residenteId: z.coerce.number().int().positive(),
    programaId: z.coerce.number().int().positive(),
    anioActual: anioSchema,
    fechaInicio: fechaIsoSchema,
    fechaFinPrevista: fechaIsoSchema,
    cohorte: z.coerce.number().int().min(1990).max(2100).optional(),
    cicloIngresoId: z.coerce.number().int().positive().nullish(),
  })
  .refine((i) => i.fechaFinPrevista > i.fechaInicio, {
    path: ['fechaFinPrevista'],
    message: 'La finalización prevista tiene que ser posterior al inicio',
  });

export const egresarDto = z.object({ fechaFinReal: fechaIsoSchema });

/** Egreso de varios residentes juntos (misma fecha). */
export const egresoMasivoDto = z.object({
  inscripcionIds: z.array(z.coerce.number().int().positive()).min(1, 'Elegí al menos un residente').max(500),
  fechaFinReal: fechaIsoSchema,
});

export const proximoJrDto = z.object({ proximoJR: z.boolean() });

export const bajaDto = z.object({
  fecha: fechaIsoSchema,
  motivo: z.string().trim().min(5, 'Indicá el motivo de la baja').max(500),
});

export const listarInscripcionesDto = z.object({
  programaId: z.coerce.number().int().positive().optional(),
  estado: z.enum(['ACTIVA', 'EGRESADO', 'BAJA']).optional(),
  q: z.string().trim().optional(),
  ...paginacion,
});

export type CrearInscripcionDto = z.infer<typeof crearInscripcionDto>;
export type ListarInscripcionesDto = z.infer<typeof listarInscripcionesDto>;
