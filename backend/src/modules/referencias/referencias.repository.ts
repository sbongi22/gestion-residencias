import type { PrismaClient } from '../../generated/prisma/client';

/** Listas cortas para los desplegables de los formularios. */
export class ReferenciasRepository {
  constructor(private readonly prisma: PrismaClient) {}

  plantillasRegistro() {
    return this.prisma.plantillaRegistro.findMany({
      where: { activa: true },
      select: { id: true, nombre: true, esGeneral: true },
      orderBy: [{ esGeneral: 'desc' }, { nombre: 'asc' }],
    });
  }

  ciclos() {
    return this.prisma.cicloLectivo.findMany({
      select: { id: true, nombre: true, estado: true, fechaInicio: true, fechaFin: true },
      orderBy: { fechaInicio: 'desc' },
    });
  }
}
