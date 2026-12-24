import { z } from 'zod';
import { fechaIsoSchema, paginacion } from '../../shared/http/dto-comunes';

const estado = z.enum(['PENDIENTE', 'VALIDADO']);
const valor = z.union([z.string().max(2000), z.number(), z.boolean(), z.null()]);

export const registroDto = z.object({
  inscripcionId: z.coerce.number().int().positive().optional(),
  fechaDesde: fechaIsoSchema,
  fechaHasta: fechaIsoSchema.nullish().transform((v) => v ?? null),
  /** { [campoId]: valor } */
  valores: z.record(z.string().regex(/^\d+$/), valor),
});
export type RegistroDto = z.infer<typeof registroDto>;

export const listarPropiosDto = z.object({
  inscripcionId: z.coerce.number().int().positive().optional(),
  estado: estado.optional(),
});

export const estadoQueryDto = z.object({ estado: estado.optional() });

export const validarVariosDto = z.object({
  ids: z.array(z.number().int().positive()).min(1, 'Elegí al menos un registro').max(200),
});

export const filtroListadoDto = z
  .object({
    programaId: z.coerce.number().int().positive().optional(),
    residenteId: z.coerce.number().int().positive().optional(),
    buscar: z
      .string()
      .trim()
      .max(60)
      .optional()
      .transform((v) => v || undefined),
    estado: estado.optional(),
    desde: fechaIsoSchema.optional(),
    hasta: fechaIsoSchema.optional(),
  })
  .refine((f) => !f.desde || !f.hasta || f.desde <= f.hasta, {
    message: '"Desde" no puede ser posterior a "hasta"',
    path: ['hasta'],
  });
export type FiltroListadoDto = z.infer<typeof filtroListadoDto>;

export const listadoDto = z.intersection(filtroListadoDto, z.object(paginacion));

export const impresionDto = z.intersection(
  filtroListadoDto,
  z.object({
    unoPorPagina: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    incluirSensibles: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    formato: z.enum(['pdf', 'csv']).default('pdf'),
  }),
);

// ------------------------------------------------------------------ Editor de plantillas

const clave = z
  .string()
  .trim()
  .regex(
    /^[a-z][a-z0-9_]{0,59}$/,
    'La clave va en minúsculas, sin espacios ni acentos (ej. tipo_procedimiento)',
  );

export const campoPlantillaDto = z.object({
  id: z.number().int().positive().optional(),
  clave,
  etiqueta: z.string().trim().min(1, 'El campo necesita una etiqueta').max(150),
  tipo: z.enum(['NUMERO', 'TEXTO', 'TEXTO_LARGO', 'DESPLEGABLE', 'SI_NO']),
  obligatorio: z.boolean().default(false),
  sensible: z.boolean().default(false),
  esProcedimiento: z.boolean().default(true),
  ayuda: z
    .string()
    .trim()
    .max(500)
    .nullish()
    .transform((v) => v || null),
  opciones: z.array(z.string().trim().min(1).max(150)).max(100).default([]),
  activo: z.boolean().default(true),
  condicionClave: z
    .string()
    .nullish()
    .transform((v) => v || null),
  condicionValores: z.array(z.string()).default([]),
});
export type CampoPlantillaDto = z.infer<typeof campoPlantillaDto>;

export const plantillaDto = z.object({
  nombre: z.string().trim().min(2).max(100),
  descripcion: z
    .string()
    .trim()
    .max(300)
    .nullish()
    .transform((v) => v || null),
  secciones: z
    .array(
      z.object({
        id: z.number().int().positive().optional(),
        titulo: z.string().trim().min(1, 'La sección necesita un título').max(150),
        campos: z.array(campoPlantillaDto).max(150),
      }),
    )
    .max(30)
    .optional(),
});
export type PlantillaDto = z.infer<typeof plantillaDto>;

export const duplicarDto = z.object({ nombre: z.string().trim().min(2).max(100) });

export const programasPlantillaDto = z.object({
  programaIds: z.array(z.number().int().positive()).max(200),
});
