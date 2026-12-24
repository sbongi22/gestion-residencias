import { z } from 'zod';

export const inscripcionQueryDto = z.object({
  inscripcionId: z.coerce.number().int().positive().optional(),
});

export const cicloQueryDto = z.object({
  cicloId: z.coerce.number().int().positive().optional(),
});

export const fichasProgramaDto = z.object({
  programaId: z.coerce.number().int().positive(),
  cicloId: z.coerce.number().int().positive().optional(),
  estado: z.enum(['PENDIENTE_FIRMA', 'FIRMADA']).optional(),
});

/** Firma de conformidad: el checkbox es obligatorio y el comentario, opcional. */
export const firmaFichaDto = z.object({
  acepto: z.literal(true, { error: 'Tenés que marcar "Leí y acepto los privilegios asignados para mi año"' }),
  comentario: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .nullable()
    .transform((v) => v || null),
});

const nivel = z.string().trim().max(20);

/** Matriz editada por Docencia: secciones → privilegios (con subgrupo opcional) → nivel por año. */
export const matrizDto = z.object({
  secciones: z
    .array(
      z.object({
        titulo: z.string().trim().max(200),
        privilegios: z
          .array(
            z.object({
              texto: z.string().trim().max(1000),
              subgrupo: z
                .string()
                .trim()
                .max(200)
                .nullable()
                .optional()
                .transform((v) => v || null),
              niveles: z.record(z.string(), nivel),
            }),
          )
          .max(300),
      }),
    )
    .max(30),
});
export type MatrizDto = z.infer<typeof matrizDto>;
