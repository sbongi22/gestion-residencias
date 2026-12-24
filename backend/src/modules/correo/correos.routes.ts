import { Router, type Request, type Response } from 'express';
import type { CorreoRepository } from './correo.repository';

/** Bandeja "Correos enviados (demo)" del admin (solo lectura: el controller va directo al repositorio). */
export class CorreosController {
  constructor(private readonly repositorio: CorreoRepository) {}

  listar = async (_req: Request, res: Response) => {
    res.json(await this.repositorio.listar(100));
  };
}

export function rutasCorreos(controller: CorreosController): Router {
  const router = Router();
  router.get('/', controller.listar);
  return router;
}
