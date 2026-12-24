import type { Rol } from '../../generated/prisma/enums';
import { etiquetaInscripcion, nombrePrograma } from '../../shared/domain/etiqueta-inscripcion';
import { AppError } from '../../shared/errors/app-error';
import type { Actor, BusEventos } from '../../shared/events/bus-eventos';
import type { InscripcionInicial } from '../inscripciones/inscripciones.service';
import type { NuevaInscripcion } from '../inscripciones/inscripciones.repository';
import type { CrearUsuarioDto, ListarUsuariosDto, UsuarioDto } from './usuarios.dto';
import type { UsuarioConProgramas, UsuarioListado, UsuariosRepository } from './usuarios.repository';

/** Lo que el ABM necesita del módulo de autenticación (se inyecta AuthService). */
export interface EnviadorActivacion {
  enviarActivacion(usuario: { id: number; email: string; nombres: string }): Promise<void>;
}

/** Lo que el alta necesita del módulo de inscripciones (se inyecta InscripcionesService). */
export interface PreparadorInscripcion {
  prepararInscripcionInicial(datos: InscripcionInicial): Promise<Omit<NuevaInscripcion, 'residenteId'>>;
}

export class UsuariosService {
  constructor(
    private readonly repositorio: UsuariosRepository,
    private readonly activacion: EnviadorActivacion,
    private readonly inscripciones: PreparadorInscripcion,
    private readonly bus: BusEventos,
  ) {}

  async listar(filtros: ListarUsuariosDto) {
    const { items, total } = await this.repositorio.listar(filtros);
    return {
      items: items.map(({ inscripciones, programasComoDocente, ...u }) => ({
        ...conEstadoCuenta(u),
        especialidad: especialidad({ ...u, inscripciones, programasComoDocente }),
      })),
      total,
      pagina: filtros.pagina,
      porPagina: filtros.porPagina,
    };
  }

  async detalle(id: number) {
    const u = await this.repositorio.detalle(id);
    if (!u) throw AppError.noEncontrado('Usuario');
    return {
      ...conEstadoCuenta(u),
      trayectoria: u.inscripciones.map((i) => ({
        inscripcionId: i.id,
        etiqueta: etiquetaInscripcion(i),
        programa: i.programa.nombre,
        tipo: i.programa.tipo,
        estado: i.estado,
        anioActual: i.anioActual,
        cohorte: i.cohorte,
        fechaInicio: i.fechaInicio,
        fechaFinPrevista: i.fechaFinPrevista,
        fechaFinReal: i.fechaFinReal,
        motivoBaja: i.motivoBaja,
        proximoJR: i.proximoJR,
        // "Próximo JR" se marca al residente del último año de un programa con jefe de residentes
        puedeSerProximoJR:
          i.estado === 'ACTIVA' &&
          i.programa.tieneJefeResidentes &&
          i.anioActual === String(i.programa.duracionAnios),
      })),
      programasComoDocente: u.programasComoDocente.map((p) => p.programa),
      inscripciones: undefined,
    };
  }

  /** Alta de la persona; si es residente, con el programa que empieza a cursar (todo o nada). */
  async crear({ persona, inscripcion }: CrearUsuarioDto, actor: Actor) {
    await this.verificarDocumentoLibre(persona.numeroDocumento);
    await this.verificarProgramasDocente(persona.programasDocente ?? []);
    const nuevaInscripcion = inscripcion
      ? await this.inscripciones.prepararInscripcionInicial(inscripcion)
      : null;
    const { inscripcionId, ...usuario } = await this.repositorio.crear(persona, nuevaInscripcion);

    await this.activacion.enviarActivacion({
      id: usuario.id,
      email: usuario.email,
      nombres: usuario.nombres,
    });
    this.auditar(actor, 'USUARIO_ALTA', usuario.id, {
      documento: usuario.numeroDocumento,
      roles: persona.roles,
      ...(persona.programasDocente?.length ? { programasDocente: persona.programasDocente } : {}),
    });
    if (inscripcionId !== null && nuevaInscripcion) {
      this.bus.emitir('inscripcion.creada', { inscripcionId });
      this.bus.emitir('accion.auditable', {
        actor,
        accion: 'INSCRIPCION_ALTA',
        entidad: 'Inscripcion',
        entidadId: inscripcionId,
        detalle: {
          residenteId: usuario.id,
          programaId: nuevaInscripcion.programaId,
          anio: nuevaInscripcion.anioActual,
        },
      });
    }
    return conEstadoCuenta(usuario);
  }

