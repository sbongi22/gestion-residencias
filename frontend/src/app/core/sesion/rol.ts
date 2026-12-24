export type Rol = 'ADMIN' | 'DOCENTE' | 'RESIDENTE';

export const ETIQUETA_ROL: Record<Rol, string> = {
  ADMIN: 'Admin',
  DOCENTE: 'Docente',
  RESIDENTE: 'Residente',
};

/** Una inscripción del residente, tal como se muestra en el selector de programa del encabezado. */
export interface ProgramaSesion {
  inscripcionId: number;
  /** Ej. "Cardiología — R1 en Clínica Médica" o "Clínica Médica (2022–2026)". */
  etiqueta: string;
  /** true = inscripción en curso; false = programa finalizado (solo lectura). */
  activa: boolean;
}

export interface UsuarioSesion {
  id: number;
  apellidos: string;
  nombres: string;
  tratamiento: string;
  roles: Rol[];
  rolPrincipal: Rol;
  /** Perfil con el que arranca la sesión (el último que eligió); si falta, el principal. */
  rolInicial?: Rol;
  /** Programas del residente: el activo primero y después los anteriores. */
  programas?: ProgramaSesion[];
}
