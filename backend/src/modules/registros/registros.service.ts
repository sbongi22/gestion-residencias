import type { EstadoRegistro } from '../../generated/prisma/enums';
import { etiquetaInscripcion } from '../../shared/domain/etiqueta-inscripcion';
import { hoyBuenosAires } from '../../shared/domain/fechas';
import { calcularProgramaResponsable } from '../../shared/domain/programa-responsable';
import { AppError } from '../../shared/errors/app-error';
import type { Actor, BusEventos } from '../../shared/events/bus-eventos';
import { estadoRegistro } from './dominio/estado-registro';
import { validarFechasRegistro } from './dominio/fechas-registro';
import { validarValores } from './dominio/formulario';
import type { ExportadorRegistros } from './exportadores';
import type { RegistroDto } from './registros.dto';
import type { InscripcionParaRegistro, RegistrosRepository } from './registros.repository';
import {
  CachePlantillas,
  camposCargables,
  detalleRegistro,
  filaRegistro,
  plantillaParaFormulario,
  valoresDe,
} from './vistas';

/** Registro de procedimientos desde el lado del residente. */
export class RegistrosService {
  constructor(
    private readonly repositorio: RegistrosRepository,
    private readonly bus: BusEventos,
    private readonly pdf: ExportadorRegistros,
    private readonly hoy: () => Date = () => hoyBuenosAires(),
  ) {}

  /** Plantilla que corresponde a la inscripción (la del programa responsable) y datos del período. */
  async formulario(residenteId: number, inscripcionId?: number) {
    const ins = await this.inscripcionPropia(residenteId, inscripcionId);
    const plantilla = await new CachePlantillas(this.repositorio).obtener(await this.plantillaPara(ins));
    return {
      inscripcion: this.datosInscripcion(ins),
      plantilla: plantillaParaFormulario(plantilla),
    };
  }

  async listar(residenteId: number, filtros: { inscripcionId?: number; estado?: EstadoRegistro }) {
    const ins = await this.inscripcionPropia(residenteId, filtros.inscripcionId);
    const registros = await this.repositorio.listar({
      inscripcionId: ins.id,
      estado: filtros.estado,
    });
    const cache = new CachePlantillas(this.repositorio);
    return {
      inscripcion: this.datosInscripcion(ins),
      registros: await Promise.all(
        registros.map(async (r) => filaRegistro(r, await cache.obtener(r.plantillaId))),
      ),
    };
  }

  async detalle(residenteId: number, id: number) {
    const r = await this.registroPropio(residenteId, id);
    const plantilla = await new CachePlantillas(this.repositorio).obtener(r.plantillaId);
    const valores = valoresDe(r);
    return {
      ...detalleRegistro(r, plantilla, true),
      valores: Object.fromEntries(valores),
      plantillaFormulario: plantillaParaFormulario(plantilla, new Set(valores.keys())),
    };
  }

  /** PDF de un registro propio, igual al que imprime Docencia (con el paciente: es su propio registro). */
  async pdfPropio(residenteId: number, id: number) {
    const r = await this.registroPropio(residenteId, id);
    const plantilla = await new CachePlantillas(this.repositorio).obtener(r.plantillaId);
    return {
      contenido: await this.pdf.exportar([detalleRegistro(r, plantilla, true)], { unoPorPagina: true }),
      tipoContenido: this.pdf.tipoContenido,
      nombre: `registro-${r.numero}.pdf`,
    };
  }

  async crear(residenteId: number, dto: RegistroDto, actor: Actor) {
    const ins = await this.inscripcionPropia(residenteId, dto.inscripcionId);
    this.exigirActiva(ins);
    const plantillaId = await this.plantillaPara(ins);
    const plantilla = await new CachePlantillas(this.repositorio).obtener(plantillaId);
    const valores = this.validar(camposCargables(plantilla), dto, ins);

    const { id, numero } = await this.repositorio.crear(
      {
        residenteId,
        inscripcionId: ins.id,
        plantillaId,
        programaResponsableId: calcularProgramaResponsable(ins.programa, ins.anioActual),
        anioCursado: ins.anioActual,
        fechaDesde: dto.fechaDesde,
        fechaHasta: dto.fechaHasta,
      },
      valores,
    );
    this.auditar(actor, 'REGISTRO_ALTA', id, { numero });
    return this.detalle(residenteId, id);
  }

