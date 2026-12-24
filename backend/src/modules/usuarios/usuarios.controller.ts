import type { Request, Response } from 'express';
import { actorDe } from '../../shared/http/actor';
import { idParamDto } from '../../shared/http/dto-comunes';
import { cambiarActivoDto, crearUsuarioDto, listarUsuariosDto, usuarioDto } from './usuarios.dto';
import type { UsuariosService } from './usuarios.service';

export class UsuariosController {
  constructor(private readonly servicio: UsuariosService) {}

  listar = async (req: Request, res: Response) => {
    res.json(await this.servicio.listar(listarUsuariosDto.parse(req.query)));
  };

  detalle = async (req: Request, res: Response) => {
    res.json(await this.servicio.detalle(idParamDto.parse(req.params).id));
  };

  crear = async (req: Request, res: Response) => {
    res.status(201).json(await this.servicio.crear(crearUsuarioDto.parse(req.body), actorDe(req)));
  };

  actualizar = async (req: Request, res: Response) => {
    const { id } = idParamDto.parse(req.params);
    res.json(await this.servicio.actualizar(id, usuarioDto.parse(req.body), actorDe(req)));
  };

  cambiarActivo = async (req: Request, res: Response) => {
    const { id } = idParamDto.parse(req.params);
    await this.servicio.cambiarActivo(id, cambiarActivoDto.parse(req.body).activo, actorDe(req));
    res.status(204).end();
  };

  reenviarActivacion = async (req: Request, res: Response) => {
    await this.servicio.reenviarActivacion(idParamDto.parse(req.params).id, actorDe(req));
    res.status(204).end();
  };
}
