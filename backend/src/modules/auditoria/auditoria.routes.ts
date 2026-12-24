import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type { AuditoriaService } from './auditoria.service';

const fechaIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida')
  .optional()
  .or(z.literal('').transform(() => undefined));
const textoOpcional = z
  .string()
  .trim()
  .max(100)
  .optional()
  .transform((v) => v || undefined);

const consultaDto = z.object({
  desde: fechaIso,
  hasta: fechaIso,
  usuario: textoOpcional,
  accion: textoOpcional,
  entidad: textoOpcional,
  pagina: z.coerce.number().int().min(1).default(1),
  tamanio: z.coerce.number().int().min(10).max(100).default(25),
});

/** Consulta de auditoría (solo admin). */
export function rutasAuditoria(servicio: AuditoriaService): Router {
  const router = Router();
  router.get('/', async (req: Request, res: Response) => {
    res.json(await servicio.consultar(consultaDto.parse(req.query)));
  });
  router.get('/filtros', async (_req: Request, res: Response) => {
    res.json(await servicio.filtros());
  });
  return router;
}
