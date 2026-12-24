import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../errors/app-error';
import { respuestaError } from '../http/respuesta-error';

/** 404 para rutas de la API que no existen. */
export const rutaNoEncontrada: RequestHandler = (req, res) => {
  res.status(404).json(respuestaError('RUTA_NO_ENCONTRADA', `No existe ${req.method} ${req.originalUrl}`));
};

/** Middleware global: toda excepción termina acá y sale con el mismo formato. */
export const manejoErrores: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json(respuestaError(err.codigo, err.message, err.detalles));
    return;
  }

  if (err instanceof ZodError) {
    const detalles = err.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message }));
    res.status(400).json(respuestaError('VALIDACION', 'Hay datos inválidos en la solicitud', detalles));
    return;
  }

  // Violación de restricción única de Prisma
  if (typeof err === 'object' && err !== null && 'code' in err && err.code === 'P2002') {
    res.status(409).json(respuestaError('CONFLICTO', 'Ya existe un registro con esos datos'));
    return;
  }

  console.error(err);
  res.status(500).json(respuestaError('ERROR_INTERNO', 'Ocurrió un error inesperado'));
};
