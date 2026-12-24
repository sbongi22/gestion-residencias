import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { actorDe } from '../../shared/http/actor';
import type { DemoService } from './demo.service';

const ingresoDto = z.object({ documento: z.string().trim().min(1).max(20) });

/** Rutas públicas de la demo: lista de personas para probar e ingreso sin contraseña. */
export function rutasDemo(servicio: DemoService, limitador: RequestHandler): Router {
  const router = Router();
  router.get('/usuarios', async (_req, res) => {
    res.json(await servicio.usuarios());
  });
  router.post('/ingresar', limitador, async (req, res) => {
    const { documento } = ingresoDto.parse(req.body);
    res.json(await servicio.ingresar(documento, actorDe(req)));
  });
  return router;
}
