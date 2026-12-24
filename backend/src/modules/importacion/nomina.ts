/**
 * Interpretación de la nómina de residentes de Docencia, columna por columna.
 * Funciones puras: no tocan la base (la coincidencia de especialidades y los DNI
 * existentes se resuelven en el service).
 */
import { cuilCorrespondeADni, cuilValido, formatearCuil, soloDigitos } from '../../shared/domain/documentos';

export type Columna =
  | 'especialidad'
  | 'cargo'
  | 'apellidosYNombres'
  | 'dni'
  | 'mn'
  | 'pf'
  | 'cuil'
  | 'fechaNacimiento'
  | 'email'
  | 'telefono'
  | 'genero';

/** Nombres aceptados para cada columna, ya normalizados (sin tildes, en mayúsculas). */
const ALIAS: Record<Columna, string[]> = {
  especialidad: ['ESPECIALIDAD', 'PROGRAMA', 'RESIDENCIA'],
  cargo: ['CARGO', 'ANO', 'ANIO'],
  apellidosYNombres: ['APELLIDOS Y NOMBRES', 'APELLIDO Y NOMBRE', 'APELLIDOS Y NOMBRE', 'APELLIDO Y NOMBRES'],
  dni: ['DNI', 'DOCUMENTO', 'NRO DE DOCUMENTO'],
  mn: ['MN', 'M N', 'MATRICULA NACIONAL'],
  pf: ['PF', 'P F', 'NRO PROFESIONAL', 'NUMERO DE PROFESIONAL', 'N PROFESIONAL'],
  cuil: ['CUIL', 'CUIT'],
  fechaNacimiento: ['FECHA DE NACIMIENTO', 'FECHA NACIMIENTO', 'NACIMIENTO'],
  email: ['CORREO ELECTRONICO', 'CORREO', 'EMAIL', 'E MAIL', 'MAIL'],
  telefono: ['TELEFONO', 'TEL', 'CELULAR'],
  genero: ['GENERO', 'SEXO'],
};

export const COLUMNAS_OBLIGATORIAS: Columna[] = [
  'especialidad',
  'cargo',
  'apellidosYNombres',
  'dni',
  'fechaNacimiento',
  'email',
  'genero',
];

/** Encabezados de la plantilla descargable (en el orden de la nómina, más GÉNERO). */
export const ENCABEZADOS_PLANTILLA = [
  'ESPECIALIDAD',
  'CARGO',
  'APELLIDOS Y NOMBRES',
  'DNI',
  'MN',
  'PF',
  'CUIL',
  'FECHA DE NACIMIENTO',
  'CORREO ELECTRÓNICO',
  'TELÉFONO',
  'GÉNERO',
];

/** "Clínica  Médica " → "CLINICA MEDICA" */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9° ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Ubica cada columna conocida en el encabezado. Las columnas vacías o desconocidas se ignoran. */
export function mapearColumnas(encabezados: string[]): {
  indices: Partial<Record<Columna, number>>;
  faltantes: Columna[];
} {
  const indices: Partial<Record<Columna, number>> = {};
  encabezados.forEach((encabezado, i) => {
    const n = normalizar(encabezado);
    const columna = (Object.keys(ALIAS) as Columna[]).find((c) => ALIAS[c].includes(n));
    if (columna && indices[columna] === undefined) indices[columna] = i;
  });
  return { indices, faltantes: COLUMNAS_OBLIGATORIAS.filter((c) => indices[c] === undefined) };
}

export const NOMBRE_COLUMNA: Record<Columna, string> = {
  especialidad: 'ESPECIALIDAD',
  cargo: 'CARGO',
  apellidosYNombres: 'APELLIDOS Y NOMBRES',
  dni: 'DNI',
  mn: 'MN',
  pf: 'PF',
  cuil: 'CUIL',
  fechaNacimiento: 'FECHA DE NACIMIENTO',
  email: 'CORREO ELECTRÓNICO',
  telefono: 'TELÉFONO',
  genero: 'GÉNERO',
};

