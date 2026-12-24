/**
 * Documento OpenAPI. Cada fase agrega los endpoints de sus módulos.
 * Se sirve en /api/docs (Swagger UI) y /api/docs.json.
 */

import { rutasOpenApiConstancias } from './openapi-constancias';
import { rutasOpenApiEvaluaciones } from './openapi-evaluaciones';
import { rutasOpenApiPrivilegios } from './openapi-privilegios';
import { rutasOpenApiRegistros } from './openapi-registros';

const ref = (nombre: string) => ({ $ref: `#/components/schemas/${nombre}` });
const json = (schema: unknown) => ({ content: { 'application/json': { schema } } });
const cuerpo = (schema: unknown) => ({ required: true, ...json(schema) });
const errores = {
  '400': { description: 'Datos inválidos', ...json(ref('Error')) },
  '401': { description: 'Sin sesión o sesión vencida', ...json(ref('Error')) },
  '403': { description: 'El rol activo no tiene permiso', ...json(ref('Error')) },
  '404': { description: 'No encontrado', ...json(ref('Error')) },
  '409': { description: 'Conflicto (duplicado, inscripción activa existente)', ...json(ref('Error')) },
  '422': { description: 'Regla de negocio', ...json(ref('Error')) },
};
const conSesion = { security: [{ bearer: [] }], parameters: [{ $ref: '#/components/parameters/RolActivo' }] };
const idPath = { name: 'id', in: 'path', required: true, schema: { type: 'integer' } };
const fecha = { type: 'string', format: 'date', example: '2026-09-01' };

