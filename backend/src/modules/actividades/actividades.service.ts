import { etiquetaInscripcion, nombrePrograma } from '../../shared/domain/etiqueta-inscripcion';
import { fechaNumerica, hoyBuenosAires } from '../../shared/domain/fechas';
import { AppError } from '../../shared/errors/app-error';
import type { Actor, BusEventos } from '../../shared/events/bus-eventos';
import type { ActividadDto, FiltroActividadesDto, TipoCatalogoDto } from './actividades.dto';
import type {
  Actividad,
  ActividadesRepository,
  Catalogo,
  DatosActividad,
  FilaActividad,
  InscripcionActividades,
} from './actividades.repository';

/** Actividades académicas del residente: solo se registran, nadie las valida. */
export class ActividadesService {
  constructor(
    private readonly repositorio: ActividadesRepository,
    private readonly bus: BusEventos,
    private readonly hoy: () => Date = () => hoyBuenosAires(),
  ) {}

  /** Datos personales (solo lectura) y catálogos del formulario "Complete una nueva actividad académica". */
  async formulario(residenteId: number, inscripcionId?: number) {
    const ins = await this.inscripcionPropia(residenteId, inscripcionId);
    const [tiposActividad, tiposAsistencia] = await Promise.all([
      this.repositorio.tipos('actividad', true),
      this.repositorio.tipos('asistencia', true),
    ]);
    return {
      inscripcion: datosInscripcion(ins),
      residente: ins.residente,
      tiposActividad: tiposActividad.map(({ id, nombre }) => ({ id, nombre })),
      tiposAsistencia: tiposAsistencia.map(({ id, nombre, esPorDefecto }) => ({ id, nombre, esPorDefecto })),
    };
  }

  async listar(residenteId: number, inscripcionId?: number) {
    const ins = await this.inscripcionPropia(residenteId, inscripcionId);
    const actividades = await this.repositorio.actividadesDe(ins.id);
    return { inscripcion: datosInscripcion(ins), actividades: actividades.map(vistaActividad) };
  }

  async detalle(residenteId: number, id: number) {
    const a = await this.actividadPropia(residenteId, id);
    const ins = (await this.repositorio.inscripcion(a.inscripcionId))!;
    return { ...vistaActividad(a), editable: ins.estado === 'ACTIVA' };
  }

  async crear(residenteId: number, dto: ActividadDto, actor: Actor) {
    const ins = await this.inscripcionPropia(residenteId, dto.inscripcionId);
    exigirEnCurso(ins);
    const datos = await this.validar(ins, dto);
    const a = await this.repositorio.crear(ins.id, datos);
    this.auditar(actor, 'ACTIVIDAD_ALTA', a.id, { tipo: a.tipoActividad.nombre });
    return vistaActividad(a);
  }

  async actualizar(residenteId: number, id: number, dto: ActividadDto, actor: Actor) {
    const actual = await this.actividadPropia(residenteId, id);
    const ins = (await this.repositorio.inscripcion(actual.inscripcionId))!;
    exigirEnCurso(ins);
    const datos = await this.validar(ins, dto, actual);
    const a = await this.repositorio.actualizar(id, datos);
    this.auditar(actor, 'ACTIVIDAD_MODIFICACION', id, { tipo: a.tipoActividad.nombre });
    return vistaActividad(a);
  }

  async borrar(residenteId: number, id: number, actor: Actor) {
    const actual = await this.actividadPropia(residenteId, id);
    exigirEnCurso((await this.repositorio.inscripcion(actual.inscripcionId))!);
    await this.repositorio.borrar(id);
    this.auditar(actor, 'ACTIVIDAD_BAJA', id, {
      tipo: actual.tipoActividad.nombre,
      fechaEvento: fechaNumerica(actual.fechaEvento),
    });
  }

