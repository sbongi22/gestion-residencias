import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { actorDe } from '../../shared/http/actor';
import type { AvisosService } from './avisos.service';

const tipoDto = z.object({
  tipo: z.enum([
    'ACTIVACION',
    'EVALUACIONES',
    'PRIVILEGIOS',
    'DOCENTE_EVALUACIONES',
    'DOCENTE_REGISTROS',
    'DOCENTE_PRIVILEGIOS',
  ]),
});
const envioDto = z.object({
  usuarioIds: z.array(z.number().int().positive()).min(1, 'Elegí al menos un destinatario'),
});

export class AvisosController {
  constructor(private readonly servicio: AvisosService) {}

  resumen = async (_req: Request, res: Response) => {
    res.json(await this.servicio.resumen());
  };

  historial = async (_req: Request, res: Response) => {
    res.json(await this.servicio.historial());
  };

  destinatarios = async (req: Request, res: Response) => {
    res.json(await this.servicio.destinatarios(tipoDto.parse(req.params).tipo));
  };

  enviar = async (req: Request, res: Response) => {
    const { tipo } = tipoDto.parse(req.params);
    const { usuarioIds } = envioDto.parse(req.body);
    res.json(await this.servicio.enviar(tipo, usuarioIds, actorDe(req)));
  };
}

/** Avisos y recordatorios a residentes y docentes (solo admin). */
export function rutasAvisos(controller: AvisosController): Router {
  const router = Router();
  router.get('/', controller.resumen);
  router.get('/historial', controller.historial);
  router.get('/:tipo', controller.destinatarios);
  router.post('/:tipo', controller.enviar);
  return router;
}
