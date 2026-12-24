import type { Request, Response } from 'express';
import { actorDe } from '../../shared/http/actor';
import { idParamDto } from '../../shared/http/dto-comunes';
import {
  bajaDto,
  crearInscripcionDto,
  egresarDto,
  egresoMasivoDto,
  listarInscripcionesDto,
  proximoJrDto,
} from './inscripciones.dto';
import type { InscripcionesService } from './inscripciones.service';

export class InscripcionesController {
  constructor(private readonly servicio: InscripcionesService) {}

  listar = async (req: Request, res: Response) => {
    res.json(await this.servicio.listar(listarInscripcionesDto.parse(req.query)));
  };

  detalle = async (req: Request, res: Response) => {
    res.json(await this.servicio.detalle(idParamDto.parse(req.params).id));
  };

  crear = async (req: Request, res: Response) => {
    res.status(201).json(await this.servicio.crear(crearInscripcionDto.parse(req.body), actorDe(req)));
  };

  egresar = async (req: Request, res: Response) => {
    const { id } = idParamDto.parse(req.params);
    res.json(await this.servicio.egresar(id, egresarDto.parse(req.body).fechaFinReal, actorDe(req)));
  };

  egresarVarios = async (req: Request, res: Response) => {
    const { inscripcionIds, fechaFinReal } = egresoMasivoDto.parse(req.body);
    res.json(await this.servicio.egresarVarios(inscripcionIds, fechaFinReal, actorDe(req)));
  };

  candidatasAEgreso = async (_req: Request, res: Response) => {
    res.json(await this.servicio.candidatasAEgreso());
  };

  marcarProximoJR = async (req: Request, res: Response) => {
    const { id } = idParamDto.parse(req.params);
    res.json(await this.servicio.marcarProximoJR(id, proximoJrDto.parse(req.body).proximoJR, actorDe(req)));
  };

  darDeBaja = async (req: Request, res: Response) => {
    const { id } = idParamDto.parse(req.params);
    const { fecha, motivo } = bajaDto.parse(req.body);
    res.json(await this.servicio.darDeBaja(id, fecha, motivo, actorDe(req)));
  };
}
