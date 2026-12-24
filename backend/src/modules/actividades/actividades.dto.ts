import { z } from 'zod';
import { fechaIsoSchema, paginacion } from '../../shared/http/dto-comunes';

const textoOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => v || null);

/** Programa elegido en el encabezado (si no viene, el que está en curso). */
export const inscripcionQueryDto = z.object({
  inscripcionId: z.coerce.number().int().positive().optional(),
});

/** Alta de una actividad académica. */
export const actividadDto = z.object({
  inscripcionId: z.coerce.number().int().positive().optional(),
  tipoActividadId: z.coerce.number({ error: 'Elegí el tipo de actividad' }).int().positive(),
  tipoAsistenciaId: z.coerce.number({ error: 'Elegí el tipo de asistencia' }).int().positive(),
  fechaEvento: fechaIsoSchema,
  titulo: textoOpcional(300),
  lugar: textoOpcional(200),
  comentarios: textoOpcional(2000),
});
export type ActividadDto = z.infer<typeof actividadDto>;

export const filtroActividadesDto = z.object({
  programaId: z.coerce.number().int().positive().optional(),
  tipoActividadId: z.coerce.number().int().positive().optional(),
  desde: fechaIsoSchema.optional(),
  hasta: fechaIsoSchema.optional(),
  busqueda: z.string().trim().max(100).optional(),
});
export type FiltroActividadesDto = z.infer<typeof filtroActividadesDto>;

export const listadoActividadesDto = filtroActividadesDto.extend(paginacion);

/** Alta o cambio de un tipo de actividad / asistencia del catálogo. */
export const tipoCatalogoDto = z.object({
  nombre: z.string().trim().min(1, 'Escribí el nombre').max(80),
  activo: z.boolean().optional(),
  esPorDefecto: z.boolean().optional(),
});
export type TipoCatalogoDto = z.infer<typeof tipoCatalogoDto>;

export const catalogoParamDto = z.object({
  catalogo: z.enum(['actividad', 'asistencia']),
  id: z.coerce.number().int().positive().optional(),
});
