import type { Request, Response } from 'express';
import { actorDe } from '../../shared/http/actor';
import type { AuthService } from './auth.service';
import { definirPasswordDto, loginDto, recuperarDto, tokenParamDto } from './auth.dto';

export class AuthController {
  constructor(private readonly servicio: AuthService) {}

  login = async (req: Request, res: Response) => {
    res.json(await this.servicio.login(loginDto.parse(req.body), actorDe(req)));
  };

  recuperar = async (req: Request, res: Response) => {
    const { documento } = recuperarDto.parse(req.body);
    res.json(await this.servicio.solicitarRecuperacion(documento, actorDe(req)));
  };

  consultarToken = async (req: Request, res: Response) => {
    const { token } = tokenParamDto.parse(req.params);
    res.json(await this.servicio.consultarToken(token));
  };

  definirPassword = async (req: Request, res: Response) => {
    await this.servicio.definirPassword(definirPasswordDto.parse(req.body), actorDe(req));
    res.status(204).end();
  };
}
