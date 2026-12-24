// Personas ficticias para la demo. Ningún dato corresponde a residentes, docentes ni pacientes reales.
import type { Genero, Rol } from '../../../src/generated/prisma/enums';

export interface UsuarioSeed {
  clave: string;
  numeroDocumento: string;
  apellidos: string;
  nombres: string;
  genero: Genero;
  tratamiento: string;
  matriculaNacional?: string;
  fechaNacimiento: string;
  roles: Rol[]; // el primero es el principal
  /** Programas donde es docente. */
  docenteEn?: string[];
}

export const USUARIOS_DEMO: UsuarioSeed[] = [
  {
    clave: 'admin',
    numeroDocumento: '90000001',
    apellidos: 'Méndez',
    nombres: 'Laura',
    genero: 'FEMENINO',
    tratamiento: '', // personal administrativo: sin tratamiento
    fechaNacimiento: '1985-04-12',
    roles: ['ADMIN'],
  },
  {
    clave: 'sosa',
    numeroDocumento: '90000011',
    apellidos: 'Sosa',
    nombres: 'Martín',
    genero: 'MASCULINO',
    tratamiento: 'Dr.',
    matriculaNacional: '900011',
    fechaNacimiento: '1972-08-03',
    roles: ['DOCENTE'],
    docenteEn: ['Clínica Médica'],
  },
  {
    clave: 'rios',
    numeroDocumento: '90000012',
    apellidos: 'Ríos',
    nombres: 'Paula',
    genero: 'FEMENINO',
    tratamiento: 'Dra.',
    matriculaNacional: '900012',
    fechaNacimiento: '1978-02-21',
    roles: ['DOCENTE'],
    docenteEn: ['Terapia Intensiva'],
  },
  {
    clave: 'varela',
    numeroDocumento: '90000013',
    apellidos: 'Varela',
    nombres: 'Ignacio',
    genero: 'MASCULINO',
    tratamiento: 'Dr.',
    matriculaNacional: '900013',
    fechaNacimiento: '1980-11-30',
    roles: ['DOCENTE'],
    docenteEn: ['Oftalmología'],
  },
  {
    clave: 'aguirre',
    numeroDocumento: '90000021',
    apellidos: 'Aguirre',
    nombres: 'Tomás',
    genero: 'MASCULINO',
    tratamiento: 'Dr.',
    matriculaNacional: '900021',
    fechaNacimiento: '1996-06-15',
    roles: ['RESIDENTE'], // jefe de residentes (año JR de Clínica Médica)
  },
  {
    clave: 'benitez',
    numeroDocumento: '90000031',
    apellidos: 'Benítez',
    nombres: 'Lucía',
    genero: 'FEMENINO',
    tratamiento: 'Dra.',
    matriculaNacional: '900031',
    fechaNacimiento: '2000-01-09',
    roles: ['RESIDENTE'],
  },
  {
    clave: 'castro',
    numeroDocumento: '90000032',
    apellidos: 'Castro',
    nombres: 'Federico',
    genero: 'MASCULINO',
    tratamiento: 'Dr.',
    matriculaNacional: '900032',
    fechaNacimiento: '1998-09-27',
    roles: ['RESIDENTE'],
  },
  {
    clave: 'dominguez',
    numeroDocumento: '90000033',
    apellidos: 'Domínguez',
    nombres: 'Camila',
    genero: 'FEMENINO',
    tratamiento: 'Dra.',
    matriculaNacional: '900033',
    fechaNacimiento: '1997-03-18',
    roles: ['RESIDENTE'],
  },
  {
    clave: 'herrera',
    numeroDocumento: '90000034',
    apellidos: 'Herrera',
    nombres: 'Nicolás',
    genero: 'MASCULINO',
    tratamiento: 'Dr.',
    fechaNacimiento: '1999-07-02', // sin M.N. cargada: la constancia omite ese dato
    roles: ['RESIDENTE'],
  },
  {
    clave: 'fernandez',
    numeroDocumento: '90000035',
    apellidos: 'Fernández',
    nombres: 'Valentina',
    genero: 'FEMENINO',
    tratamiento: 'Dra.',
    matriculaNacional: '900035',
    fechaNacimiento: '1998-12-05',
    roles: ['RESIDENTE'],
  },
  {
    clave: 'gimenez',
    numeroDocumento: '90000036',
    apellidos: 'Giménez',
    nombres: 'Martina',
    genero: 'FEMENINO',
    tratamiento: 'Dra.',
    matriculaNacional: '900036',
    fechaNacimiento: '1995-05-23',
    roles: ['RESIDENTE'],
  },
  {
    clave: 'ibarra',
    numeroDocumento: '90000041',
    apellidos: 'Ibarra',
    nombres: 'Pablo',
    genero: 'MASCULINO',
    tratamiento: 'Dr.',
    matriculaNacional: '900041',
    fechaNacimiento: '1994-10-14',
    roles: ['RESIDENTE'], // fellow
  },
  {
    clave: 'juarez',
    numeroDocumento: '90000042',
    apellidos: 'Juárez',
    nombres: 'Sofía',
    genero: 'FEMENINO',
    tratamiento: 'Dra.',
    matriculaNacional: '900042',
    fechaNacimiento: '1993-04-29',
    roles: ['RESIDENTE'], // fellow
  },
];

/** Nombres de pacientes inventados para los registros de procedimientos. */
export const PACIENTES_FICTICIOS = [
  'Paciente Demo, Ana',
  'Paciente Demo, Carlos',
  'Paciente Demo, Elena',
  'Paciente Demo, Jorge',
  'Paciente Demo, Rosa',
  'Paciente Demo, Raúl',
  'Paciente Demo, Silvia',
  'Paciente Demo, Hugo',
];
