import type { TipoPrograma } from '../../../src/generated/prisma/enums';

export interface ProgramaSeed {
  nombre: string;
  tipo: TipoPrograma;
  duracionAnios: number;
  /** Nombre del programa donde cursa el primer año (se resuelve a id en el seed). */
  programaBase?: string;
  /** Plantilla de registro propia; si no tiene, usa la General. */
  plantilla?: string;
}

const basica = (nombre: string, duracionAnios: number, extra: Partial<ProgramaSeed> = {}): ProgramaSeed => ({
  nombre,
  tipo: 'RESIDENCIA_BASICA',
  duracionAnios,
  ...extra,
});
const postbasica = (nombre: string, extra: Partial<ProgramaSeed> = {}): ProgramaSeed => ({
  nombre,
  tipo: 'RESIDENCIA_POSTBASICA',
  duracionAnios: 3,
  ...extra,
});
const fellowship = (nombre: string, duracionAnios: number): ProgramaSeed => ({
  nombre,
  tipo: 'FELLOWSHIP',
  duracionAnios,
});

export const PROGRAMAS: ProgramaSeed[] = [
  // Residencias básicas
  basica('Bioquímica', 3),
  basica('Cardiología', 4, { programaBase: 'Clínica Médica' }),
  basica('Cirugía General', 4),
  basica('Clínica Médica', 4),
  basica('Neurocirugía', 4),
  basica('Oftalmología', 4, { plantilla: 'Oftalmología' }),
  basica('Pediatría', 4),
  basica('Terapia Intensiva', 4, { programaBase: 'Clínica Médica', plantilla: 'Terapia Intensiva' }),

  // Residencias postbásicas (3 años)
  postbasica('Dermatología'),
  postbasica('Hematología'),
  postbasica('Neumonología', { plantilla: 'Neumonología' }),
  postbasica('Oncología Clínica'),

  // Fellowships
  fellowship('Cirugía de Hombro y Codo', 2),
  fellowship('Endoscopia Digestiva', 1),
  fellowship('Multi-Imagen en Cardiología', 2),
  fellowship('Nutrición', 2),
];
