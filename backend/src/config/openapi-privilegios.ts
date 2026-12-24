/** Endpoints de la Fase 5: privilegios, ciclo lectivo, egresos y próximo JR. */

const json = (schema: unknown) => ({ content: { 'application/json': { schema } } });
const cuerpo = (schema: unknown) => ({ required: true, ...json(schema) });
const conSesion = { security: [{ bearer: [] }], parameters: [{ $ref: '#/components/parameters/RolActivo' }] };
const idPath = { name: 'id', in: 'path', required: true, schema: { type: 'integer' } };
const q = (name: string, schema: unknown, required = false) => ({ name, in: 'query', required, schema });
const con = (...extra: object[]) => ({ ...conSesion, parameters: [...conSesion.parameters, ...extra] });
const pdf = { '200': { description: 'PDF', content: { 'application/pdf': {} } } };
const ok = (description: string) => ({ '200': { description } });
const R = ['Privilegios (residente)'];
const D = ['Privilegios (docente)'];
const A = ['Privilegios (admin)'];
const C = ['Ciclo lectivo (admin)'];

const matriz = {
  type: 'object',
  properties: {
    secciones: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          titulo: { type: 'string' },
          privilegios: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                texto: { type: 'string' },
                subgrupo: { type: 'string', nullable: true },
                niveles: {
                  type: 'object',
                  additionalProperties: { type: 'string' },
                  example: { '1': '2', '2': '3', JR: '4' },
                },
              },
            },
          },
        },
      },
    },
  },
};

export const rutasOpenApiPrivilegios = {
  '/mis-privilegios': {
    get: {
      tags: R,
      summary: 'Ficha vigente, historial de versiones y textos de la escala',
      ...con(q('inscripcionId', { type: 'integer' })),
      responses: ok('Fichas'),
    },
  },
  '/mis-privilegios/fichas/{id}': {
    get: { tags: R, summary: 'Una versión de la ficha', ...con(idPath), responses: ok('Ficha') },
  },
  '/mis-privilegios/fichas/{id}/firma': {
    post: {
      tags: R,
      summary: 'Firma de conformidad ("Leí y acepto…" obligatorio, comentario opcional)',
      ...con(idPath),
      requestBody: cuerpo({
        type: 'object',
        properties: { acepto: { type: 'boolean', enum: [true] }, comentario: { type: 'string' } },
      }),
      responses: ok('Ficha firmada'),
    },
  },
  '/mis-privilegios/fichas/{id}/pdf': {
    get: { tags: R, summary: 'PDF de la ficha', ...con(idPath), responses: pdf },
  },
  '/privilegios-docente': {
    get: {
      tags: D,
      summary: 'Matrices de sus programas y estado de las fichas',
      ...conSesion,
      responses: ok('Panel'),
    },
  },
  '/privilegios-docente/matrices/{id}': {
    get: { tags: D, summary: 'Matriz (solo lectura)', ...con(idPath), responses: ok('Matriz') },
  },
  '/privilegios-docente/matrices/{id}/validacion': {
    post: {
      tags: D,
      summary: 'Validar la matriz: genera las fichas de los residentes',
      ...con(idPath),
      responses: ok('Fichas generadas'),
    },
  },
  '/gestion-privilegios': {
    get: {
      tags: A,
      summary: 'Matriz de cada programa y fichas de un ciclo',
      ...con(q('cicloId', { type: 'integer' })),
      responses: ok('Panel'),
    },
  },
  '/gestion-privilegios/programas/{id}/matriz': {
    post: {
      tags: A,
      summary: 'Crear la matriz (vacía) de un programa sin matriz',
      ...con(idPath),
      responses: { '201': { description: 'Creada' } },
    },
  },
  '/gestion-privilegios/matrices/{id}': {
    get: { tags: A, summary: 'Matriz para el editor', ...con(idPath), responses: ok('Matriz') },
    put: {
      tags: A,
      summary: 'Guardar la matriz en borrador',
      ...con(idPath),
      requestBody: cuerpo(matriz),
      responses: ok('Matriz'),
    },
  },
  '/gestion-privilegios/matrices/{id}/nueva-version': {
    post: {
      tags: A,
      summary: 'Nueva versión en borrador de una matriz validada',
      ...con(idPath),
      responses: { '201': { description: 'Creada' } },
    },
  },
  '/gestion-privilegios/matrices/{id}/pdf': {
    get: { tags: A, summary: 'PDF de la matriz general', ...con(idPath), responses: pdf },
  },
  '/gestion-privilegios/fichas': {
    get: {
      tags: A,
      summary: 'Fichas vigentes de un programa',
      ...con(q('programaId', { type: 'integer' }, true), q('cicloId', { type: 'integer' })),
      responses: ok('Fichas'),
    },
  },
  '/gestion-privilegios/fichas/pdf': {
    get: {
      tags: A,
      summary: 'Varias fichas de un programa en un solo PDF',
      ...con(
        q('programaId', { type: 'integer' }, true),
        q('cicloId', { type: 'integer' }),
        q('estado', { type: 'string', enum: ['FIRMADA', 'PENDIENTE_FIRMA'] }),
      ),
      responses: pdf,
    },
  },
  '/gestion-privilegios/fichas/{id}': {
    get: { tags: A, summary: 'Ficha', ...con(idPath), responses: ok('Ficha') },
  },
  '/gestion-privilegios/fichas/{id}/pdf': {
    get: { tags: A, summary: 'PDF de la ficha', ...con(idPath), responses: pdf },
  },
  '/ciclos': {
    get: {
      tags: C,
      summary: 'Ciclo actual, próximo (con sugerencia si falta) e historial',
      ...conSesion,
      responses: ok('Ciclos'),
    },
  },
  '/ciclos/proximo': {
    put: {
      tags: C,
      summary: 'Cargar o cambiar las fechas del próximo ciclo (ese día todos pasan de año solos)',
      ...conSesion,
      requestBody: cuerpo({
        type: 'object',
        required: ['nombre', 'fechaInicio', 'fechaFin'],
        properties: {
          nombre: { type: 'string', example: '2027-2028' },
          fechaInicio: { type: 'string', format: 'date' },
          fechaFin: { type: 'string', format: 'date' },
        },
      }),
      responses: ok('Ciclos'),
    },
  },
  '/inscripciones/egresos': {
    get: {
      tags: C,
      summary: 'Inscripciones activas para egresar (con marca de último año)',
      ...conSesion,
      responses: ok('Inscripciones'),
    },
    post: {
      tags: C,
      summary: 'Egresar a varios con la misma fecha (todo o nada)',
      ...conSesion,
      requestBody: cuerpo({
        type: 'object',
        properties: {
          inscripcionIds: { type: 'array', items: { type: 'integer' } },
          fechaFinReal: { type: 'string', format: 'date' },
        },
      }),
      responses: ok('Egresados'),
    },
  },
  '/inscripciones/{id}/proximo-jr': {
    put: {
      tags: C,
      summary: 'Marcar o desmarcar "Próximo JR" (residente del último año)',
      ...con(idPath),
      requestBody: cuerpo({ type: 'object', properties: { proximoJR: { type: 'boolean' } } }),
      responses: ok('Inscripción'),
    },
  },
};
