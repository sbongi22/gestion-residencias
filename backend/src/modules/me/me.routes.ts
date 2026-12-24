import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { authDe } from '../../shared/middlewares/autenticacion';
import type { MeService } from './me.service';

export class MeController {
  constructor(private readonly servicio: MeService) {}

  perfil = async (req: Request, res: Response) => {
    res.json(await this.servicio.perfil(authDe(req).usuarioId));
  };

  guardarRolActivo = async (req: Request, res: Response) => {
    const { usuarioId, roles } = authDe(req);
    const { rol } = z.object({ rol: z.enum(['ADMIN', 'DOCENTE', 'RESIDENTE']) }).parse(req.body);
    await this.servicio.guardarRolActivo(usuarioId, roles, rol);
    res.status(204).end();
  };

  pendientes = async (req: Request, res: Response) => {
    const { usuarioId, rolActivo } = authDe(req);
    res.json(await this.servicio.pendientes(usuarioId, rolActivo));
  };
}

/** Datos del usuario logueado: perfil, programas y contadores de pendientes del rol activo. */
export function rutasMe(controller: MeController): Router {
  const router = Router();
  router.get('/', controller.perfil);
  router.get('/pendientes', controller.pendientes);
  router.put('/rol-activo', controller.guardarRolActivo);
  return router;
}