  /** Tipos vigentes (o el que ya tenía, si lo dieron de baja después) y fecha dentro del programa. */
  private async validar(
    ins: InscripcionActividades,
    dto: ActividadDto,
    actual?: Actividad,
  ): Promise<DatosActividad> {
    const [actividad, asistencia] = await Promise.all([
      this.repositorio.tipo('actividad', dto.tipoActividadId),
      this.repositorio.tipo('asistencia', dto.tipoAsistenciaId),
    ]);
    if (!actividad || (!actividad.activo && actual?.tipoActividad.id !== actividad.id)) {
      throw AppError.solicitudInvalida('El tipo de actividad no existe o ya no se usa');
    }
    if (!asistencia || (!asistencia.activo && actual?.tipoAsistencia.id !== asistencia.id)) {
      throw AppError.solicitudInvalida('El tipo de asistencia no existe o ya no se usa');
    }
    if (dto.fechaEvento > this.hoy()) {
      throw AppError.reglaDeNegocio('La fecha del evento no puede ser posterior a hoy');
    }
    if (dto.fechaEvento < ins.fechaInicio) {
      throw AppError.reglaDeNegocio(
        `La fecha del evento no puede ser anterior al inicio del programa (${fechaNumerica(ins.fechaInicio)})`,
      );
    }
    return {
      tipoActividadId: dto.tipoActividadId,
      tipoAsistenciaId: dto.tipoAsistenciaId,
      fechaEvento: dto.fechaEvento,
      titulo: dto.titulo,
      lugar: dto.lugar,
      comentarios: dto.comentarios,
    };
  }

  private async inscripcionPropia(residenteId: number, inscripcionId?: number) {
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

  private async actividadPropia(residenteId: number, id: number) {
    const a = await this.repositorio.actividad(id);
    if (!a || a.residenteId !== residenteId) throw AppError.noEncontrado('Actividad');
    return a;
  }

  private auditar(actor: Actor, accion: string, id: number, detalle: Record<string, unknown>) {
    this.bus.emitir('accion.auditable', {
      actor,
      accion,
      entidad: 'ActividadAcademica',
      entidadId: id,
      detalle,
    });
  }
}

/** Admin: listado de actividades de todos los residentes y catálogos de tipos. */
export class GestionActividadesService {
  constructor(
    private readonly repositorio: ActividadesRepository,
    private readonly bus: BusEventos,
  ) {}

  async listado(filtro: FiltroActividadesDto, pagina: number, porPagina: number) {
    const [total, filas] = await Promise.all([
      this.repositorio.contar(filtro),
      this.repositorio.listado(filtro, { saltar: (pagina - 1) * porPagina, tomar: porPagina }),
    ]);
    return { total, pagina, porPagina, filas: filas.map(vistaFila) };
  }

  async exportarCsv(filtro: FiltroActividadesDto) {
    const filas = (await this.repositorio.listado(filtro)).map(vistaFila);
    const encabezado = [
      'Fecha',
      'DNI',
      'Residente',
      'Programa',
      'Tipo de actividad',
      'Título',
      'Lugar',
      'Asistencia',
      'Comentarios',
    ];
    const lineas = [
      encabezado,
      ...filas.map((f) => [
        fechaNumerica(f.fechaEvento),
        f.residente.numeroDocumento,
        `${f.residente.apellidos}, ${f.residente.nombres}`,
        f.programa,
        f.tipoActividad,
        f.titulo ?? '',
        f.lugar ?? '',
        f.tipoAsistencia,
        f.comentarios ?? '',
      ]),
    ].map((l) => l.map(celdaCsv).join(';'));
    return {
      contenido: Buffer.from('\uFEFF' + lineas.join('\r\n'), 'utf8'),
      tipoContenido: 'text/csv; charset=utf-8',
      nombre: 'actividades-academicas.csv',
    };
  }

