import type { Request, RequestHandler } from 'express';
import type { Rol } from '../../generated/prisma/enums';
import type { ServicioJwt } from '../auth/seguridad';
import { AppError } from '../errors/app-error';

/** Encabezado con el que el frontend indica el perfil activo ("Ver como: Residente | Docente"). */
export const ENCABEZADO_ROL_ACTIVO = 'x-rol-activo';

const ROLES: readonly Rol[] = ['ADMIN', 'DOCENTE', 'RESIDENTE'];

export interface UsuarioAutenticable {
  id: number;
  activo: boolean;
  roles: { rol: Rol; esPrincipal: boolean }[];
}

export interface FuenteUsuarios {
  buscarParaAutenticar(id: number): Promise<UsuarioAutenticable | null>;
}

/**
 * Verifica el JWT y el rol activo en cada request. Los roles se leen de la base,
 * así un cambio de roles o una baja tienen efecto inmediato.
 */
export function autenticar(jwt: ServicioJwt, usuarios: FuenteUsuarios): RequestHandler {
  return async (req, _res, next) => {
    const encabezado = req.headers.authorization ?? '';
    const [esquema, token] = encabezado.split(' ');
    if (esquema !== 'Bearer' || !token) throw AppError.noAutenticado();

    const usuarioId = jwt.verificar(token);
    if (!usuarioId) throw AppError.noAutenticado('La sesión venció. Volvé a iniciar sesión.');

    const usuario = await usuarios.buscarParaAutenticar(usuarioId);
    if (!usuario?.activo) throw AppError.noAutenticado('El usuario no está activo');

    const roles = usuario.roles.map((r) => r.rol);
    const principal = usuario.roles.find((r) => r.esPrincipal)?.rol ?? roles[0];
    const pedido = req.header(ENCABEZADO_ROL_ACTIVO)?.toUpperCase();

    let rolActivo: Rol = principal;
    if (pedido) {
      if (!ROLES.includes(pedido as Rol) || !roles.includes(pedido as Rol)) {
        throw AppError.sinPermiso('No tenés el perfil con el que querés operar');
      }
      rolActivo = pedido as Rol;
    }

    req.auth = { usuarioId, roles, rolActivo };
    next();
  };
}

/** Exige que el rol activo sea alguno de los indicados. */
export function requiereRol(...permitidos: Rol[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) throw AppError.noAutenticado();
    if (!permitidos.includes(req.auth.rolActivo)) throw AppError.sinPermiso();
    next();
  };
}

/** Datos de autenticación de una request ya pasada por `autenticar`. */
export function authDe(req: Request): NonNullable<Request['auth']> {
  if (!req.auth) throw AppError.noAutenticado();
  return req.auth;
}
