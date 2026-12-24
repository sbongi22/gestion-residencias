import type { TipoCampo } from '../../../src/generated/prisma/enums';

export interface CampoSeed {
  clave: string;
  etiqueta: string;
  tipo: TipoCampo;
  obligatorio?: boolean;
  sensible?: boolean;
  esProcedimiento?: boolean;
  ayuda?: string;
  opciones?: string[];
  condicion?: { campo: string; valores: string[] };
}

export interface PlantillaSeed {
  nombre: string;
  descripcion: string;
  esGeneral?: boolean;
  duplicadaDe?: string;
  secciones: { titulo: string; campos: CampoSeed[] }[];
}

const observaciones: CampoSeed = {
  clave: 'observaciones',
  etiqueta: 'Observaciones',
  tipo: 'TEXTO_LARGO',
  esProcedimiento: false,
};

const cantidad = (clave: string, etiqueta: string): CampoSeed => ({ clave, etiqueta, tipo: 'NUMERO' });

/** Campos de la plantilla General (un procedimiento por registro). */
function camposGenerales(detalle: {
  cirugia: Partial<CampoSeed>;
  practica: Partial<CampoSeed>;
}): CampoSeed[] {
  return [
    {
      clave: 'tipo_procedimiento',
      etiqueta: 'Tipo de procedimiento',
      tipo: 'DESPLEGABLE',
      obligatorio: true,
      opciones: ['Práctica', 'Cirugías', 'Consultas'],
      ayuda: 'Define qué detalle se completa a continuación.',
    },
    {
      clave: 'rol',
      etiqueta: 'Rol',
      tipo: 'DESPLEGABLE',
      obligatorio: true,
      esProcedimiento: false,
      opciones: ['Principal', 'Asistente'],
    },
    {
      clave: 'paciente',
      etiqueta: 'Paciente',
      tipo: 'TEXTO',
      sensible: true,
      esProcedimiento: false,
      ayuda: 'Apellido y nombre del paciente.',
    },
    {
      clave: 'cirugia',
      etiqueta: 'Cirugía',
      tipo: 'TEXTO',
      obligatorio: true,
      condicion: { campo: 'tipo_procedimiento', valores: ['Cirugías'] },
      ...detalle.cirugia,
    },
    {
      clave: 'practica',
      etiqueta: 'Práctica',
      tipo: 'TEXTO',
      obligatorio: true,
      condicion: { campo: 'tipo_procedimiento', valores: ['Práctica'] },
      ...detalle.practica,
    },
    {
      clave: 'numero_consultas',
      etiqueta: 'Número de consultas',
      tipo: 'NUMERO',
      obligatorio: true,
      condicion: { campo: 'tipo_procedimiento', valores: ['Consultas'] },
    },
    observaciones,
  ];
}

export const PLANTILLAS_REGISTRO: PlantillaSeed[] = [
  {
    nombre: 'General',
    descripcion:
      'Plantilla por defecto para los programas que todavía no tienen una propia. Un procedimiento por registro.',
    esGeneral: true,
    secciones: [{ titulo: 'Procedimiento', campos: camposGenerales({ cirugia: {}, practica: {} }) }],
  },
  {
    nombre: 'Oftalmología',
    descripcion: 'Desplegables propios de cirugías y prácticas oftalmológicas.',
    duplicadaDe: 'General',
    secciones: [
      {
        titulo: 'Procedimiento',
        campos: camposGenerales({
          cirugia: {
            tipo: 'DESPLEGABLE',
            opciones: [
              'Cirugía de Catarata',
              'Cirugía de Chalazion',
              'Cirugía de la conjuntiva',
              'Cirugía de Pterigión',
              'Vitrectomía',
            ],
          },
          practica: {
            tipo: 'DESPLEGABLE',
            opciones: ['Fondo de ojo', 'Campo visual', 'Tonometría', 'OCT'],
          },
        }),
      },
    ],
  },
  {
    nombre: 'Terapia Intensiva',
    descripcion: 'El residente completa solo las cantidades de los procedimientos que realizó.',
    secciones: [
      {
        titulo: 'Procedimientos',
        campos: [
          cantidad('accesos_venosos_centrales', 'Accesos venosos centrales'),
          cantidad('intubaciones_orotraqueales', 'Intubaciones orotraqueales'),
          cantidad('cateteres_arteriales', 'Catéteres arteriales'),
          cantidad('cateteres_swan_ganz', 'Catéteres de arteria pulmonar'),
          cantidad('punciones_lumbares', 'Punciones lumbares'),
          cantidad('punciones_pleurales', 'Toracocentesis'),
          cantidad('punciones_abdominales', 'Paracentesis'),
          cantidad('sonda_vesical', 'Sondas vesicales'),
          cantidad('traslado_pacientes_criticos', 'Traslados de pacientes críticos'),
          cantidad('resucitacion', 'Reanimaciones cardiopulmonares'),
          cantidad('monitoreo_hemodinamico', 'Monitoreos hemodinámicos'),
          cantidad('monitoreo_respiratorio', 'Monitoreos de mecánica respiratoria'),
          cantidad('drenaje_pleural', 'Drenajes pleurales'),
          cantidad('traqueostomia_percutanea', 'Traqueostomías percutáneas'),
          observaciones,
        ],
      },
    ],
  },
  {
    nombre: 'Neumonología',
    descripcion: 'Planilla de cantidades del laboratorio de función pulmonar.',
    secciones: [
      {
        titulo: 'Laboratorio de función pulmonar',
        campos: [
          cantidad('espirometria', 'Espirometrías'),
          cantidad('prueba_broncodilatadora', 'Pruebas broncodilatadoras'),
          cantidad('dlco', 'Pruebas de difusión (DLCO)'),
          cantidad('pletismografia', 'Pletismografías'),
          cantidad('marcha_6_minutos', 'Pruebas de marcha de 6 minutos'),
          observaciones,
        ],
      },
    ],
  },
];
