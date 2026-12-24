import { Router } from 'express';
import type { InscripcionesController } from './inscripciones.controller';

/**
 * Inscripciones: nuevo programa para un residente existente, egreso y baja (solo admin).
 * El cambio de año es automático para todos al iniciar el ciclo lectivo; el egreso es manual.
 */
export function rutasInscripciones(controller: InscripcionesController): Router {
  const router = Router();
  router.get('/', controller.listar);
  router.post('/', controller.crear);
  router.get('/egresos', controller.candidatasAEgreso);
  router.post('/egresos', controller.egresarVarios);
  router.get('/:id', controller.detalle);
  router.post('/:id/egreso', controller.egresar);
  router.post('/:id/baja', controller.darDeBaja);
  router.put('/:id/proximo-jr', controller.marcarProximoJR);
  return router;
}
