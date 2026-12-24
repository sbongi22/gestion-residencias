/** Endpoints de la Fase 4: actividades académicas, constancias y configuración institucional. */

const json = (schema: unknown) => ({ content: { 'application/json': { schema } } });
const cuerpo = (schema: unknown) => ({ required: true, ...json(schema) });
const conSesion = { security: [{ bearer: [] }], parameters: [{ $ref: '#/components/parameters/RolActivo' }] };
const idPath = { name: 'id', in: 'path', required: true, schema: { type: 'integer' } };
const q = (name: string, schema: unknown, required = false) => ({ name, in: 'query', required, schema });
const con = (...extra: object[]) => ({ ...conSesion, parameters: [...conSesion.parameters, ...extra] });
const pdf = { '200': { description: 'PDF', content: { 'application/pdf': {} } } };
const ok = (description: string) => ({ '200': { description } });
const inscripcion = q('inscripcionId', { type: 'integer' });
const catalogo = {
  name: 'catalogo',
  in: 'path',
  required: true,
  schema: { type: 'string', enum: ['actividad', 'asistencia'] },
};

const actividad = {
  type: 'object',
  required: ['tipoActividadId', 'tipoAsistenciaId', 'fechaEvento'],
  properties: {
    inscripcionId: { type: 'integer', description: 'Por defecto, el programa en curso' },
    tipoActividadId: { type: 'integer' },
    tipoAsistenciaId: { type: 'integer' },
    fechaEvento: { type: 'string', format: 'date', example: '2026-11-05' },
    titulo: { type: 'string' },
    lugar: { type: 'string' },
    comentarios: { type: 'string' },
  },
};
const filtrosActividades = [
  q('programaId', { type: 'integer' }),
  q('tipoActividadId', { type: 'integer' }),
  q('desde', { type: 'string', format: 'date' }),
  q('hasta', { type: 'string', format: 'date' }),
  q('busqueda', { type: 'string', description: 'DNI, apellido o nombre' }),
];
const configuracion = {
  type: 'object',
  required: [
    'nombreJefeDocencia',
    'cargoJefeDocencia',
    'ciudadEmision',
    'piePaginaTexto',
    'formatoFechaConstancia',
    'plantillaConstancia',
  ],
  properties: {
    nombreJefeDocencia: { type: 'string' },
    cargoJefeDocencia: { type: 'string' },
    ciudadEmision: { type: 'string', example: 'Buenos Aires' },
    piePaginaTexto: { type: 'string' },
    formatoFechaConstancia: { type: 'string', enum: ['LETRAS', 'NUMERICO'] },
    plantillaConstancia: {
      type: 'string',
      description: 'Texto con variables {apellidos}, {verbo}, {denominacion}…',
    },
  },
};