  async actualizar(id: number, datos: UsuarioDto, actor: Actor) {
    const actual = await this.repositorio.detalle(id);
    if (!actual) throw AppError.noEncontrado('Usuario');
    await this.verificarDocumentoLibre(datos.numeroDocumento, id);

    const rolesAntes = actual.roles.map((r) => r.rol);
    const quitados = rolesAntes.filter((r) => !datos.roles.includes(r));
    await this.verificarQuitaDeRoles(id, quitados, actor);

    await this.verificarProgramasDocente(datos.programasDocente ?? []);

    await this.repositorio.actualizar(id, datos);
    const programasAntes = actual.programasComoDocente.map((p) => p.programa.id);
    const programasDespues = datos.programasDocente ?? programasAntes;
    this.auditar(actor, 'USUARIO_MODIFICADO', id, {
      rolesAntes,
      rolesDespues: datos.roles,
      ...(programasAntes.join() !== programasDespues.join()
        ? { programasDocenteAntes: programasAntes, programasDocenteDespues: programasDespues }
        : {}),
      ...(actual.email !== datos.email ? { emailAntes: actual.email, emailDespues: datos.email } : {}),
    });
    return this.detalle(id);
  }

  async cambiarActivo(id: number, activo: boolean, actor: Actor) {
    const actual = await this.repositorio.detalle(id);
    if (!actual) throw AppError.noEncontrado('Usuario');
    if (!activo && id === actor.usuarioId)
      throw AppError.reglaDeNegocio('No podés desactivar tu propio usuario');
    if (actual.activo === activo) return;
    await this.repositorio.cambiarActivo(id, activo);
    this.auditar(actor, activo ? 'USUARIO_REACTIVADO' : 'USUARIO_BAJA', id);
  }

  async reenviarActivacion(id: number, actor: Actor) {
    const u = await this.repositorio.detalle(id);
    if (!u) throw AppError.noEncontrado('Usuario');
    if (!u.activo) throw AppError.reglaDeNegocio('El usuario está desactivado');
    if (u.activadoEn) {
      throw AppError.reglaDeNegocio('El usuario ya activó su cuenta. Puede usar "Olvidé mi contraseña".');
    }
    await this.activacion.enviarActivacion({ id: u.id, email: u.email, nombres: u.nombres });
    this.auditar(actor, 'ACTIVACION_REENVIADA', id);
  }

  private async verificarProgramasDocente(ids: number[]) {
    const activos = await this.repositorio.programasActivos(ids);
    if (activos.length !== ids.length) {
      throw AppError.reglaDeNegocio('Hay programas que no existen o están inactivos', {
        programas: ids.filter((x) => !activos.includes(x)),
      });
    }
  }

  private async verificarDocumentoLibre(numeroDocumento: string, excluirId?: number) {
    const existente = await this.repositorio.idPorDocumento(numeroDocumento);
    if (existente !== null && existente !== excluirId) {
      throw AppError.conflicto('Ya existe un usuario con ese número de documento');
    }
  }

  private async verificarQuitaDeRoles(id: number, quitados: Rol[], actor: Actor) {
    if (quitados.includes('ADMIN') && id === actor.usuarioId) {
      throw AppError.reglaDeNegocio('No podés quitarte el rol de administrador a vos mismo');
    }
    if (quitados.includes('RESIDENTE') && (await this.repositorio.tieneInscripcionActiva(id))) {
      throw AppError.reglaDeNegocio(
        'Para quitar el rol Residente, primero egresá o da de baja su inscripción activa',
      );
    }
  }

  private auditar(actor: Actor, accion: string, id: number, detalle?: Record<string, unknown>) {
    this.bus.emitir('accion.auditable', { actor, accion, entidad: 'Usuario', entidadId: id, detalle });
  }
}

/**
 * Columna "Especialidad" del listado: el programa que cursa (residentes y fellows)
 * o los programas donde enseña (docentes).
 */
function especialidad(u: Pick<UsuarioConProgramas, 'inscripciones' | 'programasComoDocente'>): string | null {
  const activa = u.inscripciones[0];
  if (activa) return nombrePrograma(activa.programa);
  if (u.programasComoDocente.length > 0)
    return u.programasComoDocente.map((p) => p.programa.nombre).join(', ');
  return null;
}

/** Agrega el estado de la cuenta: pendiente de activación, activa o desactivada. */
function conEstadoCuenta<T extends UsuarioListado>(u: T) {
  const estadoCuenta = !u.activo ? 'DESACTIVADA' : u.activadoEn ? 'ACTIVA' : 'PENDIENTE_ACTIVACION';
  return { ...u, estadoCuenta };
}
