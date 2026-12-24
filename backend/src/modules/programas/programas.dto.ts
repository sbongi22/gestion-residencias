import { z } from 'zod';
import { booleanoQuery } from '../../shared/http/dto-comunes';

export const programaDto = z
  .object({
    nombre: z.string().trim().min(2, 'Ingresá el nombre').max(120),
    tipo: z.enum(['RESIDENCIA_BASICA', 'RESIDENCIA_POSTBASICA', 'FELLOWSHIP']),
    duracionAnios: z.coerce.number().int().min(1, 'Mínimo 1 año').max(10, 'Máximo 10 años'),
    tieneJefeResidentes: z.boolean().default(false),
    servicio: z
      .string()
      .trim()
      .max(120)
      .nullish()
      .transform((v) => v || null),
    programaBaseId: z.coerce
      .number()
      .int()
      .positive()
      .nullish()
      .transform((v) => v ?? null),
    aniosEnProgramaBase: z.coerce.number().int().min(1).default(1),
    denominacionConstancia: z
      .string()
      .trim()
      .max(250)
      .nullish()
      .transform((v) => v || null),
    activo: z.boolean().default(true),
  })
  .refine((p) => p.tipo !== 'FELLOWSHIP' || !p.tieneJefeResidentes, {
    path: ['tieneJefeResidentes'],
    message: 'Los fellowships no tienen jefe de residentes',
  })
  .refine((p) => p.tipo !== 'FELLOWSHIP' || p.programaBaseId === null, {
    path: ['programaBaseId'],
    message: 'Los fellowships no cursan años en otro programa',
  })
  .refine((p) => p.programaBaseId === null || p.aniosEnProgramaBase < p.duracionAnios, {
    path: ['aniosEnProgramaBase'],
    message: 'Los años en el programa base tienen que ser menos que la duración',
  });

export const listarProgramasDto = z.object({
  tipo: z.enum(['RESIDENCIA_BASICA', 'RESIDENCIA_POSTBASICA', 'FELLOWSHIP']).optional(),
  activo: booleanoQuery,
  q: z.string().trim().optional(),
});

export type ProgramaDto = z.infer<typeof programaDto>;
export type ListarProgramasDto = z.infer<typeof listarProgramasDto>;
