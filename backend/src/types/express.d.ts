import type { Rol } from '../generated/prisma/enums';

declare global {
  namespace Express {
    interface Request {
      /** Query y params ya validados por el middleware `validar`. */
      validado?: { query?: unknown; params?: unknown };
      /** Usuario autenticado y rol con el que está operando (lo completa `autenticar`). */
      auth?: {
        usuarioId: number;
        roles: Rol[];
        rolActivo: Rol;
      };
    }
  }
}

export {};
