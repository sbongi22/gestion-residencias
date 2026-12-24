import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { TableroService } from './tablero.service';

const consultaDto = z.object({ turnoId: z.coerce.number().int().positive().optional() });

/** Tablero de seguimiento (solo admin). */
export function rutasTablero(servicio: TableroService): Router {
  const router = Router();
  router.get('/', async (req: Request, res: Response) => {
    res.json(await servicio.tablero(consultaDto.parse(req.query).turnoId));
  });
  return router;
}
