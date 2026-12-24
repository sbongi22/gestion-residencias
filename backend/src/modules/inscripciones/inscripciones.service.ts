import { esAnioValido } from '../../shared/domain/anio-cursada';
import { etiquetaInscripcion } from '../../shared/domain/etiqueta-inscripcion';
import { hoyBuenosAires } from '../../shared/domain/fechas';
import { AppError } from '../../shared/errors/app-error';
import type { Actor, BusEventos } from '../../shared/events/bus-eventos';
import type { CrearInscripcionDto, ListarInscripcionesDto } from './inscripciones.dto';
import type {
  InscripcionCompleta,
  InscripcionesRepository,
  NuevaInscripcion,
} from './inscripciones.repository';

/** Datos de la primera inscripción, que se crea junto con el usuario. */
export type InscripcionInicial = Pick<
  NuevaInscripcion,
  'programaId' | 'anioActual' | 'fechaInicio' | 'fechaFinPrevista'
>;

export class InscripcionesService {
  constructor(
    private readonly repositorio: InscripcionesRepository,
    private readonly bus: BusEventos,
    private readonly hoy: () => Date = () => hoyBuenosAires(),
  ) {}

  async listar(filtros: ListarInscripcionesDto) {
    const { items, total } = await this.repositorio.listar(filtros);
    return { items: items.map(aRespuesta), total, pagina: filtros.pagina, porPagina: filtros.porPagina };
  }

  async detalle(id: number) {
    return aRespuesta(await this.obtener(id));
  }

  /** Un residente cursa un solo programa a la vez; puede tener inscripciones sucesivas. */
  async crear(dto: CrearInscripcionDto, actor: Actor) {
    const residente = await this.repositorio.residente(dto.residenteId);
    if (!residente) throw AppError.solicitudInvalida('El residente no existe');
    if (!residente.activo) throw AppError.reglaDeNegocio('El usuario está desactivado');
    if (!residente.roles.includes('RESIDENTE'))
      throw AppError.reglaDeNegocio('El usuario no tiene el rol Residente');

    const programa = await this.repositorio.programa(dto.programaId);
    if (!programa) throw AppError.solicitudInvalida('El programa no existe');
    if (!programa.activo) throw AppError.reglaDeNegocio('El programa está inactivo');
    if (!esAnioValido(dto.anioActual, programa))
      throw AppError.reglaDeNegocio('El año no existe en ese programa');

    if (await this.repositorio.tieneActiva(dto.residenteId)) {
      throw AppError.conflicto(
        'El residente ya tiene una inscripción activa. Para empezar otro programa, primero egresalo o dale de baja.',
      );
    }

    const cicloIngresoId =
      dto.cicloIngresoId === undefined ? await this.repositorio.cicloActivoId() : dto.cicloIngresoId;
    const { id } = await this.repositorio.crear({
      residenteId: dto.residenteId,
      programaId: dto.programaId,
      cicloIngresoId,
      cohorte: dto.cohorte ?? dto.fechaInicio.getUTCFullYear(),
      fechaInicio: dto.fechaInicio,
      fechaFinPrevista: dto.fechaFinPrevista,
      anioActual: dto.anioActual,
    });
    this.bus.emitir('inscripcion.creada', { inscripcionId: id });
    this.auditar(actor, 'INSCRIPCION_ALTA', id, {
      residenteId: dto.residenteId,
      programaId: dto.programaId,
      anio: dto.anioActual,
    });
    return this.detalle(id);
  }

  /** Valida programa y año y completa ciclo y cohorte (la usa el alta de usuarios con programa). */
  async prepararInscripcionInicial(
    datos: InscripcionInicial,
  ): Promise<Omit<NuevaInscripcion, 'residenteId'>> {
    await this.validarProgramaYAnio(datos.programaId, datos.anioActual);
    return {
      ...datos,
      cicloIngresoId: await this.repositorio.cicloActivoId(),
      cohorte: datos.fechaInicio.getUTCFullYear(),
    };
  }

  async cambiarAnio(id: number, anio: string, actor: Actor) {
    const actual = await this.obtenerActiva(id);
    if (!esAnioValido(anio, actual.programa))
      throw AppError.reglaDeNegocio('El año no existe en ese programa');
    if (anio === actual.anioActual) return this.detalle(id);

    await this.repositorio.actualizar(id, { anioActual: anio });
    this.bus.emitir('inscripcion.anioCambiado', {
      inscripcionId: id,
      anioAnterior: actual.anioActual,
      anioNuevo: anio,
    });
    this.auditar(actor, 'INSCRIPCION_CAMBIO_ANIO', id, { antes: actual.anioActual, despues: anio });
    return this.detalle(id);
  }

