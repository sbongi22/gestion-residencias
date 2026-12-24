import type { Prisma, PrismaClient } from '../../generated/prisma/client';
import type { Rol } from '../../generated/prisma/enums';
import type { InscripcionParaEtiqueta } from '../../shared/domain/etiqueta-inscripcion';
import type { TipoPrograma } from '../../generated/prisma/enums';
import type { NuevaInscripcion } from '../inscripciones/inscripciones.repository';
import type { ListarUsuariosDto, UsuarioDto } from './usuarios.dto';

export interface UsuarioListado {
  id: number;
  tipoDocumento: string;
  numeroDocumento: string;
  apellidos: string;
  nombres: string;
  email: string;
  activo: boolean;
  activadoEn: Date | null;
  roles: { rol: Rol; esPrincipal: boolean }[];
}

/** Fila del listado: con el programa que cursa o los que enseña (para la columna "Especialidad"). */
export interface UsuarioConProgramas extends UsuarioListado {
  inscripciones: { programa: { nombre: string; tipo: TipoPrograma } }[];
  programasComoDocente: { programa: { nombre: string } }[];
}

export interface UsuarioDetalle extends UsuarioListado {
  genero: 'FEMENINO' | 'MASCULINO';
  tratamiento: string;
  matriculaNacional: string | null;
  numeroProfesional: string | null;
  cuil: string | null;
  fechaNacimiento: Date;
  nacionalidad: string;
  telefono: string | null;
  ultimoAcceso: Date | null;
  creadoEn: Date;
  programasComoDocente: { programa: { id: number; nombre: string; tipo: string } }[];
  inscripciones: (InscripcionParaEtiqueta & {
    id: number;
    cohorte: number;
    motivoBaja: string | null;
    proximoJR: boolean;
    programa: { duracionAnios: number; tieneJefeResidentes: boolean };
  })[];
}

export interface UsuariosRepository {
  listar(filtros: ListarUsuariosDto): Promise<{ items: UsuarioConProgramas[]; total: number }>;
  detalle(id: number): Promise<UsuarioDetalle | null>;
  idPorDocumento(numeroDocumento: string): Promise<number | null>;
  /** Crea la persona con sus roles y, si corresponde, su primera inscripción (todo junto). */
  crear(
    datos: UsuarioDto,
    inscripcion?: Omit<NuevaInscripcion, 'residenteId'> | null,
  ): Promise<UsuarioListado & { inscripcionId: number | null }>;
  actualizar(id: number, datos: UsuarioDto): Promise<void>;
  cambiarActivo(id: number, activo: boolean): Promise<void>;
  /** Ids de los programas que existen y están activos, de los pedidos. */
  programasActivos(ids: number[]): Promise<number[]>;
  tieneInscripcionActiva(id: number): Promise<boolean>;
}

const seleccionListado = {
  id: true,
  tipoDocumento: true,
  numeroDocumento: true,
  apellidos: true,
  nombres: true,
  email: true,
  activo: true,
  activadoEn: true,
  roles: { select: { rol: true, esPrincipal: true } },
} as const;

function datosPersona({
  roles: _roles,
  rolPrincipal: _principal,
  programasDocente: _programas,
  ...persona
}: UsuarioDto) {
  return persona;
}

function filasRoles({ roles, rolPrincipal }: UsuarioDto) {
  return roles.map((rol) => ({ rol, esPrincipal: rol === rolPrincipal }));
}

export class PrismaUsuariosRepository implements UsuariosRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listar({ q, rol, programaId, activo, pagina, porPagina }: ListarUsuariosDto) {
    const where: Prisma.UsuarioWhereInput = {
      ...(activo === undefined ? {} : { activo }),
      ...(rol ? { roles: { some: { rol } } } : {}),
      ...(programaId
        ? {
            AND: [
              {
                OR: [
                  { inscripciones: { some: { programaId, estado: 'ACTIVA' } } },
                  { programasComoDocente: { some: { programaId } } },
                ],
              },
            ],
          }
        : {}),
      ...(q
        ? {
            OR: [
              { apellidos: { contains: q, mode: 'insensitive' } },
              { nombres: { contains: q, mode: 'insensitive' } },
              { numeroDocumento: { contains: q.replace(/\./g, '') } },
              { email: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.usuario.findMany({
        where,
        select: {
          ...seleccionListado,
          inscripciones: {
            where: { estado: 'ACTIVA' },
            select: { programa: { select: { nombre: true, tipo: true } } },
          },
          programasComoDocente: {
            select: { programa: { select: { nombre: true } } },
            orderBy: { programa: { nombre: 'asc' } },
          },
        },
        orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }],
        skip: (pagina - 1) * porPagina,
        take: porPagina,
      }),
      this.prisma.usuario.count({ where }),
    ]);
    return { items, total };
  }

