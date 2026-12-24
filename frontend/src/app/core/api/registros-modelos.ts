/** Tipos de la API de registros de procedimientos (Fase 2). */

export type EstadoRegistro = 'PENDIENTE' | 'VALIDADO';
export type TipoCampo = 'NUMERO' | 'TEXTO' | 'TEXTO_LARGO' | 'DESPLEGABLE' | 'SI_NO';

export const ETIQUETA_ESTADO: Record<EstadoRegistro, string> = {
  PENDIENTE: 'A validar por docente',
  VALIDADO: 'Validado',
};

export const CLASE_ESTADO: Record<EstadoRegistro, string> = {
  PENDIENTE: 'estado-pendiente',
  VALIDADO: 'estado-ok',
};

export const ETIQUETA_TIPO_CAMPO: Record<TipoCampo, string> = {
  NUMERO: 'Número (cantidad)',
  TEXTO: 'Texto',
  TEXTO_LARGO: 'Texto largo',
  DESPLEGABLE: 'Desplegable',
  SI_NO: 'Sí / No',
};

/** Campo tal como lo dibuja el formulario dinámico. */
export interface CampoFormulario {
  id: number;
  clave: string;
  etiqueta: string;
  tipo: TipoCampo;
  obligatorio: boolean;
  sensible: boolean;
  esProcedimiento: boolean;
  ayuda: string | null;
  opciones: string[];
  condicionCampoId: number | null;
  condicionValores: string[];
}

export interface PlantillaFormulario {
  id: number;
  nombre: string;
  secciones: { id: number; titulo: string; campos: CampoFormulario[] }[];
}

export interface InscripcionRegistros {
  id: number;
  etiqueta: string;
  soloLectura: boolean;
  fechaInicio: string;
  fechaFin: string;
}

export interface FilaRegistro {
  id: number;
  numero: number;
  fechaDesde: string;
  fechaHasta: string | null;
  estado: EstadoRegistro;
  anioCursado: string;
  programaResponsable: string;
  plantilla: string;
  editable: boolean;
}

export interface DatoRegistro {
  campoId: number;
  clave: string;
  etiqueta: string;
  valor: string;
  sensible: boolean;
  seccion: string;
}

export interface ResidenteBasico {
  id: number;
  apellidos: string;
  nombres: string;
  numeroDocumento: string;
}

export interface DetalleRegistro extends FilaRegistro {
  residente: ResidenteBasico;
  servicio: string;
  fechaValidacion: string | null;
  validadoPor: string | null;
  datos: DatoRegistro[];
}

export interface DetallePropio extends DetalleRegistro {
  valores: Record<string, string>;
  plantillaFormulario: PlantillaFormulario;
}

export interface DatosRegistroNuevo {
  inscripcionId?: number;
  fechaDesde: string;
  fechaHasta: string | null;
  valores: Record<string, string>;
}

export interface ErrorCampoRegistro {
  campoId: number | null;
  mensaje: string;
}

// ------------------------------------------------------------------ Docente

export interface FilaBandeja {
  residenteId: number;
  numeroDocumento: string;
  apellidos: string;
  nombres: string;
  /** Registros "a validar por docente". */
  faltaValidar: number;
}

// ------------------------------------------------------------------ Admin

export interface ProgramaDePlantilla {
  id: number;
  nombre: string;
  tipo: string;
}

export interface ResumenPlantilla {
  id: number;
  nombre: string;
  descripcion: string | null;
  esGeneral: boolean;
  activa: boolean;
  cantidadCampos: number;
  cantidadRegistros: number;
  programas: ProgramaDePlantilla[];
}

export interface CampoEditor {
  id?: number;
  clave: string;
  etiqueta: string;
  tipo: TipoCampo;
  obligatorio: boolean;
  sensible: boolean;
  esProcedimiento: boolean;
  ayuda: string | null;
  opciones: string[];
  activo: boolean;
  condicionClave: string | null;
  condicionValores: string[];
  tieneValores?: boolean;
}

export interface SeccionEditor {
  id?: number;
  titulo: string;
  activa?: boolean;
  campos: CampoEditor[];
}

export interface PlantillaEditor {
  id: number;
  nombre: string;
  descripcion: string | null;
  esGeneral: boolean;
  cantidadRegistros: number;
  programas: ProgramaDePlantilla[];
  secciones: SeccionEditor[];
}

export interface PaginaRegistros {
  total: number;
  pagina: number;
  porPagina: number;
  registros: (FilaRegistro & { residente: ResidenteBasico })[];
}
