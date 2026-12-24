import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';

const RONDAS_BCRYPT = 10;

export function hashearPassword(password: string): Promise<string> {
  return bcrypt.hash(password, RONDAS_BCRYPT);
}

export function compararPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/** Token aleatorio para links de activación/recuperación: el plano viaja en el mail, en la base solo el hash. */
export function generarTokenAcceso(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export interface PayloadJwt {
  sub: number;
}

export class ServicioJwt {
  constructor(
    private readonly secreto: string,
    private readonly expiraEn: string,
  ) {}

  firmar(usuarioId: number): string {
    return jwt.sign({}, this.secreto, {
      subject: String(usuarioId),
      expiresIn: this.expiraEn as SignOptions['expiresIn'],
    });
  }

  /** Devuelve el id del usuario o `null` si el token es inválido o venció. */
  verificar(token: string): number | null {
    try {
      const payload = jwt.verify(token, this.secreto);
      const id = typeof payload === 'object' ? Number(payload.sub) : NaN;
      return Number.isInteger(id) && id > 0 ? id : null;
    } catch {
      return null;
    }
  }
}

/** "benitez@ejemplo.com" → "be***@ejemplo***" (para mostrar a quién se envió el mail). */
export function enmascararEmail(email: string): string {
  const [local, dominio = ''] = email.split('@');
  const nombreDominio = dominio.split('.')[0] ?? '';
  return `${local.slice(0, 2)}***@${nombreDominio}***`;
}

/** Reglas mínimas de contraseña, compartidas por activación y recuperación. */
export const REGLA_PASSWORD = {
  minimo: 8,
  descripcion: 'Al menos 8 caracteres, con una letra y un número',
  valida: (password: string) =>
    password.length >= 8 && /[A-Za-zÁÉÍÓÚáéíóúñÑ]/.test(password) && /\d/.test(password),
};