export const documentoOpenApi = {
  openapi: '3.1.0',
  info: {
    title: 'Sistema de Residencias — API',
    version: '0.6.3',
    description:
      'API del Sistema de Gestión de Residencias y Fellowships de un departamento de docencia hospitalario (proyecto de portfolio). Todos los datos son ficticios.\n\n' +
      'Para probar desde esta página: `POST /auth/login` con un usuario demo, copiar el token y pegarlo en **Authorize**. ' +
      'El encabezado `X-Rol-Activo` elige el perfil cuando el usuario tiene más de un rol.',
  },
  servers: [{ url: '/api' }],
  components: {
    securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    parameters: {
      RolActivo: {
        name: 'X-Rol-Activo',
        in: 'header',
        required: false,
        description:
          'Perfil con el que opera (ADMIN, DOCENTE o RESIDENTE). Si no se envía, se usa el rol principal.',
        schema: { type: 'string', enum: ['ADMIN', 'DOCENTE', 'RESIDENTE'] },
      },
    },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              codigo: { type: 'string', example: 'VALIDACION' },
              mensaje: { type: 'string' },
              detalles: {},
            },
            required: ['codigo', 'mensaje'],
          },
        },
      },
      Usuario: {
        type: 'object',
        required: [
          'tipoDocumento',
          'numeroDocumento',
          'apellidos',
          'nombres',
          'genero',
          'tratamiento',
          'fechaNacimiento',
          'nacionalidad',
          'email',
          'roles',
          'rolPrincipal',
        ],
        properties: {
          tipoDocumento: { type: 'string', enum: ['DNI', 'PASAPORTE', 'OTRO'] },
          numeroDocumento: { type: 'string', example: '30111222' },
          apellidos: { type: 'string' },
          nombres: { type: 'string' },
          genero: { type: 'string', enum: ['FEMENINO', 'MASCULINO'] },
          tratamiento: { type: 'string', enum: ['Dr.', 'Dra.', 'Lic.', 'Bq.'] },
          matriculaNacional: { type: ['string', 'null'] },
          numeroProfesional: { type: ['string', 'null'], description: 'PF: número de profesional' },
          cuil: { type: ['string', 'null'], example: '27-36123456-7' },
          fechaNacimiento: fecha,
          nacionalidad: { type: 'string' },
          email: { type: 'string', format: 'email' },
          telefono: { type: ['string', 'null'] },
          roles: { type: 'array', items: { type: 'string', enum: ['ADMIN', 'DOCENTE', 'RESIDENTE'] } },
          rolPrincipal: { type: 'string', enum: ['ADMIN', 'DOCENTE', 'RESIDENTE'] },
          inscripcion: {
            type: ['object', 'null'],
            description:
              'Solo en el alta y obligatorio si tiene rol Residente: programa que empieza a cursar',
            properties: {
              programaId: { type: 'integer' },
              anioActual: { type: 'string', example: '1' },
              fechaInicio: fecha,
              fechaFinPrevista: fecha,
            },
          },
        },
      },
      Programa: {
        type: 'object',
        required: ['nombre', 'tipo', 'duracionAnios'],
        properties: {
          nombre: { type: 'string' },
          tipo: { type: 'string', enum: ['RESIDENCIA_BASICA', 'RESIDENCIA_POSTBASICA', 'FELLOWSHIP'] },
          duracionAnios: { type: 'integer' },
          tieneJefeResidentes: { type: 'boolean' },
          servicio: { type: ['string', 'null'] },
          programaBaseId: {
            type: ['integer', 'null'],
            description: 'Programa donde cursa los primeros años',
          },
          aniosEnProgramaBase: { type: 'integer', default: 1 },
          denominacionConstancia: {
            type: ['string', 'null'],
            description: 'Si se omite, se completa según el tipo',
          },
          activo: { type: 'boolean' },
        },
      },
      Inscripcion: {
        type: 'object',
        required: ['residenteId', 'programaId', 'anioActual', 'fechaInicio', 'fechaFinPrevista'],
        properties: {
          residenteId: { type: 'integer' },
          programaId: { type: 'integer' },
          anioActual: { type: 'string', example: '1', description: '"1".."n" o "JR"' },
          fechaInicio: fecha,
          fechaFinPrevista: fecha,
          cohorte: { type: 'integer' },
          cicloIngresoId: { type: ['integer', 'null'], description: 'Si se omite, el ciclo activo' },
        },
      },
    },
  },
  paths: {
    '/salud': {
      get: {
        tags: ['Salud'],
        summary: 'Estado de la API y de la base de datos',
        responses: {
          '200': { description: 'API y base operativas' },
          '503': { description: 'Sin conexión a la base' },
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Autenticación'],
        summary: 'Ingreso con número de documento y contraseña',
        requestBody: cuerpo({
          type: 'object',
          properties: {
            documento: { type: 'string', example: '90000001' },
            password: { type: 'string', example: 'Demo2026!' },
          },
        }),
        responses: {
          '200': {
            description: 'Token JWT',
            ...json({ type: 'object', properties: { token: { type: 'string' } } }),
          },
          '401': errores['401'],
          '429': { description: 'Demasiados intentos' },
        },
      },
    },
    '/demo/usuarios': {
      get: {
        tags: ['Autenticación'],
        summary: 'Demo pública: personas del seed para entrar sin contraseña (solo con DEMO_PUBLICA=true)',
        responses: {
          '200': { description: 'Documento, nombre y perfil de cada persona' },
          '404': errores['404'],
        },
      },
    },
    '/demo/ingresar': {
      post: {
        tags: ['Autenticación'],
        summary: 'Demo pública: ingreso sin contraseña con una persona de la lista',
        requestBody: cuerpo({
          type: 'object',
          properties: { documento: { type: 'string', example: '90000034' } },
        }),
        responses: {
          '200': {
            description: 'Token JWT',
            ...json({ type: 'object', properties: { token: { type: 'string' } } }),
          },
          '404': errores['404'],
        },
      },
    },
    '/auth/recuperar': {
      post: {
        tags: ['Autenticación'],
        summary: '"Olvidé mi contraseña": envía un enlace de un solo uso',
        requestBody: cuerpo({ type: 'object', properties: { documento: { type: 'string' } } }),
        responses: { '200': { description: 'Email enmascarado (null si el documento no está registrado)' } },
      },
    },
    '/auth/token/{token}': {
      get: {
        tags: ['Autenticación'],
        summary: 'Valida un enlace de activación o recuperación',
        parameters: [{ name: 'token', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Tipo de enlace y nombre' },
          '410': { description: 'Enlace usado o vencido' },
        },
      },
    },
    '/auth/definir-password': {
      post: {
        tags: ['Autenticación'],
        summary: 'Activa la cuenta o restablece la contraseña',
        requestBody: cuerpo({
          type: 'object',
          properties: { token: { type: 'string' }, password: { type: 'string' } },
        }),
        responses: {
          '204': { description: 'Contraseña definida' },
          '400': errores['400'],
          '410': { description: 'Enlace usado o vencido' },
        },
      },
    },
    '/me': {
      get: {
        tags: ['Usuario logueado'],
        summary: 'Perfil, roles y programas (el activo primero)',
        ...conSesion,
        responses: { '200': { description: 'Perfil' }, '401': errores['401'] },
      },
    },
    '/me/rol-activo': {
      put: {
        tags: ['Usuario logueado'],
        summary: 'Guarda el perfil elegido: el próximo ingreso empieza con ese perfil',
        ...conSesion,
        requestBody: cuerpo({
          type: 'object',
          properties: { rol: { type: 'string', enum: ['ADMIN', 'DOCENTE', 'RESIDENTE'] } },
        }),
        responses: { '204': { description: 'Guardado' }, '403': errores['403'] },
      },
    },
    '/me/pendientes': {
      get: {
        tags: ['Usuario logueado'],
        summary: 'Contadores de los badges del inicio, según el rol activo',
        ...conSesion,
        responses: { '200': { description: 'Contadores' } },
      },
    },
    '/usuarios': {
      get: {
        tags: ['Usuarios (admin)'],
        summary: 'Listado con búsqueda y filtros',
        ...conSesion,
        parameters: [
          ...conSesion.parameters,
          {
            name: 'q',
            in: 'query',
            schema: { type: 'string' },
            description: 'Apellido, nombre, documento o email',
          },
          { name: 'rol', in: 'query', schema: { type: 'string', enum: ['ADMIN', 'DOCENTE', 'RESIDENTE'] } },
          {
            name: 'programaId',
            in: 'query',
            schema: { type: 'integer' },
            description: 'Cursa o enseña en ese programa',
          },
          { name: 'activo', in: 'query', schema: { type: 'boolean' } },
          { name: 'pagina', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'porPagina', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: { '200': { description: 'Página de usuarios' }, '403': errores['403'] },
      },
      post: {
        tags: ['Usuarios (admin)'],
        summary: 'Alta de persona con roles; envía el mail de activación',
        ...conSesion,
        requestBody: cuerpo(ref('Usuario')),
        responses: { '201': { description: 'Usuario creado' }, '400': errores['400'], '409': errores['409'] },
      },
    },
    '/usuarios/{id}': {
      get: {
        tags: ['Usuarios (admin)'],
        summary: 'Detalle con trayectoria de programas',
        ...conSesion,
        parameters: [...conSesion.parameters, idPath],
        responses: { '200': { description: 'Detalle' }, '404': errores['404'] },
      },
      put: {
        tags: ['Usuarios (admin)'],
        summary: 'Modificación de datos y roles',
        ...conSesion,
        parameters: [...conSesion.parameters, idPath],
        requestBody: cuerpo(ref('Usuario')),
        responses: { '200': { description: 'Usuario actualizado' }, '422': errores['422'] },
      },
    },
    '/usuarios/{id}/activo': {
      patch: {
        tags: ['Usuarios (admin)'],
        summary: 'Activar o desactivar (baja lógica)',
        ...conSesion,
        parameters: [...conSesion.parameters, idPath],
        requestBody: cuerpo({ type: 'object', properties: { activo: { type: 'boolean' } } }),
        responses: { '204': { description: 'Hecho' }, '422': errores['422'] },
      },
    },
    '/usuarios/{id}/reenviar-activacion': {
      post: {
        tags: ['Usuarios (admin)'],
        summary: 'Reenvía el mail de activación',
        ...conSesion,
        parameters: [...conSesion.parameters, idPath],
        responses: { '204': { description: 'Enviado' }, '422': errores['422'] },
      },
    },
    '/usuarios/importacion/analisis': {
      post: {
        tags: ['Usuarios (admin)'],
        summary: 'Vista previa de la importación de la nómina (no guarda nada)',
        description:
          'Columnas: ESPECIALIDAD, CARGO (R1…R4, JR o 1°, 2°, 3°), APELLIDOS Y NOMBRES ("Apellido, Nombre"), DNI, MN, PF, CUIL, FECHA DE NACIMIENTO, CORREO ELECTRÓNICO, TELÉFONO, GÉNERO (F/M). Separador ";", "," o tabulación.',
        ...conSesion,
        requestBody: cuerpo({
          type: 'object',
          properties: {
            contenido: { type: 'string', description: 'Texto del CSV' },
            mapeo: {
              type: 'object',
              additionalProperties: { type: 'integer' },
              description: 'Especialidad no reconocida → programaId',
            },
          },
        }),
        responses: {
          '200': {
            description: 'Filas con estado LISTA, ERROR o EXISTENTE, especialidades a resolver y resumen',
          },
        },
      },
    },
    '/usuarios/importacion': {
      post: {
        tags: ['Usuarios (admin)'],
        summary: 'Importa las filas listas (residentes con su programa); no envía correos',
        ...conSesion,
        requestBody: cuerpo({
          type: 'object',
          properties: { contenido: { type: 'string' }, mapeo: { type: 'object' } },
        }),
        responses: { '201': { description: 'Cantidad creada y filas omitidas' }, '422': errores['422'] },
      },
    },
    '/avisos': {
      get: {
        tags: ['Avisos (admin)'],
        summary: 'Cantidad de residentes con cada pendiente',
        ...conSesion,
        responses: { '200': { description: 'Resumen por tipo' } },
      },
    },
    '/avisos/historial': {
      get: {
        tags: ['Avisos (admin)'],
        summary: 'Últimos 50 avisos enviados',
        ...conSesion,
        responses: { '200': { description: 'Historial' } },
      },
    },
    '/avisos/{tipo}': {
      get: {
        tags: ['Avisos (admin)'],
        summary: 'Residentes que recibirían el aviso',
        ...conSesion,
        parameters: [
          ...conSesion.parameters,
          {
            name: 'tipo',
            in: 'path',
            required: true,
            schema: { type: 'string', enum: ['ACTIVACION', 'EVALUACIONES', 'PRIVILEGIOS'] },
          },
        ],
        responses: { '200': { description: 'Destinatarios con su pendiente y último aviso' } },
      },
      post: {
        tags: ['Avisos (admin)'],
        summary: 'Envía el aviso (uno por día por residente y tipo)',
        ...conSesion,
        parameters: [
          ...conSesion.parameters,
          {
            name: 'tipo',
            in: 'path',
            required: true,
            schema: { type: 'string', enum: ['ACTIVACION', 'EVALUACIONES', 'PRIVILEGIOS'] },
          },
        ],
        requestBody: cuerpo({
          type: 'object',
          properties: { usuarioIds: { type: 'array', items: { type: 'integer' } } },
        }),
        responses: { '200': { description: 'Enviados y omitidos con motivo' } },
      },
    },
    '/programas': {
      get: {
        tags: ['Programas (admin)'],
        summary: 'Listado con docentes e inscripciones activas',
        ...conSesion,
        responses: { '200': { description: 'Programas' } },
      },
      post: {
        tags: ['Programas (admin)'],
        summary: 'Alta de programa',
        ...conSesion,
        requestBody: cuerpo(ref('Programa')),
        responses: { '201': { description: 'Creado' }, '409': errores['409'], '422': errores['422'] },
      },
    },
    '/programas/{id}': {
      get: {
        tags: ['Programas (admin)'],
        summary: 'Detalle',
        ...conSesion,
        parameters: [...conSesion.parameters, idPath],
        responses: { '200': { description: 'Programa' } },
      },
      put: {
        tags: ['Programas (admin)'],
        summary: 'Modificación',
        ...conSesion,
        parameters: [...conSesion.parameters, idPath],
        requestBody: cuerpo(ref('Programa')),
        responses: { '200': { description: 'Actualizado' }, '422': errores['422'] },
      },
    },
    '/inscripciones': {
      get: {
        tags: ['Inscripciones (admin)'],
        summary: 'Listado con filtros por programa, estado y residente',
        ...conSesion,
        responses: { '200': { description: 'Página de inscripciones' } },
      },
      post: {
        tags: ['Inscripciones (admin)'],
        summary:
          'Nuevo programa para un residente sin inscripción activa (ej. fellowship después de la básica)',
        ...conSesion,
        requestBody: cuerpo(ref('Inscripcion')),
        responses: { '201': { description: 'Creada' }, '409': errores['409'], '422': errores['422'] },
      },
    },
    '/inscripciones/{id}/egreso': {
      post: {
        tags: ['Inscripciones (admin)'],
        summary: 'Registra el egreso',
        ...conSesion,
        parameters: [...conSesion.parameters, idPath],
        requestBody: cuerpo({ type: 'object', properties: { fechaFinReal: fecha } }),
        responses: { '200': { description: 'Egresada' } },
      },
    },
    '/inscripciones/{id}/baja': {
      post: {
        tags: ['Inscripciones (admin)'],
        summary: 'Da de baja con fecha y motivo',
        ...conSesion,
        parameters: [...conSesion.parameters, idPath],
        requestBody: cuerpo({ type: 'object', properties: { fecha, motivo: { type: 'string' } } }),
        responses: { '200': { description: 'Dada de baja' } },
      },
    },
    '/correos': {
      get: {
        tags: ['Correos (admin)'],
        summary: 'Bandeja "Correos enviados (demo)"',
        ...conSesion,
        responses: { '200': { description: 'Últimos 100 correos' } },
      },
    },
    '/referencias/plantillas-registro': {
      get: {
        tags: ['Referencias'],
        summary: 'Plantillas de registro activas',
        ...conSesion,
        responses: { '200': { description: 'Plantillas' } },
      },
    },
    '/referencias/ciclos': {
      get: {
        tags: ['Referencias'],
        summary: 'Ciclos lectivos',
        ...conSesion,
        responses: { '200': { description: 'Ciclos' } },
      },
    },
    ...rutasOpenApiRegistros,
    ...rutasOpenApiEvaluaciones,
    ...rutasOpenApiConstancias,
    ...rutasOpenApiPrivilegios,
  },
};
