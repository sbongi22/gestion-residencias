import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

type Origen = 'body' | 'query' | 'params';

/**
 * Valida y normaliza una parte de la request con un DTO de zod.
 * Si falla, el ZodError llega al middleware global de errores.
 */
export function validar(esquema: ZodType, origen: Origen = 'body'): RequestHandler {
  return (req, _res, next) => {
    const datos = esquema.parse(req[origen]);
    if (origen === 'body') {
      req.body = datos;
    } else {
      // En Express 5 req.query y req.params son de solo lectura: guardamos el resultado aparte.
      req.validado = { ...req.validado, [origen]: datos };
    }
    next();
  };
}
