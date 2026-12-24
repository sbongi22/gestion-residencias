/** Endpoints de la Fase 3: evaluaciones de desempeño. */

const json = (schema: unknown) => ({ content: { 'application/json': { schema } } });
const cuerpo = (schema: unknown) => ({ required: true, ...json(schema) });
const conSesion = { security: [{ bearer: [] }], parameters: [{ $ref: '#/components/parameters/RolActivo' }] };
const idPath = { name: 'id', in: 'path', required: true, schema: { type: 'integer' } };
const q = (name: string, schema: unknown, required = false) => ({ name, in: 'query', required, schema });
const con = (...extra: object[]) => ({ ...conSesion, parameters: [...conSesion.parameters, ...extra] });
const estado = { type: 'string', enum: ['NO_CARGADA', 'DOCENTE_CARGO_EVALUACION', 'EVALUACION_CERRADA'] };
const pdf = { '200': { description: 'PDF', content: { 'application/pdf': {} } } };
const ok = (description: string) => ({ '200': { description } });

const filtros = [
  q('periodoId', { type: 'integer' }),
  q('programaId', { type: 'integer' }),
  q('estado', estado),
  q('buscar', { type: 'string' }),
];

export const rutasOpenApiEvaluaciones = {
  '/evaluar/turnos': {
    get: {
      tags: ['Evaluaciones (docente)'],
      summary:
        'Turnos iniciados de sus programas (del más nuevo al más viejo) con las evaluaciones que le faltan',
      ...conSesion,
      responses: ok('Turnos'),
    },
  },
  '/evaluar': {
    get: {
      tags: ['Evaluaciones (docente)'],
      summary: 'Residentes a cargo en el turno, con puntaje, conformidad y estado',
      ...con(q('periodoId', { type: 'integer' }, true)),
      responses: ok('Listado'),
    },
    put: {
      tags: ['Evaluaciones (docente)'],
      summary:
        'Guardar borrador o enviar (enviar exige todos los criterios; el puntaje lo calcula el backend)',
      ...conSesion,
      requestBody: cuerpo({
        type: 'object',
        required: ['periodoId', 'inscripcionId', 'respuestas'],
        properties: {
          periodoId: { type: 'integer' },
          inscripcionId: { type: 'integer' },
          respuestas: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                criterioId: { type: 'integer' },
                opcionId: { type: 'integer' },
                realizado: { type: 'boolean' },
              },
            },
          },
          fortalezas: { type: 'string' },
          debilidades: { type: 'string' },
          planMejoras: { type: 'string' },
          enviar: { type: 'boolean' },
        },
      }),
      responses: ok('Evaluación'),
    },
  },
  '/evaluar/formulario': {
    get: {
      tags: ['Evaluaciones (docente)'],
      summary: 'Criterios con opciones y lo cargado hasta ahora',
      ...con(q('periodoId', { type: 'integer' }, true), q('inscripcionId', { type: 'integer' }, true)),
      responses: ok('Formulario'),
    },
  },
  '/mis-evaluaciones': {
    get: {
      tags: ['Evaluaciones (residente)'],
      summary: 'Mis evaluaciones enviadas (nunca borradores)',
      ...con(q('inscripcionId', { type: 'integer' })),
      responses: ok('Listado'),
    },
  },
  '/mis-evaluaciones/{id}': {
    get: {
      tags: ['Evaluaciones (residente)'],
      summary: 'Detalle',
      ...con(idPath),
      responses: ok('Evaluación'),
    },
  },
  '/mis-evaluaciones/{id}/conformidad': {
    post: {
      tags: ['Evaluaciones (residente)'],
      summary: 'Observación obligatoria y conformidad (cierra la evaluación)',
      ...con(idPath),
      requestBody: cuerpo({
        type: 'object',
        required: ['observacion'],
        properties: { observacion: { type: 'string' } },
      }),
      responses: ok('Evaluación cerrada'),
    },
  },
  '/turnos': {
    get: {
      tags: ['Turnos (admin)'],
      summary: 'Turnos abiertos (no se cierran nunca) con cantidad de evaluaciones',
      ...conSesion,
      responses: ok('Turnos'),
    },
    post: {
      tags: ['Turnos (admin)'],
      summary:
        'Abrir un turno fijo (residencias: feb, may, ago, nov; fellowships: feb, jul) cuyo mes ya empezó',
      ...conSesion,
      requestBody: cuerpo({
        type: 'object',
        required: ['alcance', 'mes', 'anioAcademico'],
        properties: {
          alcance: { type: 'string', enum: ['RESIDENCIAS', 'FELLOWSHIPS'] },
          mes: { type: 'integer', example: 2 },
          anioAcademico: { type: 'integer', example: 2027 },
        },
      }),
      responses: { '201': { description: 'Turno abierto' } },
    },
  },
  '/turnos/disponibles': {
    get: {
      tags: ['Turnos (admin)'],
      summary: 'Turnos que se pueden abrir',
      ...conSesion,
      responses: ok('Turnos'),
    },
  },
  '/listados/evaluaciones': {
    get: {
      tags: ['Evaluaciones (admin)'],
      summary: 'Listado con filtros, paginado',
      ...con(...filtros, q('pagina', { type: 'integer' }), q('porPagina', { type: 'integer' })),
      responses: ok('Página'),
    },
  },
  '/listados/evaluaciones/imprimir': {
    get: {
      tags: ['Evaluaciones (admin)'],
      summary: 'PDF con las evaluaciones enviadas filtradas (máx. 200)',
      ...con(...filtros),
      responses: pdf,
    },
  },
  '/listados/evaluaciones/plantillas': {
    get: {
      tags: ['Evaluaciones (admin)'],
      summary: 'Plantillas de evaluación y sus versiones',
      ...conSesion,
      responses: ok('Plantillas'),
    },
  },
  '/listados/evaluaciones/plantillas/{id}': {
    get: {
      tags: ['Evaluaciones (admin)'],
      summary: 'Criterios y opciones de una versión',
      ...con(idPath),
      responses: ok('Plantilla'),
    },
  },
  '/listados/evaluaciones/{id}': {
    get: { tags: ['Evaluaciones (admin)'], summary: 'Detalle', ...con(idPath), responses: ok('Evaluación') },
  },
  '/listados/evaluaciones/{id}/pdf': {
    get: {
      tags: ['Evaluaciones (admin)'],
      summary: 'PDF (formato institucional)',
      ...con(idPath),
      responses: pdf,
    },
  },
  '/listados/evaluaciones/{id}/reapertura': {
    post: {
      tags: ['Evaluaciones (admin)'],
      summary: 'Habilitar reedición de una enviada sin conformidad (con motivo; queda en auditoría)',
      ...con(idPath),
      requestBody: cuerpo({
        type: 'object',
        required: ['motivo'],
        properties: { motivo: { type: 'string' } },
      }),
      responses: ok('Evaluación en NO_CARGADA'),
    },
  },
};
