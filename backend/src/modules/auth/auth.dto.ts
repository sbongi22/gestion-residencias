import { z } from 'zod';
import { REGLA_PASSWORD } from '../../shared/auth/seguridad';

/** Documento sin puntos ni espacios (acepta que lo escriban con puntos). */
export const documentoSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[.\s]/g, ''))
  .pipe(z.string().min(5, 'Documento inválido').max(20, 'Documento inválido'));

const passwordNueva = z.string().refine(REGLA_PASSWORD.valida, {
  message: `La contraseña debe tener ${REGLA_PASSWORD.descripcion.toLowerCase()}`,
});

export const loginDto = z.object({
  documento: documentoSchema,
  password: z.string().min(1, 'Ingresá la contraseña'),
});

export const recuperarDto = z.object({ documento: documentoSchema });

export const definirPasswordDto = z.object({
  token: z.string().min(20, 'Enlace inválido'),
  password: passwordNueva,
});

export const tokenParamDto = z.object({ token: z.string().min(20, 'Enlace inválido') });

export type LoginDto = z.infer<typeof loginDto>;
export type DefinirPasswordDto = z.infer<typeof definirPasswordDto>;
