/** Endpoints de la Fase 2: registro de procedimientos, bandeja docente, plantillas y listados. */

const json = (schema: unknown) => ({ content: { 'application/json': { schema } } });
const cuerpo = (schema: unknown) => ({ required: true, ...json(schema) });
const conSesion = { security: [{ bearer: [] }], parameters: [{ $ref: '#/components/parameters/RolActivo' }] };
const idPath = { name: 'id', in: 'path', required: true, schema: { type: 'integer' } };
const fecha = { type: 'string', format: 'date', example: '2026-11-20' };
const estado = {
  type: 'string',
  enum: ['PENDIENTE', 'VALIDADO'],
  description: 'PENDIENTE = a validar por docente',
};
const q = (name: string, schema: unknown, description?: string) => ({
  name,
  in: 'query',
  required: false,
  schema,
  description,
});
const conId = (...extra: object[]) => ({
  ...conSesion,
  parameters: [...conSesion.parameters, idPath, ...extra],
});
const conQuery = (...extra: object[]) => ({ ...conSesion, parameters: [...conSesion.parameters, ...extra] });

const registroBody = cuerpo({
  type: 'object',
  required: ['fechaDesde', 'valores'],
  properties: {
    inscripcionId: { type: 'integer', description: 'Por defecto, la inscripción activa' },
    fechaDesde: fecha,
    fechaHasta: { ...fecha, nullable: true, description: 'Opcional: para cargar un período' },
    valores: {
      type: 'object',
      additionalProperties: { type: ['string', 'number', 'boolean', 'null'] },
      example: { '1': 'Cirugías', '2': 'Principal', '4': 'Colecistectomía' },
      description: '{ idCampo: valor }. Los campos ocultos por condiciones se descartan.',
    },
  },
});

const filtros = [
  q('programaId', { type: 'integer' }, 'Programa responsable (servicio)'),
  q('residenteId', { type: 'integer' }),
  q('buscar', { type: 'string' }, 'DNI, apellido o nombre'),
  q('estado', estado),
  q('desde', fecha),
  q('hasta', fecha),
];

const plantillaBody = cuerpo({
  type: 'object',
  required: ['nombre'],
  properties: {
    nombre: { type: 'string' },
    descripcion: { type: 'string', nullable: true },
    secciones: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          titulo: { type: 'string' },
          campos: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'integer', description: 'Presente si el campo ya existe' },
                clave: { type: 'string', example: 'tipo_procedimiento' },
                etiqueta: { type: 'string' },
                tipo: { type: 'string', enum: ['NUMERO', 'TEXTO', 'TEXTO_LARGO', 'DESPLEGABLE', 'SI_NO'] },
                obligatorio: { type: 'boolean' },
                sensible: { type: 'boolean' },
                esProcedimiento: { type: 'boolean' },
                ayuda: { type: 'string', nullable: true },
                opciones: { type: 'array', items: { type: 'string' } },
                activo: { type: 'boolean' },
                condicionClave: { type: 'string', nullable: true },
                condicionValores: { type: 'array', items: { type: 'string' } },
              },
            },
          },
        },
      },
    },
  },
});

const archivo = (tipo: string) => ({ '200': { description: 'Archivo', content: { [tipo]: {} } } });

