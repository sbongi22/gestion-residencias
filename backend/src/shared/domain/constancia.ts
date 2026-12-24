import type { EstadoInscripcion, FormatoFecha } from '../../generated/prisma/enums';
import { fechaEnLetras, fechaNumerica, numeroConPuntos } from './fechas';

/** Texto por defecto de la plantilla editable de constancias (vive en ConfiguracionInstitucional). */
export const PLANTILLA_CONSTANCIA_POR_DEFECTO = [
  'Se certifica que {tratamientoConArticulo} {apellidos}, {nombres} (D.N.I. {documento}{matricula}) {verbo} {denominacion} en el Hospital Universitario Demo, en el período comprendido entre el {fechaInicio} y el {fechaFin}.',
  'La presente se emite a solicitud de la persona interesada, para ser presentada ante quien corresponda.',
].join('\n\n');

export const VARIABLES_CONSTANCIA = [
  'tratamientoConArticulo',
  'apellidos',
  'nombres',
  'documento',
  'matricula',
  'verbo',
  'denominacion',
  'fechaInicio',
  'fechaFin',
] as const;

export interface DatosConstancia {
  tratamiento: string;
  apellidos: string;
  nombres: string;
  numeroDocumento: string;
  matriculaNacional: string | null;
  denominacion: string;
  estado: EstadoInscripcion;
  fechaInicio: Date;
  fechaFinPrevista: Date;
  fechaFinReal: Date | null;
}

/** "Dr." → "el Dr.", "Dra." → "la Dra.", "Lic." → "el/la Lic." según género. */
export function tratamientoConArticulo(tratamiento: string, genero: 'FEMENINO' | 'MASCULINO'): string {
  return `${genero === 'FEMENINO' ? 'la' : 'el'} ${tratamiento}`;
}

export function verboSegunEstado(estado: EstadoInscripcion): string {
  if (estado === 'ACTIVA') return 'se encuentra llevando a cabo';
  if (estado === 'EGRESADO') return 'llevó a cabo';
  throw new Error('No se emiten constancias de inscripciones dadas de baja');
}

/** Arma el cuerpo de la constancia reemplazando las variables de la plantilla. */
export function renderizarConstancia(
  plantilla: string,
  datos: DatosConstancia & { genero: 'FEMENINO' | 'MASCULINO' },
  formato: FormatoFecha,
): string {
  const formatear = formato === 'LETRAS' ? fechaEnLetras : fechaNumerica;
  const fechaFin = datos.estado === 'EGRESADO' ? datos.fechaFinReal : datos.fechaFinPrevista;
  if (!fechaFin) throw new Error('La inscripción egresada no tiene fecha de finalización real');

  const valores: Record<(typeof VARIABLES_CONSTANCIA)[number], string> = {
    tratamientoConArticulo: tratamientoConArticulo(datos.tratamiento, datos.genero),
    apellidos: datos.apellidos,
    nombres: datos.nombres,
    documento: numeroConPuntos(datos.numeroDocumento),
    matricula: datos.matriculaNacional ? `, M.N. ${numeroConPuntos(datos.matriculaNacional)}` : '',
    verbo: verboSegunEstado(datos.estado),
    denominacion: datos.denominacion,
    fechaInicio: formatear(datos.fechaInicio),
    fechaFin: formatear(fechaFin),
  };

  return plantilla.replace(/\{(\w+)\}/g, (original, nombre: string) =>
    nombre in valores ? valores[nombre as keyof typeof valores] : original,
  );
}

/** Variables de la plantilla que el sistema no conoce (ej. un "{apelido}" mal escrito). */
export function variablesDesconocidas(plantilla: string): string[] {
  const conocidas = new Set<string>(VARIABLES_CONSTANCIA);
  const usadas = [...plantilla.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
  return [...new Set(usadas.filter((v) => !conocidas.has(v)))];
}

/** Datos de ejemplo para la vista previa de la plantilla (no es una persona real). */
export const EJEMPLO_CONSTANCIA: DatosConstancia & { genero: 'FEMENINO' | 'MASCULINO' } = {
  tratamiento: 'Dra.',
  genero: 'FEMENINO',
  apellidos: 'Ejemplo',
  nombres: 'María Laura',
  numeroDocumento: '35123456',
  matriculaNacional: '154321',
  denominacion: 'el Programa de Residencias Médicas del Servicio de Clínica Médica',
  estado: 'ACTIVA',
  fechaInicio: new Date('2024-06-01T00:00:00.000Z'),
  fechaFinPrevista: new Date('2028-05-31T00:00:00.000Z'),
  fechaFinReal: null,
};
