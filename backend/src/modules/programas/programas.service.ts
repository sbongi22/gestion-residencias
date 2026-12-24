import { ANIO_JR } from '../../shared/domain/anio-cursada';
import { AppError } from '../../shared/errors/app-error';
import type { Actor, BusEventos } from '../../shared/events/bus-eventos';
import { denominacionPorDefecto } from './denominacion';
import type { ListarProgramasDto, ProgramaDto } from './programas.dto';
import type { DatosPrograma, ProgramaCompleto, ProgramasRepository } from './programas.repository';

export class ProgramasService {
  constructor(
    private readonly repositorio: ProgramasRepository,
    private readonly bus: BusEventos,
  ) {}

  async listar(filtros: ListarProgramasDto) {
    return (await this.repositorio.listar(filtros)).map(aRespuesta);
  }

  async detalle(id: number) {
    const p = await this.repositorio.detalle(id);
    if (!p) throw AppError.noEncontrado('Programa');
    return aRespuesta(p);
  }

  async crear(dto: ProgramaDto, actor: Actor) {
    const datos = await this.validar(dto);
    const { id } = await this.repositorio.crear(datos);
    this.auditar(actor, 'PROGRAMA_ALTA', id, { nombre: datos.nombre, tipo: datos.tipo });
    return this.detalle(id);
  }

  async actualizar(id: number, dto: ProgramaDto, actor: Actor) {
    const actual = await this.repositorio.detalle(id);
    if (!actual) throw AppError.noEncontrado('Programa');
    const datos = await this.validar(dto, id);
    await this.verificarAniosEnCurso(id, datos);
    await this.repositorio.actualizar(id, datos);
    this.auditar(actor, 'PROGRAMA_MODIFICADO', id, { cambios: diferencias(actual, datos) });
    return this.detalle(id);
  }

  private async validar(dto: ProgramaDto, id?: number): Promise<DatosPrograma> {
    const repetido = await this.repositorio.idPorNombreYTipo(dto.nombre, dto.tipo);
    if (repetido !== null && repetido !== id)
      throw AppError.conflicto('Ya existe un programa con ese nombre y tipo');

    if (dto.programaBaseId !== null) await this.validarProgramaBase(dto.programaBaseId, id);

    return {
      ...dto,
      aniosEnProgramaBase: dto.programaBaseId === null ? 1 : dto.aniosEnProgramaBase,
      denominacionConstancia: dto.denominacionConstancia ?? denominacionPorDefecto(dto.nombre, dto.tipo),
    };
  }

  /** El programa base es una residencia básica que no hace años en otro programa (sin cadenas). */
  private async validarProgramaBase(baseId: number, id?: number) {
    if (baseId === id) throw AppError.reglaDeNegocio('Un programa no puede ser su propio programa base');
    const base = await this.repositorio.basico(baseId);
    if (!base) throw AppError.solicitudInvalida('El programa base no existe');
    if (base.tipo !== 'RESIDENCIA_BASICA')
      throw AppError.reglaDeNegocio('El programa base tiene que ser una residencia básica');
    if (base.programaBaseId !== null) {
      throw AppError.reglaDeNegocio(
        `${base.nombre} ya cursa años en otro programa: no puede ser programa base`,
      );
    }
    if (id !== undefined && ((await this.repositorio.basico(id))?.cantidadDerivados ?? 0) > 0) {
      throw AppError.reglaDeNegocio(
        'Este programa es programa base de otros: no puede tener un programa base propio',
      );
    }
  }

  /** No se puede achicar la duración ni quitar el JR si hay residentes cursando esos años. */
  private async verificarAniosEnCurso(id: number, datos: DatosPrograma) {
    const anios = await this.repositorio.aniosDeInscripcionesActivas(id);
    const fueraDeRango = anios.filter((a) =>
      a === ANIO_JR ? !datos.tieneJefeResidentes : Number(a) > datos.duracionAnios,
    );
    if (fueraDeRango.length > 0) {
      throw AppError.reglaDeNegocio(
        `Hay residentes cursando ${fueraDeRango.map((a) => (a === ANIO_JR ? 'JR' : `el año ${a}`)).join(', ')}: ajustá primero sus inscripciones`,
      );
    }
  }

  private auditar(actor: Actor, accion: string, id: number, detalle?: Record<string, unknown>) {
    this.bus.emitir('accion.auditable', { actor, accion, entidad: 'Programa', entidadId: id, detalle });
  }
}

function aRespuesta(p: ProgramaCompleto) {
  const { _count, docentes, ...resto } = p;
  return { ...resto, docentes: docentes.map((d) => d.docente), inscripcionesActivas: _count.inscripciones };
}

function diferencias(
  actual: ProgramaCompleto,
  nuevo: DatosPrograma,
): Record<string, { antes: unknown; despues: unknown }> {
  const cambios: Record<string, { antes: unknown; despues: unknown }> = {};
  for (const clave of Object.keys(nuevo) as (keyof DatosPrograma)[]) {
    if (actual[clave] !== nuevo[clave]) cambios[clave] = { antes: actual[clave], despues: nuevo[clave] };
  }
  return cambios;
}
