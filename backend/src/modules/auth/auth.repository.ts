import type { PrismaClient } from '../../generated/prisma/client';
import type { Rol, TipoTokenAcceso } from '../../generated/prisma/enums';
import type { FuenteUsuarios, UsuarioAutenticable } from '../../shared/middlewares/autenticacion';

export interface UsuarioCredenciales {
  id: number;
  nombres: string;
  email: string;
  activo: boolean;
  passwordHash: string | null;
  activadoEn: Date | null;
  roles: { rol: Rol; esPrincipal: boolean }[];
}

export interface TokenVigente {
  id: number;
  tipo: TipoTokenAcceso;
  expiraEn: Date;
  usadoEn: Date | null;
  usuario: { id: number; nombres: string; apellidos: string; activo: boolean };
}

export interface AuthRepository extends FuenteUsuarios {
  buscarPorDocumento(numeroDocumento: string): Promise<UsuarioCredenciales | null>;
  registrarAcceso(usuarioId: number): Promise<void>;
  crearToken(usuarioId: number, tipo: TipoTokenAcceso, hash: string, expiraEn: Date): Promise<void>;
  buscarToken(hash: string): Promise<TokenVigente | null>;
  /** Marca el token como usado, define la contraseña e invalida los demás tokens del usuario. */
  usarTokenYDefinirPassword(tokenId: number, usuarioId: number, passwordHash: string): Promise<void>;
}

export class PrismaAuthRepository implements AuthRepository {
  constructor(private readonly prisma: PrismaClient) {}

  buscarPorDocumento(numeroDocumento: string): Promise<UsuarioCredenciales | null> {
    return this.prisma.usuario.findUnique({
      where: { numeroDocumento },
      select: {
        id: true,
        nombres: true,
        email: true,
        activo: true,
        passwordHash: true,
        activadoEn: true,
        roles: { select: { rol: true, esPrincipal: true } },
      },
    });
  }

  buscarParaAutenticar(id: number): Promise<UsuarioAutenticable | null> {
    return this.prisma.usuario.findUnique({
      where: { id },
      select: { id: true, activo: true, roles: { select: { rol: true, esPrincipal: true } } },
    });
  }

  async registrarAcceso(usuarioId: number): Promise<void> {
    await this.prisma.usuario.update({ where: { id: usuarioId }, data: { ultimoAcceso: new Date() } });
  }

  async crearToken(usuarioId: number, tipo: TipoTokenAcceso, hash: string, expiraEn: Date): Promise<void> {
    await this.prisma.tokenAcceso.create({ data: { usuarioId, tipo, tokenHash: hash, expiraEn } });
  }

  buscarToken(hash: string): Promise<TokenVigente | null> {
    return this.prisma.tokenAcceso.findUnique({
      where: { tokenHash: hash },
      select: {
        id: true,
        tipo: true,
        expiraEn: true,
        usadoEn: true,
        usuario: { select: { id: true, nombres: true, apellidos: true, activo: true } },
      },
    });
  }

  async usarTokenYDefinirPassword(tokenId: number, usuarioId: number, passwordHash: string): Promise<void> {
    const ahora = new Date();
    await this.prisma.$transaction(async (tx) => {
      // Condición en el update: si otro pedido ya lo usó, no se actualiza nada.
      const usado = await tx.tokenAcceso.updateMany({
        where: { id: tokenId, usadoEn: null },
        data: { usadoEn: ahora },
      });
      if (usado.count === 0) throw new Error('TOKEN_YA_USADO');

      const usuario = await tx.usuario.findUniqueOrThrow({
        where: { id: usuarioId },
        select: { activadoEn: true },
      });
      await tx.usuario.update({
        where: { id: usuarioId },
        data: { passwordHash, activadoEn: usuario.activadoEn ?? ahora },
      });
      await tx.tokenAcceso.updateMany({ where: { usuarioId, usadoEn: null }, data: { usadoEn: ahora } });
    });
  }
}
