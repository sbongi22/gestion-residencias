import { z } from 'zod';
import { paginacion } from '../../shared/http/dto-comunes';

export const emitirConstanciaDto = z.object({
  inscripcionId: z.coerce.number({ error: 'Elegí el programa' }).int().positive(),
});

export const listadoConstanciasDto = z.object({
  busqueda: z.string().trim().max(100).optional(),
  ...paginacion,
});

export const busquedaInscripcionesDto = z.object({
  busqueda: z.string().trim().min(2, 'Escribí al menos 2 caracteres').max(100),
});

/** Datos de la constancia que edita Docencia (los logos quedan fijos). */
export const configuracionDto = z.object({
  nombreJefeDocencia: z.string().trim().min(1, 'Escribí el nombre del jefe/a').max(120),
  cargoJefeDocencia: z.string().trim().min(1, 'Escribí el cargo').max(120),
  ciudadEmision: z.string().trim().min(1, 'Escribí la ciudad').max(60),
  piePaginaTexto: z.string().trim().min(1, 'Escribí los datos de contacto').max(400),
  formatoFechaConstancia: z.enum(['LETRAS', 'NUMERICO']),
  plantillaConstancia: z.string().trim().min(20, 'La plantilla es demasiado corta').max(4000),
});
export type ConfiguracionDto = z.infer<typeof configuracionDto>;

/** Imagen de la firma como data URL (PNG o JPG, hasta 500 KB). */
export const firmaDto = z.object({
  imagen: z
    .string()
    .regex(/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/, 'La firma tiene que ser PNG o JPG'),
});