  async catalogos() {
    const [tiposActividad, tiposAsistencia] = await Promise.all([
      this.repositorio.tipos('actividad', false),
      this.repositorio.tipos('asistencia', false),
    ]);
    return { tiposActividad, tiposAsistencia };
  }

  async crearTipo(catalogo: Catalogo, dto: TipoCatalogoDto, actor: Actor) {
    if (await this.repositorio.tipoPorNombre(catalogo, dto.nombre)) {
      throw AppError.conflicto(`Ya existe "${dto.nombre}"`);
    }
    const t = await this.repositorio.crearTipo(catalogo, dto.nombre);
    this.auditar(actor, 'CATALOGO_ALTA', catalogo, t.id, { nombre: t.nombre });
    return t;
  }

  async actualizarTipo(catalogo: Catalogo, id: number, dto: TipoCatalogoDto, actor: Actor) {
    const actual = await this.repositorio.tipo(catalogo, id);
    if (!actual)
      throw AppError.noEncontrado(catalogo === 'actividad' ? 'Tipo de actividad' : 'Tipo de asistencia');
    const otro = await this.repositorio.tipoPorNombre(catalogo, dto.nombre);
    if (otro && otro.id !== id) throw AppError.conflicto(`Ya existe "${dto.nombre}"`);
    if (catalogo === 'asistencia') {
      if (actual.esPorDefecto && dto.activo === false) {
        throw AppError.reglaDeNegocio('El valor por defecto no se puede desactivar: primero elegí otro');
      }
      if (dto.esPorDefecto && dto.activo === false) {
        throw AppError.reglaDeNegocio('El valor por defecto tiene que estar activo');
      }
    }
    const t = await this.repositorio.actualizarTipo(catalogo, id, {
      nombre: dto.nombre,
      activo: dto.activo,
      esPorDefecto: catalogo === 'asistencia' && dto.esPorDefecto ? true : undefined,
    });
    this.auditar(actor, 'CATALOGO_MODIFICACION', catalogo, id, {
      antes: actual.nombre,
      nombre: t.nombre,
      activo: t.activo,
    });
    return t;
  }

  private auditar(
    actor: Actor,
    accion: string,
    catalogo: Catalogo,
    id: number,
    detalle: Record<string, unknown>,
  ) {
    this.bus.emitir('accion.auditable', {
      actor,
      accion,
      entidad: catalogo === 'actividad' ? 'TipoActividad' : 'TipoAsistencia',
      entidadId: id,
      detalle,
    });
  }
}

function datosInscripcion(ins: InscripcionActividades) {
  return {
    id: ins.id,
    etiqueta: etiquetaInscripcion(ins),
    soloLectura: ins.estado !== 'ACTIVA',
    fechaInicio: ins.fechaInicio,
  };
}

function exigirEnCurso(ins: InscripcionActividades) {
  if (ins.estado !== 'ACTIVA') {
    throw AppError.reglaDeNegocio('Es un programa finalizado: sus actividades son de solo lectura');
  }
}

function vistaActividad(a: Actividad) {
  return {
    id: a.id,
    fechaEvento: a.fechaEvento,
    tipoActividad: a.tipoActividad,
    tipoAsistencia: a.tipoAsistencia,
    titulo: a.titulo,
    lugar: a.lugar,
    comentarios: a.comentarios,
    creadoEn: a.creadoEn,
  };
}

function vistaFila(f: FilaActividad) {
  return {
    id: f.id,
    fechaEvento: f.fechaEvento,
    residente: f.inscripcion.residente,
    programa: nombrePrograma(f.inscripcion.programa),
    tipoActividad: f.tipoActividad.nombre,
    tipoAsistencia: f.tipoAsistencia.nombre,
    titulo: f.titulo,
    lugar: f.lugar,
    comentarios: f.comentarios,
  };
}

/** Celda CSV para Excel en español (separador ";"); neutraliza fórmulas. */
function celdaCsv(v: string): string {
  const seguro = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[";\r\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}
