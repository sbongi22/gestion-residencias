import type { Rol } from '../sesion/rol';

/** Tipos de las respuestas de la API (fechas como texto ISO). */

export type TipoPrograma = 'RESIDENCIA_BASICA' | 'RESIDENCIA_POSTBASICA' | 'FELLOWSHIP';
export type EstadoInscripcion = 'ACTIVA' | 'EGRESADO' | 'BAJA';
export type EstadoCuenta = 'ACTIVA' | 'PENDIENTE_ACTIVACION' | 'DESACTIVADA';

export interface Pagina<T> {
  items: T[];
  total: number;
  pagina: number;
  porPagina: number;
}

export interface Perfil {
  id: number;
  apellidos: string;
  nombres: string;
  tratamiento: string;
  email: string;
  roles: Rol[];
  rolPrincipal: Rol;
  /** Perfil con el que entra: el último que eligió. */
  rolInicial: Rol;
  programas: { inscripcionId: number; etiqueta: string; activa: boolean }[];
}

export type Pendientes = Record<string, number>;

export interface UsuarioListado {
  id: number;
  tipoDocumento: 'DNI' | 'PASAPORTE' | 'OTRO';
  numeroDocumento: string;
  apellidos: string;
  nombres: string;
  email: string;
  activo: boolean;
  activadoEn: string | null;
  roles: { rol: Rol; esPrincipal: boolean }[];
  estadoCuenta: EstadoCuenta;
  /** Programa que cursa, o los que enseña si es docente (solo en el listado). */
  especialidad?: string | null;
}

export interface UsuarioDetalle extends UsuarioListado {
  genero: 'FEMENINO' | 'MASCULINO';
  tratamiento: string;
  matriculaNacional: string | null;
  numeroProfesional: string | null;
  cuil: string | null;
  fechaNacimiento: string;
  nacionalidad: string;
  telefono: string | null;
  ultimoAcceso: string | null;
  creadoEn: string;
  programasComoDocente: { id: number; nombre: string; tipo: TipoPrograma }[];
  trayectoria: {
    inscripcionId: number;
    etiqueta: string;
    programa: string;
    tipo: TipoPrograma;
    estado: EstadoInscripcion;
    anioActual: string;
    cohorte: number;
    fechaInicio: string;
    fechaFinPrevista: string;
    fechaFinReal: string | null;
    motivoBaja: string | null;
    proximoJR: boolean;
    puedeSerProximoJR: boolean;
  }[];
}

export interface UsuarioFormulario {
  tipoDocumento: 'DNI' | 'PASAPORTE' | 'OTRO';
  numeroDocumento: string;
  apellidos: string;
  nombres: string;
  genero: 'FEMENINO' | 'MASCULINO';
  tratamiento: string;
  matriculaNacional: string | null;
  numeroProfesional: string | null;
  cuil: string | null;
  fechaNacimiento: string;
  nacionalidad: string;
  email: string;
  telefono: string | null;
  roles: Rol[];
  rolPrincipal: Rol;
  /** Programas donde es docente (solo con rol Docente). */
  programasDocente?: number[];
  /** Solo en el alta de residentes: programa que empieza a cursar. */
  inscripcion?: DatosInscripcion | null;
}

/** Programa, año y fechas de una inscripción (formulario de alta y "Nuevo programa"). */
export interface DatosInscripcion {
  programaId: number | null;
  anioActual: string;
  fechaInicio: string;
  fechaFinPrevista: string;
}

export interface DocenteResumen {
  id: number;
  apellidos: string;
  nombres: string;
  tratamiento: string;
}

export interface Programa {
  id: number;
  nombre: string;
  tipo: TipoPrograma;
  duracionAnios: number;
  tieneJefeResidentes: boolean;
  servicio: string | null;
  programaBaseId: number | null;
  aniosEnProgramaBase: number;
  denominacionConstancia: string;
  plantillaRegistroId: number | null;
  activo: boolean;
  programaBase: { id: number; nombre: string } | null;
  plantillaRegistro: { id: number; nombre: string } | null;
  docentes: DocenteResumen[];
  inscripcionesActivas: number;
}

