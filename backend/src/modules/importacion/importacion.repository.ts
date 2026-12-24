import type { PrismaClient } from '../../generated/prisma/client';
import type { TipoPrograma } from '../../generated/prisma/enums';
import type { NuevaInscripcion } from '../inscripciones/inscripciones.repository';
import type { UsuarioDto } from '../usuarios/usuarios.dto';

export interface ProgramaImportable {
  id: number;
  nombre: string;
  tipo: TipoPrograma;
  duracionAnios: number;
  tieneJefeResidentes: boolean;
}

export interface ResidenteAImportar {
  persona: UsuarioDto;
  inscripcion: Omit<NuevaInscripcion, 'residenteId'>;
}

export interface ImportacionRepository {
  programasActivos(): Promise<ProgramaImportable[]>;
  cicloActivo(): Promise<{ id: number; nombre: string; fechaInicio: Date } | null>;
  /** Usuarios que ya existen con alguno de esos documentos: documento → "Apellido, Nombre". */
  existentes(documentos: string[]): Promise<Map<string, string>>;
  /** Crea todos los residentes con su inscripción en una sola transacción. */
  crearResidentes(lista: ResidenteAImportar[]): Promise<{ usuarioId: number; inscripcionId: number }[]>;
}

export class PrismaImportacionRepository implements ImportacionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  programasActivos(): Promise<ProgramaImportable[]> {
    return this.prisma.programa.findMany({
      where: { activo: true },
      select: { id: true, nombre: true, tipo: true, duracionAnios: true, tieneJefeResidentes: true },
      orderBy: [{ tipo: 'asc' }, { nombre: 'asc' }],
    });
  }

  cicloActivo() {
    return this.prisma.cicloLectivo.findFirst({
      where: { estado: 'ACTIVO' },
      select: { id: true, nombre: true, fechaInicio: true },
    });
  }

  async existentes(documentos: string[]): Promise<Map<string, string>> {
    if (documentos.length === 0) return new Map();
    const filas = await this.prisma.usuario.findMany({
      where: { numeroDocumento: { in: documentos } },
      select: { numeroDocumento: true, apellidos: true, nombres: true },
    });
    return new Map(filas.map((f) => [f.numeroDocumento, `${f.apellidos}, ${f.nombres}`]));
  }

  async crearResidentes(lista: ResidenteAImportar[]) {
    const creados = await this.prisma.$transaction(
      lista.map(({ persona: { roles, rolPrincipal, programasDocente: _programas, ...datos }, inscripcion }) =>
        this.prisma.usuario.create({
          data: {
            ...datos,
            roles: { create: roles.map((rol) => ({ rol, esPrincipal: rol === rolPrincipal })) },
            inscripciones: { create: inscripcion },
          },
          select: { id: true, inscripciones: { select: { id: true } } },
        }),
      ),
    );
    return creados.map((u) => ({ usuarioId: u.id, inscripcionId: u.inscripciones[0].id }));
  }
}
