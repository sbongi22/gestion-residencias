import { Router } from 'express';
import type { UsuariosController } from './usuarios.controller';

/** ABM de usuarios (solo admin; el control de rol se aplica al montar el router). */
export function rutasUsuarios(controller: UsuariosController): Router {
  const router = Router();
  router.get('/', controller.listar);
  router.post('/', controller.crear);
  router.get('/:id', controller.detalle);
  router.put('/:id', controller.actualizar);
  router.patch('/:id/activo', controller.cambiarActivo);
  router.post('/:id/reenviar-activacion', controller.reenviarActivacion);
  return router;
}