export const rutasOpenApiConstancias = {
  '/actividades/formulario': {
    get: {
      tags: ['Actividades (residente)'],
      summary: 'Datos personales y catálogos del formulario',
      ...con(inscripcion),
      responses: ok('Formulario'),
    },
  },
  '/actividades': {
    get: {
      tags: ['Actividades (residente)'],
      summary: 'Actividades del programa elegido',
      ...con(inscripcion),
      responses: ok('Actividades'),
    },
    post: {
      tags: ['Actividades (residente)'],
      summary: 'Registrar una actividad (no se valida)',
      ...conSesion,
      requestBody: cuerpo(actividad),
      responses: { '201': { description: 'Registrada' } },
    },
  },
  '/actividades/{id}': {
    get: {
      tags: ['Actividades (residente)'],
      summary: 'Detalle',
      ...con(idPath),
      responses: ok('Actividad'),
    },
    put: {
      tags: ['Actividades (residente)'],
      summary: 'Corregir (solo programa en curso)',
      ...con(idPath),
      requestBody: cuerpo(actividad),
      responses: ok('Actividad'),
    },
    delete: {
      tags: ['Actividades (residente)'],
      summary: 'Borrar (solo programa en curso)',
      ...con(idPath),
      responses: { '204': { description: 'Borrada' } },
    },
  },
  '/listados/actividades': {
    get: {
      tags: ['Actividades (admin)'],
      summary: 'Listado paginado',
      ...con(...filtrosActividades, q('pagina', { type: 'integer' }), q('porPagina', { type: 'integer' })),
      responses: ok('Página'),
    },
  },
  '/listados/actividades/exportar': {
    get: {
      tags: ['Actividades (admin)'],
      summary: 'Exportar a CSV (separador ";")',
      ...con(...filtrosActividades),
      responses: { '200': { description: 'CSV', content: { 'text/csv': {} } } },
    },
  },
  '/catalogos-actividades': {
    get: {
      tags: ['Actividades (admin)'],
      summary: 'Tipos de actividad y de asistencia',
      ...conSesion,
      responses: ok('Catálogos'),
    },
  },
  '/catalogos-actividades/{catalogo}': {
    post: {
      tags: ['Actividades (admin)'],
      summary: 'Agregar un tipo',
      ...con(catalogo),
      requestBody: cuerpo({ type: 'object', properties: { nombre: { type: 'string' } } }),
      responses: { '201': { description: 'Creado' } },
    },
  },
  '/catalogos-actividades/{catalogo}/{id}': {
    put: {
      tags: ['Actividades (admin)'],
      summary: 'Renombrar, activar/desactivar o elegir el valor por defecto (asistencia)',
      ...con(catalogo, idPath),
      requestBody: cuerpo({
        type: 'object',
        properties: {
          nombre: { type: 'string' },
          activo: { type: 'boolean' },
          esPorDefecto: { type: 'boolean' },
        },
      }),
      responses: ok('Tipo'),
    },
  },
  '/constancias': {
    get: {
      tags: ['Constancias (residente)'],
      summary: 'Mis programas e historial de constancias',
      ...conSesion,
      responses: ok('Constancias'),
    },
    post: {
      tags: ['Constancias (residente)'],
      summary: 'Generar una constancia (al instante, sin aprobación)',
      ...conSesion,
      requestBody: cuerpo({ type: 'object', properties: { inscripcionId: { type: 'integer' } } }),
      responses: { '201': { description: 'Emitida' } },
    },
  },
  '/constancias/{id}/pdf': {
    get: { tags: ['Constancias (residente)'], summary: 'Descargar el PDF', ...con(idPath), responses: pdf },
  },
  '/gestion-constancias': {
    get: {
      tags: ['Constancias (admin)'],
      summary: 'Historial de todas las constancias',
      ...con(q('busqueda', { type: 'string' }), q('pagina', { type: 'integer' })),
      responses: ok('Página'),
    },
    post: {
      tags: ['Constancias (admin)'],
      summary: 'Emitir para cualquier residente',
      ...conSesion,
      requestBody: cuerpo({ type: 'object', properties: { inscripcionId: { type: 'integer' } } }),
      responses: { '201': { description: 'Emitida' } },
    },
  },
  '/gestion-constancias/inscripciones': {
    get: {
      tags: ['Constancias (admin)'],
      summary: 'Buscar programas de residentes',
      ...con(q('busqueda', { type: 'string' }, true)),
      responses: ok('Inscripciones'),
    },
  },
  '/gestion-constancias/{id}/pdf': {
    get: { tags: ['Constancias (admin)'], summary: 'Descargar el PDF', ...con(idPath), responses: pdf },
  },
  '/configuracion': {
    get: {
      tags: ['Configuración (admin)'],
      summary: 'Datos de la constancia y variables de la plantilla',
      ...conSesion,
      responses: ok('Configuración'),
    },
    put: {
      tags: ['Configuración (admin)'],
      summary: 'Guardar (valida las variables de la plantilla)',
      ...conSesion,
      requestBody: cuerpo(configuracion),
      responses: ok('Configuración'),
    },
  },
  '/configuracion/vista-previa': {
    post: {
      tags: ['Configuración (admin)'],
      summary: 'PDF de ejemplo con los datos sin guardar',
      ...conSesion,
      requestBody: cuerpo(configuracion),
      responses: pdf,
    },
  },
  '/configuracion/firma': {
    get: {
      tags: ['Configuración (admin)'],
      summary: 'Imagen de la firma vigente',
      ...conSesion,
      responses: { '200': { description: 'Imagen', content: { 'image/png': {} } } },
    },
    put: {
      tags: ['Configuración (admin)'],
      summary: 'Subir la firma (PNG/JPG en data URL, hasta 500 KB)',
      ...conSesion,
      requestBody: cuerpo({ type: 'object', properties: { imagen: { type: 'string' } } }),
      responses: ok('Configuración'),
    },
  },
};
