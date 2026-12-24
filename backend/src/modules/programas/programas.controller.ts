import type { Request, Response } from 'express';
import { actorDe } from '../../shared/http/actor';
import { idParamDto } from '../../shared/http/dto-comunes';
import { listarProgramasDto, programaDto } from './programas.dto';
import type { ProgramasService } from './programas.service';

export class ProgramasController {
  constructor(private readonly servicio: ProgramasService) {}

  listar = async (req: Request, res: Response) => {
    res.json(await this.servicio.listar(listarProgramasDto.parse(req.query)));
  };

  detalle = async (req: Request, res: Response) => {
    res.json(await this.servicio.detalle(idParamDto.parse(req.params).id));
  };

  crear = async (req: Request, res: Response) => {
    res.status(201).json(await this.servicio.crear(programaDto.parse(req.body), actorDe(req)));
  };

  actualizar = async (req: Request, res: Response) => {
    const { id } = idParamDto.parse(req.params);
    res.json(await this.servicio.actualizar(id, programaDto.parse(req.body), actorDe(req)));
  };
}