  async egresar(id: number, fechaFinReal: Date, actor: Actor) {
    const actual = await this.obtenerActiva(id);
    this.validarFechaCierre(actual, fechaFinReal);
    await this.repositorio.actualizar(id, { estado: 'EGRESADO', fechaFinReal, proximoJR: false });
    this.auditar(actor, 'INSCRIPCION_EGRESO', id, { fechaFinReal });
    return this.detalle(id);
  }

  /** Varios egresos con la misma fecha: se validan todos antes de egresar a ninguno. */
  async egresarVarios(ids: number[], fechaFinReal: Date, actor: Actor) {
    const unicos = [...new Set(ids)];
    const inscripciones = await Promise.all(unicos.map((id) => this.obtenerActiva(id)));
    inscripciones.forEach((i) => this.validarFechaCierre(i, fechaFinReal));
    for (const i of inscripciones) {
      await this.repositorio.actualizar(i.id, { estado: 'EGRESADO', fechaFinReal, proximoJR: false });
      this.auditar(actor, 'INSCRIPCION_EGRESO', i.id, { fechaFinReal, masivo: true });
    }
    return { egresados: inscripciones.length };
  }

  /** Activas, con la marca de último año (las que normalmente egresan). */
  async candidatasAEgreso() {
    const lista = await this.repositorio.candidatasAEgreso();
    return lista.map((i) => ({ ...aRespuesta(i), ultimoAnio: esUltimoAnio(i) }));
  }

  /**
   * "Próximo JR": se marca cerca del fin del ciclo al residente del último año que va a ser jefe.
   * No cambia nada hasta que se inicia el ciclo siguiente.
   */
  async marcarProximoJR(id: number, valor: boolean, actor: Actor) {
    const i = await this.obtenerActiva(id);
    if (valor) {
      if (!i.programa.tieneJefeResidentes)
        throw AppError.reglaDeNegocio('El programa no tiene jefe de residentes');
      if (!esUltimoAnio(i)) throw AppError.reglaDeNegocio('Solo se marca a un residente del último año');
    }
    await this.repositorio.actualizar(id, { proximoJR: valor });
    this.auditar(actor, valor ? 'PROXIMO_JR_MARCADO' : 'PROXIMO_JR_DESMARCADO', id);
    return this.detalle(id);
  }

  async darDeBaja(id: number, fecha: Date, motivo: string, actor: Actor) {
    const actual = await this.obtenerActiva(id);
    this.validarFechaCierre(actual, fecha);
    await this.repositorio.actualizar(id, { estado: 'BAJA', fechaFinReal: fecha, motivoBaja: motivo });
    this.auditar(actor, 'INSCRIPCION_BAJA', id, { fecha, motivo });
    return this.detalle(id);
  }

  private async validarProgramaYAnio(programaId: number, anio: string) {
    const programa = await this.repositorio.programa(programaId);
    if (!programa) throw AppError.solicitudInvalida('El programa no existe');
    if (!programa.activo) throw AppError.reglaDeNegocio('El programa está inactivo');
    if (!esAnioValido(anio, programa)) throw AppError.reglaDeNegocio('El año no existe en ese programa');
  }

  private async obtener(id: number) {
    const i = await this.repositorio.obtener(id);
    if (!i) throw AppError.noEncontrado('Inscripción');
    return i;
  }

  private async obtenerActiva(id: number) {
    const i = await this.obtener(id);
    if (i.estado !== 'ACTIVA') throw AppError.reglaDeNegocio('La inscripción ya está cerrada');
    return i;
  }

  private validarFechaCierre(i: InscripcionCompleta, fecha: Date) {
    if (fecha < i.fechaInicio)
      throw AppError.reglaDeNegocio('La fecha no puede ser anterior al inicio de la inscripción');
    if (fecha > this.hoy()) throw AppError.reglaDeNegocio('La fecha no puede ser futura');
  }

  private auditar(actor: Actor, accion: string, id: number, detalle?: Record<string, unknown>) {
    this.bus.emitir('accion.auditable', { actor, accion, entidad: 'Inscripcion', entidadId: id, detalle });
  }
}

/** Último año de residencia (no JR) o de fellowship. */
function esUltimoAnio(i: InscripcionCompleta): boolean {
  return i.anioActual === String(i.programa.duracionAnios);
}

function aRespuesta(i: InscripcionCompleta) {
  return { ...i, etiqueta: etiquetaInscripcion(i) };
}
