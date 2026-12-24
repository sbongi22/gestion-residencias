// Plantilla de evaluación del desempeño de la demo. Textos redactados para este proyecto (no corresponden a ninguna institución real).

export interface CriterioSeed {
  numero: string;
  titulo: string;
  descripcion: string;
  tipo: 'ESCALA' | 'REALIZADO';
  /** Opciones A–E (A=1 ... E=5). Solo criterios ESCALA. */
  opciones?: [string, string, string, string, string];
}

export const PLANTILLA_EVALUACION = {
  nombre: 'EVALUACIÓN DEL DESEMPEÑO – RESIDENCIAS',
  version: '2026',
};

export const LETRAS = ['A', 'B', 'C', 'D', 'E'] as const;

const I = 'Intermedia';

export const CRITERIOS: CriterioSeed[] = [
  {
    numero: '1',
    titulo: 'SUSTENTO TEÓRICO',
    descripcion:
      'Justifica sus decisiones diagnósticas y terapéuticas con conocimientos de fisiopatología y con bibliografía.',
    tipo: 'ESCALA',
    opciones: [
      'Apoya sus decisiones solo en libros de texto básicos.',
      I,
      'Apoya sus decisiones en libros de texto y en bibliografía de referencia.',
      I,
      'Integra libros de texto, bibliografía de referencia y publicaciones actuales para justificar sus decisiones.',
    ],
  },
  {
    numero: '2',
    titulo: 'RAZONAMIENTO CLÍNICO',
    descripcion:
      'Integra los datos del paciente, plantea diagnósticos diferenciales y elige los estudios complementarios y las interconsultas.',
    tipo: 'ESCALA',
    opciones: [
      'Sus planteos diagnósticos son incompletos y solicita estudios de más o poco pertinentes.',
      I,
      'Plantea correctamente los diagnósticos frecuentes y solicita estudios pertinentes y en cantidad adecuada.',
      I,
      'Considera un abanico amplio de diagnósticos, selecciona con precisión los estudios y prioriza bien la información.',
    ],
  },
  {
    numero: '3',
    titulo: 'HISTORIA CLÍNICA',
    descripcion: 'Anamnesis, examen físico y calidad del registro en la historia clínica.',
    tipo: 'ESCALA',
    opciones: [
      'El examen es incompleto, omite hallazgos relevantes y el registro es desordenado o poco claro.',
      I,
      'El examen es completo, reconoce los hallazgos importantes y registra de forma ordenada y confiable.',
      I,
      'El examen es minucioso y orientado al problema, y el registro es preciso, completo y útil para el equipo.',
    ],
  },
  {
    numero: '4',
    titulo: 'RESPUESTA ANTE LA URGENCIA',
    descripcion:
      'Rapidez de respuesta, organización, manejo de la tensión y elección de las maniobras adecuadas.',
    tipo: 'ESCALA',
    opciones: [
      'Reacciona con demora, se desorganiza ante la presión y le cuesta elegir los procedimientos correctos.',
      I,
      'Responde a tiempo, mantiene la calma, se organiza razonablemente y resuelve la situación.',
      I,
      'Responde de inmediato, ordena al equipo, transmite tranquilidad y elige y secuencia las maniobras con eficacia.',
    ],
  },
  {
    numero: '5',
    titulo: 'DESTREZA EN PROCEDIMIENTOS',
    descripcion:
      'Habilidad técnica para realizar las maniobras y los procedimientos propios de la especialidad.',
    tipo: 'ESCALA',
    opciones: [
      'Incorpora las técnicas con lentitud, le falta precisión y se muestra inseguro en los procedimientos habituales.',
      I,
      'Incorpora las técnicas a un ritmo adecuado, resuelve los pasos clave y trabaja con seguridad.',
      I,
      'Domina las técnicas, trabaja con fluidez y precisión y resuelve las complicaciones con seguridad.',
    ],
  },
  {
    numero: '6',
    titulo: 'VÍNCULO CON EL PACIENTE',
    descripcion: 'Comunicación, empatía y trato con el paciente y su familia.',
    tipo: 'ESCALA',
    opciones: [
      'Se comunica con dificultad, genera desconfianza o aumenta la ansiedad del paciente.',
      I,
      'Se comunica con claridad, trata al paciente con cuidado y genera confianza.',
      I,
      'Escucha activamente, contiene al paciente y a la familia y logra un vínculo de mucha confianza.',
    ],
  },
  {
    numero: '7',
    titulo: 'RESPONSABILIDAD Y COMPROMISO',
    descripcion: 'Actitud frente a la tarea, iniciativa, confiabilidad y trabajo en equipo.',
    tipo: 'ESCALA',
    opciones: [
      'Muestra poca iniciativa, evita responsabilidades y aporta poco al equipo.',
      I,
      'Tiene iniciativa, cumple con lo asignado, colabora con el equipo y se compromete con sus pacientes.',
      I,
      'Muestra iniciativa y entusiasmo, asume responsabilidades también en situaciones críticas y aporta ideas al equipo.',
    ],
  },
  {
    numero: '8',
    titulo: 'DOCENCIA E INVESTIGACIÓN',
    descripcion:
      'Participación en clases, ateneos, jornadas, congresos y proyectos de investigación de la residencia.',
    tipo: 'ESCALA',
    opciones: [
      'Participa solo cuando es obligatorio, sus presentaciones son flojas y no se involucra en la supervisión de otros.',
      I,
      'Participa con interés, prepara bien sus presentaciones, supervisa a residentes menores y colabora en investigación.',
      I,
      'Se destaca en la enseñanza, sus presentaciones son claras y sólidas y propone preguntas de investigación propias.',
    ],
  },
  {
    numero: '9',
    titulo: 'CURSOS OBLIGATORIOS DEL PRIMER AÑO',
    descripcion: 'Realizado / No realizado.',
    tipo: 'REALIZADO',
  },
  {
    numero: '9.1',
    titulo: 'CAPACITACIÓN EN SEGURIDAD DEL PACIENTE',
    descripcion: 'Realizado / No realizado.',
    tipo: 'REALIZADO',
  },
];
