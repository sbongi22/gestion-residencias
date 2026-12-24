import { z } from 'zod';
import { paginacion } from '../../shared/http/dto-comunes';

const textoLibre = z
  .string()
  .trim()
  .max(4000)
  .nullish()
  .transform((v) => v || null);

const id = z.coerce.number().int().positive();
const estado = z.enum(['NO_CARGADA', 'DOCENTE_CARGO_EVALUACION', 'EVALUACION_CERRADA']);

export const turnoQueryDto = z.object({ periodoId: id });
export const formularioQueryDto = z.object({ periodoId: id, inscripcionId: id });

/** Guardar borrador o enviar (enviar = true exige todos los criterios). */
export const guardarEvaluacionDto = z.object({
  periodoId: id,
  inscripcionId: id,
  respuestas: z
    .array(
      z.object({
        criterioId: id,
        opcionId: z.number().int().positive().nullish(),
        realizado: z.boolean().nullish(),
      }),
    )
    .max(50),
  fortalezas: textoLibre,
  debilidades: textoLibre,
  planMejoras: textoLibre,
  enviar: z.boolean().default(false),
});
export type GuardarEvaluacionDto = z.infer<typeof guardarEvaluacionDto>;

export const misEvaluacionesDto = z.object({ inscripcionId: id.optional() });

export const conformidadDto = z.object({
  observacion: z
    .string()
    .trim()
    .min(1, 'Escribí tu observación: es obligatoria para dar conformidad')
    .max(4000),
});

export const reaperturaDto = z.object({
  motivo: z.string().trim().min(5, 'Indicá el motivo (mínimo 5 caracteres)').max(1000),
});

export const filtroEvaluacionesDto = z.object({
  periodoId: id.optional(),
  programaId: id.optional(),
  estado: estado.optional(),
  /** NO: cerradas que faltan imprimir para el legajo; SI: ya impresas. */
  impresion: z.enum(['SI', 'NO']).optional(),
  buscar: z
    .string()
    .trim()
    .max(60)
    .optional()
    .transform((v) => v || undefined),
});
export type FiltroEvaluacionesDto = z.infer<typeof filtroEvaluacionesDto>;

export const listadoEvaluacionesDto = z.intersection(filtroEvaluacionesDto, z.object(paginacion));

/** Abrir un turno fijo (el mes tiene que ser uno de los de su tipo de programa). */
export const abrirTurnoDto = z.object({
  alcance: z.enum(['RESIDENCIAS', 'FELLOWSHIPS']),
  mes: z.coerce.number().int().min(1).max(12),
  anioAcademico: z.coerce.number().int().min(2000).max(2100),
});
export type AbrirTurnoDto = z.infer<typeof abrirTurnoDto>;
