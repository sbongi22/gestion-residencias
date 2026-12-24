import type { Request } from 'express';
import type { Actor } from '../events/bus-eventos';

/** Actor de la request para la auditoría (usuario, rol activo e IP). */
export function actorDe(req: Request): Actor {
  return {
    usuarioId: req.auth?.usuarioId ?? null,
    rolActivo: req.auth?.rolActivo ?? null,
    ip: req.ip,
  };
}