// ---------------------------------------------------------------- Valores

const PARTICULAS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'van', 'von', 'da', 'di']);

/** Si viene todo en mayúsculas ("PEREZ GARCIA"), lo pasa a "Perez Garcia". Si no, lo deja como está. */
export function capitalizar(texto: string): string {
  if (texto !== texto.toUpperCase()) return texto;
  return texto
    .toLowerCase()
    .split(' ')
    .map((p, i) => (i > 0 && PARTICULAS.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1)))
    .join(' ');
}

/** "Perez, Juan Ignacio" → { apellidos: "Perez", nombres: "Juan Ignacio" } */
export function separarApellidoYNombre(texto: string): { apellidos: string; nombres: string } | null {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  const coma = limpio.indexOf(',');
  if (coma === -1) return null;
  const apellidos = limpio.slice(0, coma).trim();
  const nombres = limpio.slice(coma + 1).trim();
  if (!apellidos || !nombres) return null;
  return { apellidos: capitalizar(apellidos), nombres: capitalizar(nombres) };
}

export type Cargo = { grupo: 'RESIDENCIA'; anio: string } | { grupo: 'FELLOWSHIP'; anio: string };

/** Residencias: R1…R4 y JR. Fellowships: 1°, 2°, 3° (también "1", "1er año", "2do"). */
export function interpretarCargo(texto: string): Cargo | null {
  const n = normalizar(texto).replace(/\s/g, '');
  const residencia = /^R(\d{1,2})$/.exec(n);
  if (residencia) return { grupo: 'RESIDENCIA', anio: String(Number(residencia[1])) };
  if (n === 'JR' || n === 'JEFEDERESIDENTES') return { grupo: 'RESIDENCIA', anio: 'JR' };
  const fellow = /^(\d{1,2})(°|O|ER|ERO|DO|RO|TO|VO)?(ANO|ANIO)?$/.exec(n);
  if (fellow && Number(fellow[1]) > 0) return { grupo: 'FELLOWSHIP', anio: String(Number(fellow[1])) };
  return null;
}

export function interpretarGenero(texto: string): 'FEMENINO' | 'MASCULINO' | null {
  const n = normalizar(texto);
  if (n === 'F' || n === 'FEMENINO' || n === 'MUJER') return 'FEMENINO';
  if (n === 'M' || n === 'MASCULINO' || n === 'VARON' || n === 'HOMBRE') return 'MASCULINO';
  return null;
}