export const rutasOpenApiRegistros = {
  '/registros/formulario': {
    get: {
      tags: ['Registros (residente)'],
      summary: 'Plantilla del programa responsable y período de la inscripción',
      ...conQuery(q('inscripcionId', { type: 'integer' })),
      responses: { '200': { description: 'Formulario' } },
    },
  },
  '/registros': {
    get: {
      tags: ['Registros (residente)'],
      summary: 'Mis registros (sin datos sensibles en el listado)',
      ...conQuery(q('inscripcionId', { type: 'integer' }), q('estado', estado)),
      responses: { '200': { description: 'Listado' } },
    },
    post: {
      tags: ['Registros (residente)'],
      summary: 'Nuevo registro (Registro Nº correlativo por residente)',
      ...conSesion,
      requestBody: registroBody,
      responses: { '201': { description: 'Creado, queda PENDIENTE' } },
    },
  },
  '/registros/{id}': {
    get: {
      tags: ['Registros (residente)'],
      summary: 'Detalle propio',
      ...conId(),
      responses: { '200': { description: 'Detalle' } },
    },
    put: {
      tags: ['Registros (residente)'],
      summary: 'Editar un registro que todavía no se validó',
      ...conId(),
      requestBody: registroBody,
      responses: { '200': { description: 'Actualizado' } },
    },
  },
  '/validacion/residentes': {
    get: {
      tags: ['Validación (docente)'],
      summary: 'Residentes de mis programas con los registros que faltan validar (el JR no tiene acceso)',
      ...conSesion,
      responses: { '200': { description: 'Bandeja' } },
    },
  },
  '/validacion/residentes/{id}/registros': {
    get: {
      tags: ['Validación (docente)'],
      summary: 'Registros de un residente en mis programas',
      ...conId(q('estado', estado)),
      responses: { '200': { description: 'Registros' } },
    },
  },
  '/validacion/registros/{id}': {
    get: {
      tags: ['Validación (docente)'],
      summary: 'Detalle con el paciente (la consulta queda auditada)',
      ...conId(),
      responses: { '200': { description: 'Detalle' } },
    },
  },
  '/validacion/registros/validar': {
    post: {
      tags: ['Validación (docente)'],
      summary: 'Validar seleccionados (todos o ninguno)',
      ...conSesion,
      requestBody: cuerpo({
        type: 'object',
        properties: { ids: { type: 'array', items: { type: 'integer' } } },
      }),
      responses: { '200': { description: '{ validados }' } },
    },
  },
  '/plantillas-registro': {
    get: {
      tags: ['Plantillas (admin)'],
      summary: 'Plantillas con sus programas',
      ...conSesion,
      responses: { '200': { description: 'Listado' } },
    },
    post: {
      tags: ['Plantillas (admin)'],
      summary: 'Nueva plantilla',
      ...conSesion,
      requestBody: plantillaBody,
      responses: { '201': { description: 'Creada' } },
    },
  },
  '/plantillas-registro/{id}': {
    get: {
      tags: ['Plantillas (admin)'],
      summary: 'Estructura completa para el editor',
      ...conId(),
      responses: { '200': { description: 'Plantilla' } },
    },
    put: {
      tags: ['Plantillas (admin)'],
      summary: 'Guardar estructura (los campos quitados con registros se desactivan)',
      ...conId(),
      requestBody: plantillaBody,
      responses: { '200': { description: 'Guardada' } },
    },
  },
  '/plantillas-registro/{id}/duplicar': {
    post: {
      tags: ['Plantillas (admin)'],
      summary: 'Duplicar',
      ...conId(),
      requestBody: cuerpo({ type: 'object', properties: { nombre: { type: 'string' } } }),
      responses: { '201': { description: 'Copia creada' } },
    },
  },
  '/plantillas-registro/{id}/programas': {
    put: {
      tags: ['Plantillas (admin)'],
      summary: 'Asignar a programas (los que la dejan vuelven a la General)',
      ...conId(),
      requestBody: cuerpo({
        type: 'object',
        properties: { programaIds: { type: 'array', items: { type: 'integer' } } },
      }),
      responses: { '200': { description: 'Asignada' } },
    },
  },
  '/listados/registros': {
    get: {
      tags: ['Listados (admin)'],
      summary: 'Registros con filtros, paginado',
      ...conQuery(...filtros, q('pagina', { type: 'integer' }), q('porPagina', { type: 'integer' })),
      responses: { '200': { description: 'Página' } },
    },
  },
  '/listados/registros/exportar': {
    get: {
      tags: ['Listados (admin)'],
      summary:
        'Varios registros en un PDF o CSV (máx. 500). Sin pacientes salvo incluirSensibles=true (solo PDF)',
      ...conQuery(
        ...filtros,
        q('formato', { type: 'string', enum: ['pdf', 'csv'] }),
        q('unoPorPagina', { type: 'boolean' }),
        q('incluirSensibles', { type: 'boolean' }),
      ),
      responses: archivo('application/pdf'),
    },
  },
  '/listados/registros/{id}': {
    get: {
      tags: ['Listados (admin)'],
      summary: 'Detalle (auditado si tiene datos sensibles)',
      ...conId(),
      responses: { '200': { description: 'Detalle' } },
    },
  },
  '/listados/registros/{id}/pdf': {
    get: {
      tags: ['Listados (admin)'],
      summary: 'PDF individual (formato institucional)',
      ...conId(),
      responses: archivo('application/pdf'),
    },
  },
};
