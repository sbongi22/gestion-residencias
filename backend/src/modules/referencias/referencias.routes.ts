import { Router, type Request, type Response } from 'express';
import type { ReferenciasRepository } from './referencias.repository';

/** Datos de solo lectura para formularios (sin reglas de negocio: el controller va directo al repositorio). */
export class ReferenciasController {
  constructor(private readonly repositorio: ReferenciasRepository) {}

  plantillasRegistro = async (_req: Request, res: Response) => {
    res.json(await this.repositorio.plantillasRegistro());
  };

  ciclos = async (_req: Request, res: Response) => {
    res.json(await this.repositorio.ciclos());
  };
}

export function rutasReferencias(controller: ReferenciasController): Router {
  const router = Router();
  router.get('/plantillas-registro', controller.plantillasRegistro);
  router.get('/ciclos', controller.ciclos);
  return router;
}
