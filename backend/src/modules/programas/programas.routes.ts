import { Router } from 'express';
import type { ProgramasController } from './programas.controller';

/** ABM de programas (solo admin). Los docentes se asignan desde cada usuario. */
export function rutasProgramas(controller: ProgramasController): Router {
  const router = Router();
  router.get('/', controller.listar);
  router.post('/', controller.crear);
  router.get('/:id', controller.detalle);
  router.put('/:id', controller.actualizar);
  return router;
}
