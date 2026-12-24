import type { PrismaClient } from '../../generated/prisma/client';
import type { Correo } from './mail-sender';

export interface CorreoGuardado {
  id: number;
  para: string;
  asunto: string;
  cuerpoTexto: string;
  enlace: string | null;
  transporte: string;
  creadoEn: Date;
  usuario: { apellidos: string; nombres: string } | null;
}

export interface CorreoRepository {
  guardar(correo: Correo, transporte: 'DEMO' | 'SMTP'): Promise<void>;
  listar(limite: number): Promise<CorreoGuardado[]>;
}

export class PrismaCorreoRepository implements CorreoRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async guardar(correo: Correo, transporte: 'DEMO' | 'SMTP'): Promise<void> {
    await this.prisma.correoEnviado.create({
      data: {
        usuarioId: correo.usuarioId ?? null,
        para: correo.para,
        asunto: correo.asunto,
        cuerpoTexto: correo.texto,
        cuerpoHtml: correo.html ?? null,
        enlace: correo.enlace ?? null,
        transporte,
      },
    });
  }

  listar(limite: number): Promise<CorreoGuardado[]> {
    return this.prisma.correoEnviado.findMany({
      orderBy: { creadoEn: 'desc' },
      take: limite,
      select: {
        id: true,
        para: true,
        asunto: true,
        cuerpoTexto: true,
        enlace: true,
        transporte: true,
        creadoEn: true,
        usuario: { select: { apellidos: true, nombres: true } },
      },
    });
  }
}