/** Acepta dd/mm/aaaa, d/m/aaaa, dd-mm-aaaa, dd.mm.aaaa y aaaa-mm-dd. Devuelve "aaaa-mm-dd" o null. */
export function interpretarFecha(texto: string): string | null {
  const t = texto.trim();
  let anio: number, mes: number, dia: number;
  const latina = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (latina) [dia, mes, anio] = [Number(latina[1]), Number(latina[2]), Number(latina[3])];
  else if (iso) [anio, mes, dia] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else return null;
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (fecha.getUTCFullYear() !== anio || fecha.getUTCMonth() !== mes - 1 || fecha.getUTCDate() !== dia)
    return null;
  return fecha.toISOString().slice(0, 10);
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface PersonaDeNomina {
  apellidos: string;
  nombres: string;
  numeroDocumento: string;
  genero: 'FEMENINO' | 'MASCULINO';
  tratamiento: string;
  matriculaNacional: string | null;
  numeroProfesional: string | null;
  cuil: string | null;
  fechaNacimiento: string;
  email: string;
  telefono: string | null;
}

export interface FilaInterpretada {
  persona: Partial<PersonaDeNomina>;
  especialidad: string;
  cargoTexto: string;
  cargo: Cargo | null;
  errores: string[];
  advertencias: string[];
}

/** Interpreta una fila de la nómina y junta todos los problemas (no se corta en el primero). */
export function interpretarFila(
  valores: string[],
  indices: Partial<Record<Columna, number>>,
  hoy: string,
): FilaInterpretada {
  const v = (c: Columna) => (indices[c] === undefined ? '' : (valores[indices[c]!] ?? '').trim());
  const errores: string[] = [];
  const advertencias: string[] = [];
  const persona: Partial<PersonaDeNomina> = {};

  const nombre = separarApellidoYNombre(v('apellidosYNombres'));
  if (nombre) Object.assign(persona, nombre);
  else errores.push('Apellido y nombre: tiene que venir como "Apellido, Nombre"');

  const dni = soloDigitos(v('dni'));
  if (/^\d{6,9}$/.test(dni)) persona.numeroDocumento = dni;
  else errores.push('DNI: tiene que tener entre 6 y 9 números');

  const genero = interpretarGenero(v('genero'));
  if (genero) {
    persona.genero = genero;
    persona.tratamiento = genero === 'FEMENINO' ? 'Dra.' : 'Dr.';
  } else {
    errores.push('Género: tiene que ser F o M');
  }

  const nacimiento = interpretarFecha(v('fechaNacimiento'));
  if (!nacimiento) errores.push('Fecha de nacimiento: usar el formato dd/mm/aaaa');
  else if (nacimiento >= hoy) errores.push('Fecha de nacimiento: no puede ser futura');
  else {
    persona.fechaNacimiento = nacimiento;
    const edad = Number(hoy.slice(0, 4)) - Number(nacimiento.slice(0, 4));
    if (edad < 20 || edad > 70) advertencias.push(`Fecha de nacimiento: da ${edad} años, revisala`);
  }

  const email = v('email').toLowerCase();
  if (EMAIL.test(email)) persona.email = email;
  else errores.push('Correo electrónico: no es una dirección válida');

  for (const [columna, campo, etiqueta] of [
    ['mn', 'matriculaNacional', 'MN'],
    ['pf', 'numeroProfesional', 'PF'],
  ] as const) {
    const valor = soloDigitos(v(columna));
    if (v(columna) && valor.length === 0) errores.push(`${etiqueta}: solo lleva números`);
    persona[campo] = valor || null;
  }

  const cuil = v('cuil');
  persona.cuil = null;
  if (cuil) {
    if (!cuilValido(cuil)) errores.push('CUIL: el número no es válido');
    else {
      persona.cuil = formatearCuil(cuil);
      if (persona.numeroDocumento && !cuilCorrespondeADni(cuil, persona.numeroDocumento)) {
        advertencias.push('CUIL: no coincide con el DNI');
      }
    }
  }

  persona.telefono = v('telefono') || null;

  const especialidad = v('especialidad');
  if (!especialidad) errores.push('Especialidad: está vacía');

  const cargoTexto = v('cargo');
  const cargo = interpretarCargo(cargoTexto);
  if (!cargo) errores.push(`Cargo: "${cargoTexto}" no se reconoce (R1…R4, JR o 1°, 2°, 3° para fellows)`);

  return { persona, especialidad, cargoTexto, cargo, errores, advertencias };
}

/**
 * Fechas de la inscripción a partir del cargo y del inicio del ciclo activo.
 * R2 en el ciclo 2026-2027 empezó el 1/9/2025; el JR empezó su R1 hace "duración" años.
 */
export function fechasDeInscripcion(inicioCiclo: string, anio: string, duracionAnios: number) {
  const inicio = new Date(`${inicioCiclo}T00:00:00Z`);
  const aniosAtras = anio === 'JR' ? duracionAnios : Number(anio) - 1;
  const fechaInicio = new Date(inicio);
  fechaInicio.setUTCFullYear(inicio.getUTCFullYear() - aniosAtras);
  const fin = new Date(fechaInicio);
  fin.setUTCFullYear(fechaInicio.getUTCFullYear() + duracionAnios + (anio === 'JR' ? 1 : 0));
  fin.setUTCDate(fin.getUTCDate() - 1);
  return {
    fechaInicio: fechaInicio.toISOString().slice(0, 10),
    fechaFinPrevista: fin.toISOString().slice(0, 10),
    cohorte: fechaInicio.getUTCFullYear(),
  };
}
