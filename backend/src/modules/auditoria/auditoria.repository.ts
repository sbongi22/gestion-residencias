import type { PrismaClient } from '../../generated/prisma/client';
import type { Prisma } from '../../generated/prisma/client';
import type { Rol } from '../../generated/prisma/enums';
import type { AccionAuditable } from '../../shared/events/bus-eventos';

export interface FiltroAuditoria {
  desde?: Date;
  /** Exclusivo (el día siguiente al "hasta" elegido). */
  hastaExclusivo?: Date;
  usuario?: string;
  accion?: string;
  entidad?: string;
  saltar: number;
  tomar: number;
}

export interface FilaAuditoria {
  id: bigint;
  fecha: Date;
  rolActivo: Rol | null;
  accion: string;
  entidad: string;
  entidadId: string | null;
  detalle: unknown;
  ip: string | null;
  usuario: {
    id: number;
    tratamiento: string;
    apellidos: string;
    nombres: string;
    numeroDocumento: string;
  } | null;
}

export interface AuditoriaRepository {
  registrar(accion: AccionAuditable): Promise<void>;
  consultar(filtro: FiltroAuditoria): Promise<{ total: number; filas: FilaAuditoria[] }>;
  valoresDistintos(): Promise<{ acciones: string[]; entidades: string[] }>;
}

export class PrismaAuditoriaRepository implements AuditoriaRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async registrar({ actor, accion, entidad, entidadId, detalle }: AccionAuditable): Promise<void> {
    await this.prisma.auditoria.create({
      data: {
        usuarioId: actor.usuarioId,
        rolActivo: actor.rolActivo,
        ip: actor.ip ?? null,
        accion,
        entidad,
        entidadId: entidadId === undefined ? null : String(entidadId),
        detalle: (detalle ?? undefined) as Prisma.InputJsonValue | undefined,
      },
    });
  }

  async consultar(f: FiltroAuditoria): Promise<{ total: number; filas: FilaAuditoria[] }> {
    const where = this.donde(f);
    const [total, filas] = await this.prisma.$transaction([
      this.prisma.auditoria.count({ where }),
      this.prisma.auditoria.findMany({
        where,
        orderBy: [{ fecha: 'desc' }, { id: 'desc' }],
        skip: f.saltar,
        take: f.tomar,
        select: {
          id: true,
          fecha: true,
          rolActivo: true,
          accion: true,
          entidad: true,
          entidadId: true,
          detalle: true,
          ip: true,
          usuario: {
            select: { id: true, tratamiento: true, apellidos: true, nombres: true, numeroDocumento: true },
          },
        },
      }),
    ]);
    return { total, filas };
  }

  async valoresDistintos(): Promise<{ acciones: string[]; entidades: string[] }> {
    const [acciones, entidades] = await Promise.all([
      this.prisma.auditoria.findMany({
        distinct: ['accion'],
        select: { accion: true },
        orderBy: { accion: 'asc' },
      }),
      this.prisma.auditoria.findMany({
        distinct: ['entidad'],
        select: { entidad: true },
        orderBy: { entidad: 'asc' },
      }),
    ]);
    return { acciones: acciones.map((a) => a.accion), entidades: entidades.map((e) => e.entidad) };
  }

  private donde(f: FiltroAuditoria): Prisma.AuditoriaWhereInput {
    const texto = f.usuario?.trim();
    return {
      ...(f.accion ? { accion: f.accion } : {}),
      ...(f.entidad ? { entidad: f.entidad } : {}),
      ...(f.desde || f.hastaExclusivo
        ? {
            fecha: {
              ...(f.desde ? { gte: f.desde } : {}),
              ...(f.hastaExclusivo ? { lt: f.hastaExclusivo } : {}),
            },
          }
        : {}),
      ...(texto
        ? {
            usuario: {
              OR: [
                { numeroDocumento: { contains: texto } },
                { apellidos: { contains: texto, mode: 'insensitive' } },
                { nombres: { contains: texto, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };
  }
}
