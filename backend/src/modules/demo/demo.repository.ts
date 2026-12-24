import type { PrismaClient } from '../../generated/prisma/client';

export interface PersonaDemo {
  id: number;
  numeroDocumento: string;
  nombres: string;
  apellidos: string;
  tratamiento: string;
}

export interface DemoRepository {
  activosPorDocumento(documentos: string[]): Promise<PersonaDemo[]>;
  registrarAcceso(usuarioId: number): Promise<void>;
}

export class PrismaDemoRepository implements DemoRepository {
  constructor(private readonly prisma: PrismaClient) {}

  activosPorDocumento(documentos: string[]): Promise<PersonaDemo[]> {
    return this.prisma.usuario.findMany({
      where: { numeroDocumento: { in: documentos }, activo: true },
      select: { id: true, numeroDocumento: true, nombres: true, apellidos: true, tratamiento: true },
    });
  }

  async registrarAcceso(usuarioId: number): Promise<void> {
    await this.prisma.usuario.update({ where: { id: usuarioId }, data: { ultimoAcceso: new Date() } });
  }
}
