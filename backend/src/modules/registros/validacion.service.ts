import type { EstadoRegistro } from '../../generated/prisma/enums';
import { calcularProgramaResponsable } from '../../shared/domain/programa-responsable';
import { AppError } from '../../shared/errors/app-error';
import type { Actor, BusEventos } from '../../shared/events/bus-eventos';
import { estadoRegistro } from './dominio/estado-registro';
import type { RegistroCompleto, RegistrosRepository } from './registros.repository';
import { CachePlantillas, detalleRegistro, filaRegistro, tieneSensibles } from './vistas';

export interface FilaBandeja {
  residenteId: number;
  numeroDocumento: string;
  apellidos: string;
  nombres: string;
  /** Registros "a validar por docente". */
  faltaValidar: number;
}

export const MENSAJE_JR = 'El jefe de residentes no valida registros de procedimientos';

/**
 * Bandeja de validación del docente. El alcance es "registros cuyo programa responsable es uno
 * de mis programas". Los registros solo se validan (no hay rechazo) y el jefe de residentes,
 * aunque tenga perfil docente, no valida ninguno.
 */
export class ValidacionService {
  constructor(
    private readonly repositorio: RegistrosRepository,
    private readonly bus: BusEventos,
  ) {}

  /** Residentes que hoy responden a sus programas, más quien tenga algo a validar de antes; primero los que tienen pendientes. */
  async residentes(docenteId: number): Promise<FilaBandeja[]> {
    await this.exigirDocenteQueValida(docenteId);
    const programaIds = await this.repositorio.programasDelDocente(docenteId);
    if (programaIds.length === 0) return [];

    const [conteos, inscripciones] = await Promise.all([
      this.repositorio.contarPorResidenteYEstado({ programaIds, estado: 'PENDIENTE' }),
      this.repositorio.inscripcionesActivasEnProgramas(programaIds),
    ]);
    const ids = new Set(conteos.map((c) => c.residenteId));
    for (const i of inscripciones) {
      if (programaIds.includes(calcularProgramaResponsable(i.programa, i.anioActual))) ids.add(i.residenteId);
    }
    const faltan = (residenteId: number) => conteos.find((c) => c.residenteId === residenteId)?.cantidad ?? 0;

    return (await this.repositorio.residentes([...ids]))
      .map((r) => ({
        residenteId: r.id,
        numeroDocumento: r.numeroDocumento,
        apellidos: r.apellidos,
        nombres: r.nombres,
        faltaValidar: faltan(r.id),
      }))
      .sort(
        (a, b) =>
          Number(b.faltaValidar > 0) - Number(a.faltaValidar > 0) ||
          a.apellidos.localeCompare(b.apellidos, 'es') ||
          a.nombres.localeCompare(b.nombres, 'es'),
      );
  }

  /** Registros de un residente dentro del alcance del docente (sin datos sensibles). */
  async registrosDeResidente(docenteId: number, residenteId: number, estado?: EstadoRegistro) {
    const fila = (await this.residentes(docenteId)).find((f) => f.residenteId === residenteId);
    if (!fila) throw AppError.sinPermiso('El residente no pertenece a tus programas');

    const programaIds = await this.repositorio.programasDelDocente(docenteId);
    const registros = await this.repositorio.listar({ residenteId, programaIds, estado });
    const cache = new CachePlantillas(this.repositorio);
    return {
      residente: fila,
      registros: await Promise.all(
        registros.map(async (r) => filaRegistro(r, await cache.obtener(r.plantillaId))),
      ),
    };
  }

  /** Detalle con el paciente (lo necesitan para validar); la consulta queda auditada. */
  async detalle(docenteId: number, id: number, actor: Actor) {
    await this.exigirDocenteQueValida(docenteId);
    const r = await this.repositorio.registro(id);
    if (!r) throw AppError.noEncontrado('Registro');
    this.verificarAlcance(r, await this.repositorio.programasDelDocente(docenteId));
    const plantilla = await new CachePlantillas(this.repositorio).obtener(r.plantillaId);
    if (tieneSensibles(r, plantilla)) {
      this.auditar(actor, 'REGISTRO_DATO_SENSIBLE_CONSULTADO', id, { residenteId: r.residenteId });
    }
    return detalleRegistro(r, plantilla, true);
  }

  /** "Validar seleccionados" (o uno solo): todos o ninguno. */
  async validar(docenteId: number, ids: number[], actor: Actor) {
    await this.exigirDocenteQueValida(docenteId);
    const unicos = [...new Set(ids)];
    const registros = await this.repositorio.listar({ ids: unicos });
    if (registros.length !== unicos.length) throw AppError.noEncontrado('Registro');
    const programaIds = await this.repositorio.programasDelDocente(docenteId);
    for (const r of registros) {
      this.verificarAlcance(r, programaIds);
      estadoRegistro(r.estado).validar();
    }

    const validados = await this.repositorio.validar(unicos, docenteId);
    if (validados !== unicos.length) {
      throw AppError.conflicto('Algún registro ya fue validado por otro docente. Actualizá la lista.');
    }
    for (const r of registros) {
      this.bus.emitir('registro.validado', { registroId: r.id, residenteId: r.residenteId, docenteId });
      this.auditar(actor, 'REGISTRO_VALIDADO', r.id, { numero: r.numero, residenteId: r.residenteId });
    }
    return { validados };
  }

  /** El JR tiene perfil docente (para evaluar), pero no valida registros. */
  private async exigirDocenteQueValida(docenteId: number) {
    if (await this.repositorio.tieneInscripcionActiva(docenteId)) throw AppError.sinPermiso(MENSAJE_JR);
  }

  private verificarAlcance(r: RegistroCompleto, programaIds: number[]) {
    if (!programaIds.includes(r.programaResponsableId)) {
      throw AppError.sinPermiso('El registro no corresponde a tus programas');
    }
  }

  private auditar(actor: Actor, accion: string, id: number, detalle: Record<string, unknown>) {
    this.bus.emitir('accion.auditable', {
      actor,
      accion,
      entidad: 'RegistroProcedimiento',
      entidadId: id,
      detalle,
    });
  }
}
