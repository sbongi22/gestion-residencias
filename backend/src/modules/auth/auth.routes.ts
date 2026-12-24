import { Router, type RequestHandler } from 'express';
import type { AuthController } from './auth.controller';

/** Rutas públicas de autenticación. `limitador` frena intentos repetidos de login. */
export function rutasAuth(controller: AuthController, limitador: RequestHandler): Router {
  const router = Router();
  router.post('/login', limitador, controller.login);
  router.post('/recuperar', limitador, controller.recuperar);
  router.get('/token/:token', controller.consultarToken);
  router.post('/definir-password', limitador, controller.definirPassword);
  return router;
}
