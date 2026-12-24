import { Router } from 'express';
import type { SaludController } from './salud.controller';

export function rutasSalud(controller: SaludController): Router {
  const router = Router();

  /**
   * @openapi GET /salud — estado de la API y de la conexión a la base.
   */
  router.get('/', controller.consultar);

  return router;
}
