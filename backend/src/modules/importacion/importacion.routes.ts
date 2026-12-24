import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { actorDe } from '../../shared/http/actor';
import type { ImportacionService } from './importacion.service';

const importacionDto = z.object({
  contenido: z.string().min(1, 'El archivo está vacío').max(2_000_000, 'El archivo es demasiado grande'),
  mapeo: z.record(z.string(), z.coerce.number().int().positive()).default({}),
});

export class ImportacionController {
  constructor(private readonly servicio: ImportacionService) {}

  analizar = async (req: Request, res: Response) => {
    const { contenido, mapeo } = importacionDto.parse(req.body);
    res.json(await this.servicio.analizar(contenido, mapeo));
  };

  importar = async (req: Request, res: Response) => {
    const { contenido, mapeo } = importacionDto.parse(req.body);
    res.status(201).json(await this.servicio.importar(contenido, mapeo, actorDe(req)));
  };
}

/** Importación de la nómina de residentes en CSV (solo admin). */
export function rutasImportacion(controller: ImportacionController): Router {
  const router = Router();
  router.post('/analisis', controller.analizar);
  router.post('/', controller.importar);
  return router;
}
