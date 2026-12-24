import { Router, type Request, type Response } from 'express';
import { actorDe } from '../../shared/http/actor';
import { proximoCicloDto } from './ciclo-lectivo.dto';
import type { CicloLectivoService } from './ciclo-lectivo.service';

/** Admin: ciclo activo, fechas del próximo e historial. */
export function rutasCicloLectivo(s: CicloLectivoService): Router {
  const r = Router();
  r.get('/', async (_req: Request, res: Response) => {
    res.json(await s.ciclos());
  });
  r.put('/proximo', async (req: Request, res: Response) => {
    res.json(await s.guardarProximo(proximoCicloDto.parse(req.body), actorDe(req)));
  });
  return r;
}