export type ProgramaFormulario = Omit<
  Programa,
  | 'id'
  | 'programaBase'
  | 'plantillaRegistro'
  | 'plantillaRegistroId'
  | 'docentes'
  | 'inscripcionesActivas'
  | 'denominacionConstancia'
> & { denominacionConstancia: string | null };

export interface Inscripcion {
  id: number;
  cohorte: number;
  estado: EstadoInscripcion;
  anioActual: string;
  fechaInicio: string;
  fechaFinPrevista: string;
  fechaFinReal: string | null;
  motivoBaja: string | null;
  etiqueta: string;
  cicloIngreso: { id: number; nombre: string } | null;
  residente: { id: number; numeroDocumento: string; apellidos: string; nombres: string };
  programa: {
    id: number;
    nombre: string;
    tipo: TipoPrograma;
    duracionAnios: number;
    tieneJefeResidentes: boolean;
  };
}

export interface PlantillaResumen {
  id: number;
  nombre: string;
  esGeneral: boolean;
}

export interface Ciclo {
  id: number;
  nombre: string;
  estado: 'EN_PREPARACION' | 'ACTIVO' | 'CERRADO';
  fechaInicio: string;
  fechaFin: string;
}

export const ETIQUETA_TIPO: Record<TipoPrograma, string> = {
  RESIDENCIA_BASICA: 'Residencia básica',
  RESIDENCIA_POSTBASICA: 'Residencia postbásica',
  FELLOWSHIP: 'Fellowship',
};

export const ETIQUETA_ESTADO_INSCRIPCION: Record<EstadoInscripcion, string> = {
  ACTIVA: 'Activa',
  EGRESADO: 'Egresado',
  BAJA: 'Baja',
};

export const ETIQUETA_ESTADO_CUENTA: Record<EstadoCuenta, string> = {
  ACTIVA: 'Activa',
  PENDIENTE_ACTIVACION: 'Pendiente de activación',
  DESACTIVADA: 'Desactivada',
};

// ---------------------------------------------------------------- Importación CSV

export interface FilaImportacion {
  linea: number;
  estado: 'LISTA' | 'ERROR' | 'EXISTENTE';
  apellidos: string | null;
  nombres: string | null;
  documento: string | null;
  email: string | null;
  especialidad: string;
  cargo: string;
  programa: { id: number; nombre: string; tipo: TipoPrograma } | null;
  etiquetaAnio: string | null;
  fechaInicio: string | null;
  fechaFinPrevista: string | null;
  errores: string[];
  advertencias: string[];
}

export interface EspecialidadPendiente {
  clave: string;
  texto: string;
  filas: number;
  motivo: 'NO_ENCONTRADA' | 'AMBIGUA';
  candidatos: { id: number; nombre: string; tipo: TipoPrograma }[];
}

export interface AnalisisImportacion {
  ciclo: string | null;
  erroresGenerales: string[];
  especialidadesPendientes: EspecialidadPendiente[];
  filas: FilaImportacion[];
  resumen: { total: number; listas: number; conError: number; existentes: number };
}

// ---------------------------------------------------------------- Avisos

export type TipoAviso =
  | 'ACTIVACION'
  | 'EVALUACIONES'
  | 'PRIVILEGIOS'
  | 'DOCENTE_EVALUACIONES'
  | 'DOCENTE_REGISTROS'
  | 'DOCENTE_PRIVILEGIOS';

export interface ResumenAviso {
  tipo: TipoAviso;
  titulo: string;
  destinatarios: 'RESIDENTES' | 'DOCENTES';
  cantidad: number;
}

export interface DestinatarioAviso {
  usuarioId: number;
  apellidos: string;
  nombres: string;
  email: string;
  especialidad: string | null;
  pendiente: string;
  ultimoAviso: string | null;
  avisadoHoy: boolean;
}

export interface AvisoEnviado {
  id: number;
  tipo: TipoAviso;
  fecha: string;
  detalle: string | null;
  usuario: { id: number; apellidos: string; nombres: string };
  enviadoPor: { apellidos: string; nombres: string };
}
