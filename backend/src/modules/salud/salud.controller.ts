import type { Request, Response } from 'express';
import type { SaludService } from './salud.service';

export class SaludController {
  constructor(private readonly servicio: SaludService) {}

  consultar = async (_req: Request, res: Response): Promise<void> => {
    const salud = await this.servicio.consultar();
    res.status(salud.estado === 'ok' ? 200 : 503).json(salud);
  };
}
