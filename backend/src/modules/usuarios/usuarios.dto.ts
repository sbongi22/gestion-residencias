import { z } from 'zod';
import { llevaTratamiento, TRATAMIENTOS } from '../../shared/domain/tratamiento';
import { hoyBuenosAires } from '../../shared/domain/fechas';
import { cuilValido, formatearCuil } from '../../shared/domain/documentos';
import { booleanoQuery, fechaIsoSchema, paginacion } from '../../shared/http/dto-comunes';

/** Campo numérico opcional: acepta puntos y espacios, vacío = null. */
const numeroOpcional = (mensaje: string) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/[.\s]/g, ''))
    .pipe(z.string().regex(/^\d{0,10}$/, mensaje))
    .nullish()
    .transform((v) => v || null);

const ROLES = ['ADMIN', 'DOCENTE', 'RESIDENTE'] as const;

const texto = (max: number, mensaje: string) => z.string().trim().min(1, mensaje).max(max);
const opcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));

const datosPersona = z.object({
  tipoDocumento: z.enum(['DNI', 'PASAPORTE', 'OTRO']),
  numeroDocumento: z
    .string()
    .trim()
    .transform((v) => v.replace(/[.\s-]/g, '').toUpperCase())
    .pipe(z.string().regex(/^[0-9A-Z]{5,20}$/, 'Número de documento inválido')),
  apellidos: texto(80, 'Ingresá los apellidos'),
  nombres: texto(80, 'Ingresá los nombres'),
  genero: z.enum(['FEMENINO', 'MASCULINO']),
  /** Vacío para el personal administrativo (solo rol Admin). */
  tratamiento: z.enum([...TRATAMIENTOS, '']).default(''),
  matriculaNacional: z
    .string()
    .trim()
    .transform((v) => v.replace(/[.\s]/g, ''))
    .pipe(z.string().regex(/^\d{1,10}$/, 'La matrícula solo lleva números'))
    .nullish()
    .or(z.literal('').transform(() => null))
    .transform((v) => v ?? null),
  numeroProfesional: numeroOpcional('El número de profesional solo lleva números'),
  cuil: z
    .string()
    .trim()
    .nullish()
    .transform((v) => v || null)
    .refine((v) => v === null || cuilValido(v), 'CUIL inválido (revisá los números)')
    .transform((v) => (v === null ? null : formatearCuil(v))),
  fechaNacimiento: fechaIsoSchema.refine(
    (d) => d < hoyBuenosAires(),
    'La fecha de nacimiento no puede ser futura',
  ),
  nacionalidad: texto(60, 'Ingresá la nacionalidad'),
  email: z.string().trim().toLowerCase().email('Email inválido'),
  telefono: opcional(30),
  roles: z.array(z.enum(ROLES)).min(1, 'Elegí al menos un rol'),
  rolPrincipal: z.enum(ROLES),
  /**
   * Programas donde es docente (solo con rol Docente). Es el único lugar donde se asignan.
   * En la modificación, si no se envía, quedan como estaban.
   */
  programasDocente: z.array(z.coerce.number().int().positive()).max(60).optional(),
});

/** Programa que empieza a cursar (se carga junto con el alta del residente). */
export const inscripcionInicialDto = z
  .object({
    programaId: z.coerce.number().int().positive('Elegí el programa'),
    anioActual: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^(\d{1,2}|JR)$/, 'Año inválido'),
    fechaInicio: fechaIsoSchema,
    fechaFinPrevista: fechaIsoSchema,
  })
  .refine((i) => i.fechaFinPrevista > i.fechaInicio, {
    path: ['fechaFinPrevista'],
    message: 'La finalización prevista tiene que ser posterior al inicio',
  });

type Persona = z.infer<typeof datosPersona>;

function reglasPersona<T extends z.ZodType<Persona>>(esquema: T) {
  return esquema
    .refine((u) => u.tipoDocumento !== 'DNI' || /^\d{6,9}$/.test(u.numeroDocumento), {
      path: ['numeroDocumento'],
      message: 'El DNI lleva entre 6 y 9 números',
    })
    .refine((u) => u.roles.includes(u.rolPrincipal), {
      path: ['rolPrincipal'],
      message: 'El rol principal tiene que estar entre los roles elegidos',
    })
    .refine((u) => !llevaTratamiento(u.roles) || u.tratamiento !== '', {
      path: ['tratamiento'],
      message: 'Elegí el tratamiento: Dr., Dra., Lic. o Bq.',
    });
}

/** Sin rol Docente no queda en ningún programa como docente; sin rol Residente ni Docente, sin tratamiento. */
function normalizarRoles<
  T extends { roles: Persona['roles']; programasDocente?: number[]; tratamiento: string },
>(u: T): T {
  const roles = [...new Set(u.roles)];
  const programasDocente = !roles.includes('DOCENTE')
    ? []
    : u.programasDocente && [...new Set(u.programasDocente)];
  return { ...u, roles, programasDocente, tratamiento: llevaTratamiento(roles) ? u.tratamiento : '' };
}

/** Modificación de datos, roles y programas como docente (el programa que cursa se gestiona desde el detalle). */
export const usuarioDto = reglasPersona(datosPersona).transform(normalizarRoles);

/** Alta: los residentes y fellows se crean con el programa que van a cursar. */
export const crearUsuarioDto = reglasPersona(
  datosPersona.extend({ inscripcion: inscripcionInicialDto.nullish() }),
)
  .refine((u) => !u.roles.includes('RESIDENTE') || !!u.inscripcion, {
    path: ['inscripcion'],
    message: 'Elegí el programa que va a cursar',
  })
  .refine((u) => u.roles.includes('RESIDENTE') || !u.inscripcion, {
    path: ['inscripcion'],
    message: 'Solo se asigna un programa a usuarios con rol Residente',
  })
  .transform(({ inscripcion, ...u }) => ({
    persona: normalizarRoles(u),
    inscripcion: inscripcion ?? null,
  }));

export const listarUsuariosDto = z.object({
  q: z.string().trim().optional(),
  rol: z.enum(ROLES).optional(),
  programaId: z.coerce.number().int().positive().optional(),
  activo: booleanoQuery,
  ...paginacion,
});

export const cambiarActivoDto = z.object({ activo: z.boolean() });

export type UsuarioDto = z.infer<typeof usuarioDto>;
export type CrearUsuarioDto = z.infer<typeof crearUsuarioDto>;
export type InscripcionInicialDto = z.infer<typeof inscripcionInicialDto>;
export type ListarUsuariosDto = z.infer<typeof listarUsuariosDto>;