  /** Editar un registro que todavía no validó el docente. */
  async actualizar(residenteId: number, id: number, dto: RegistroDto, actor: Actor) {
    const r = await this.registroPropio(residenteId, id);
    const nuevoEstado = estadoRegistro(r.estado).editar();
    const ins = (await this.repositorio.inscripcion(r.inscripcionId))!;
    this.exigirActiva(ins);
    const plantilla = await new CachePlantillas(this.repositorio).obtener(r.plantillaId);
    const valores = this.validar(camposCargables(plantilla, new Set(valoresDe(r).keys())), dto, ins);

    await this.repositorio.actualizar(
      id,
      { fechaDesde: dto.fechaDesde, fechaHasta: dto.fechaHasta, estado: nuevoEstado },
      valores,
    );
    this.auditar(actor, 'REGISTRO_MODIFICADO', id, { numero: r.numero });
    return this.detalle(residenteId, id);
  }

  // -------------------------------------------------------------- auxiliares

  private validar(
    campos: Parameters<typeof validarValores>[0],
    dto: RegistroDto,
    ins: InscripcionParaRegistro,
  ) {
    const { valores, errores } = validarValores(campos, dto.valores);
    const erroresFecha = validarFechasRegistro(dto.fechaDesde, dto.fechaHasta, this.hoy(), {
      fechaInicio: ins.fechaInicio,
      fechaFin: ins.fechaFinReal ?? ins.fechaFinPrevista,
    });
    const todos = [...erroresFecha.map((mensaje) => ({ campoId: null, mensaje })), ...errores];
    if (todos.length > 0) {
      throw AppError.reglaDeNegocio(todos[0].mensaje, { errores: todos });
    }
    return valores;
  }

  private async inscripcionPropia(
    residenteId: number,
    inscripcionId?: number,
  ): Promise<InscripcionParaRegistro> {
    const ins = inscripcionId
      ? await this.repositorio.inscripcion(inscripcionId)
      : await this.repositorio.inscripcionActiva(residenteId);
    if (!ins || ins.residenteId !== residenteId) {
      throw inscripcionId
        ? AppError.noEncontrado('Inscripción')
        : AppError.reglaDeNegocio('No tenés un programa en curso');
    }
    return ins;
  }

  private async registroPropio(residenteId: number, id: number) {
    const r = await this.repositorio.registro(id);
    if (!r || r.residenteId !== residenteId) throw AppError.noEncontrado('Registro');
    return r;
  }

  /** En R1 con programa base se usa la plantilla del programa base; sin plantilla propia, la General. */
  private async plantillaPara(ins: InscripcionParaRegistro): Promise<number> {
    const responsable = calcularProgramaResponsable(ins.programa, ins.anioActual);
    return (
      (await this.repositorio.plantillaDelPrograma(responsable)) ??
      (await this.repositorio.plantillaGeneralId())
    );
  }

  private exigirActiva(ins: InscripcionParaRegistro) {
    if (ins.estado !== 'ACTIVA') {
      throw AppError.reglaDeNegocio('Es un programa finalizado: sus registros son de solo lectura');
    }
  }

  private datosInscripcion(ins: InscripcionParaRegistro) {
    return {
      id: ins.id,
      etiqueta: etiquetaInscripcion(ins),
      soloLectura: ins.estado !== 'ACTIVA',
      fechaInicio: ins.fechaInicio,
      fechaFin: ins.fechaFinReal ?? ins.fechaFinPrevista,
    };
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