  detalle(id: number): Promise<UsuarioDetalle | null> {
    return this.prisma.usuario.findUnique({
      where: { id },
      select: {
        ...seleccionListado,
        genero: true,
        tratamiento: true,
        matriculaNacional: true,
        numeroProfesional: true,
        cuil: true,
        fechaNacimiento: true,
        nacionalidad: true,
        telefono: true,
        ultimoAcceso: true,
        creadoEn: true,
        programasComoDocente: {
          select: { programa: { select: { id: true, nombre: true, tipo: true } } },
          orderBy: { programa: { nombre: 'asc' } },
        },
        inscripciones: {
          orderBy: { fechaInicio: 'asc' },
          select: {
            id: true,
            cohorte: true,
            motivoBaja: true,
            proximoJR: true,
            estado: true,
            anioActual: true,
            fechaInicio: true,
            fechaFinPrevista: true,
            fechaFinReal: true,
            programa: {
              select: {
                id: true,
                nombre: true,
                tipo: true,
                duracionAnios: true,
                tieneJefeResidentes: true,
                programaBaseId: true,
                aniosEnProgramaBase: true,
                programaBase: { select: { nombre: true } },
              },
            },
          },
        },
      },
    });
  }

  async idPorDocumento(numeroDocumento: string): Promise<number | null> {
    const u = await this.prisma.usuario.findUnique({ where: { numeroDocumento }, select: { id: true } });
    return u?.id ?? null;
  }

  async crear(datos: UsuarioDto, inscripcion?: Omit<NuevaInscripcion, 'residenteId'> | null) {
    const u = await this.prisma.usuario.create({
      data: {
        ...datosPersona(datos),
        roles: { create: filasRoles(datos) },
        programasComoDocente: {
          create: (datos.programasDocente ?? []).map((programaId) => ({ programaId })),
        },
        ...(inscripcion ? { inscripciones: { create: inscripcion } } : {}),
      },
      select: { ...seleccionListado, inscripciones: { select: { id: true } } },
    });
    const { inscripciones, ...usuario } = u;
    return { ...usuario, inscripcionId: inscripciones[0]?.id ?? null };
  }

  async actualizar(id: number, datos: UsuarioDto): Promise<void> {
    const programas = datos.programasDocente;
    await this.prisma.$transaction([
      this.prisma.usuarioRol.deleteMany({ where: { usuarioId: id } }),
      // Sin la lista, los programas como docente quedan como estaban
      ...(programas ? [this.prisma.programaDocente.deleteMany({ where: { docenteId: id } })] : []),
      this.prisma.usuario.update({
        where: { id },
        data: {
          ...datosPersona(datos),
          roles: { create: filasRoles(datos) },
          ...(programas
            ? { programasComoDocente: { create: programas.map((programaId) => ({ programaId })) } }
            : {}),
        },
      }),
    ]);
  }

  async cambiarActivo(id: number, activo: boolean): Promise<void> {
    await this.prisma.usuario.update({ where: { id }, data: { activo } });
  }

  async programasActivos(ids: number[]): Promise<number[]> {
    if (ids.length === 0) return [];
    const filas = await this.prisma.programa.findMany({
      where: { id: { in: ids }, activo: true },
      select: { id: true },
    });
    return filas.map((f) => f.id);
  }

  async tieneInscripcionActiva(id: number): Promise<boolean> {
    return (await this.prisma.inscripcion.count({ where: { residenteId: id, estado: 'ACTIVA' } })) > 0;
  }
}
