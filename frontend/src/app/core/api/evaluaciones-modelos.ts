/** Tipos de la API de evaluaciones de desempeño (Fase 3). */

export type EstadoEvaluacion = 'NO_CARGADA' | 'DOCENTE_CARGO_EVALUACION' | 'EVALUACION_CERRADA';
export type AlcanceTurno = 'RESIDENCIAS' | 'FELLOWSHIPS';

export const ETIQUETA_ESTADO_EVALUACION: Record<EstadoEvaluacion, string> = {
  NO_CARGADA: 'No cargada',
  DOCENTE_CARGO_EVALUACION: 'Docente cargó evaluación',
  EVALUACION_CERRADA: 'Evaluación cerrada',
};

export const CLASE_ESTADO_EVALUACION: Record<EstadoEvaluacion, string> = {
  NO_CARGADA: 'estado-inactivo',
  DOCENTE_CARGO_EVALUACION: 'estado-pendiente',
  EVALUACION_CERRADA: 'estado-ok',
};

export const ETIQUETA_ALCANCE: Record<AlcanceTurno, string> = {
  RESIDENCIAS: 'Residencias (básicas y postbásicas)',
  FELLOWSHIPS: 'Fellowships',
};

/** Turno fijo: se abre el día 1 de su mes y no se cierra nunca. */
export interface Turno {
  id: number;
  mes: number;
  nombre: string;
  anioAcademico: number;
  alcance: AlcanceTurno;
  fechaInicio: string;
  /** Admin: cuándo lo abrió Docencia. */
  creadoEn?: string;
  cantidadEvaluaciones?: number;
  /** Docente: cuántas le faltan enviar en este turno. */
  pendientes?: number;
}

export interface TurnosDocente {
  turnos: Turno[];
  totalPendientes: number;
  turnoMasViejoPendiente: Turno | null;
}

export interface Opcion {
  id: number;
  letra: string;
  descripcion: string;
  puntos: number;
}

export interface Criterio {
  id: number;
  numero: string;
  titulo: string;
  descripcion: string;
  tipo: 'ESCALA' | 'REALIZADO';
  orden: number;
  opciones: Opcion[];
}

export interface CriterioRespondido extends Omit<Criterio, 'orden'> {
  opcionId: number | null;
  opcionElegida: Opcion | null;
  realizado: boolean | null;
}

export interface ResidenteEvaluado {
  id: number;
  apellidos: string;
  nombres: string;
  numeroDocumento: string;
}

export interface FilaEvaluacion {
  id: number;
  turno: { id: number; nombre: string };
  residente: ResidenteEvaluado;
  programa: string;
  programaResponsable: string;
  anioCursado: string;
  anio: string;
  estado: EstadoEvaluacion;
  etiquetaEstado: string;
  puntajeTotal: number | null;
  conformidad: boolean;
  evaluador: string | null;
  fechaEnvio: string | null;
  fechaConformidad: string | null;
  /** Solo en el listado de Docencia: cuándo se imprimió para el legajo. */
  fechaImpresion?: string | null;
}

export interface DetalleEvaluacion extends FilaEvaluacion {
  numero: number;
  inscripcionId: number;
  etiquetaInscripcion: string;
  plantilla: { id: number; nombre: string; version: string };
  puntajeMaximo: number;
  criterios: CriterioRespondido[];
  fortalezas: string | null;
  debilidades: string | null;
  planMejoras: string | null;
  observacionResidente: string | null;
  reaperturas: { motivo: string; fecha: string; habilitadaPor: string }[];
}

/** Fila del listado del docente por turno (puede no tener evaluación todavía). */
export interface FilaTurnoDocente {
  inscripcionId: number;
  evaluacionId: number | null;
  residente: ResidenteEvaluado;
  programa: string;
  anio: string;
  estado: EstadoEvaluacion;
  etiquetaEstado: string;
  puntajeTotal: number | null;
  conformidad: boolean;
  evaluador: string | null;
  puedeEditar: boolean;
  /** Turno anterior que hay que cargar antes (se cargan de la más vieja a la más nueva). */
  bloqueadaPor: string | null;
}

export interface FormularioEvaluacion {
  turno: Turno;
  residente: ResidenteEvaluado;
  programa: string;
  anio: string;
  editable: boolean;
  bloqueadaPor: string | null;
  evaluacion: DetalleEvaluacion | null;
  plantilla: { id: number; nombre: string; version: string };
  criterios: Criterio[];
}

export interface RespuestaCriterio {
  criterioId: number;
  opcionId?: number | null;
  realizado?: boolean | null;
}

export interface DatosEvaluacion {
  periodoId: number;
  inscripcionId: number;
  respuestas: RespuestaCriterio[];
  fortalezas: string | null;
  debilidades: string | null;
  planMejoras: string | null;
  enviar: boolean;
}

export interface PaginaEvaluaciones {
  total: number;
  pagina: number;
  porPagina: number;
  evaluaciones: FilaEvaluacion[];
}

export interface PlantillaEvaluacionResumen {
  id: number;
  nombre: string;
  version: string;
  activa: boolean;
  cantidadEvaluaciones: number;
}

/** Turno fijo que Docencia todavía puede abrir. */
export interface TurnoDisponible {
  alcance: 'RESIDENCIAS' | 'FELLOWSHIPS';
  mes: number;
  anioAcademico: number;
  nombre: string;
}
