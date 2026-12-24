import { hoyBuenosAires } from '../../shared/domain/fechas';
import type { AlcanceTurno } from '../../generated/prisma/enums';
import { MESES_TURNO, nombreTurno } from '../../shared/domain/turnos';
import { AppError } from '../../shared/errors/app-error';
import type { Actor, BusEventos } from '../../shared/events/bus-eventos';
import { estadoEvaluacion } from './dominio/estado-evaluacion';
import type { AbrirTurnoDto, FiltroEvaluacionesDto } from './evaluaciones.dto';
import type { EvaluacionesRepository, FiltroEvaluaciones } from './evaluaciones.repository';
import type { ExportadorEvaluaciones } from './pdf-evaluacion';
import { detalleEvaluacion, filaEvaluacion } from './vistas';

export const MAXIMO_IMPRESION = 200;

/** Docencia (admin): turnos fijos, listado con filtros, reedición, impresión y plantillas de evaluación. */
export class GestionEvaluacionesService {
  constructor(
    private readonly repositorio: EvaluacionesRepository,
    private readonly exportador: ExportadorEvaluaciones,
    private readonly bus: BusEventos,
    private readonly hoy: () => Date = () => hoyBuenosAires(),
  ) {}

  // -------------------------------------------------------------- turnos

  async turnos() {
    const [turnos, cantidades] = await Promise.all([
      this.repositorio.turnos(),
      this.repositorio.contarEvaluacionesPorTurno(),
    ]);
    return turnos.map((t) => ({ ...t, cantidadEvaluaciones: cantidades.get(t.id) ?? 0 }));
  }

  /**
   * Turnos que se pueden abrir: los fijos de este año y del anterior cuyo mes ya empezó, que todavía
   * no se abrieron y no son anteriores al primer turno de su tipo cargado en el sistema.
   */
  async turnosDisponibles() {
    const hoy = this.hoy();
    const existentes = await this.repositorio.turnos();
    const anioActual = hoy.getUTCFullYear();
    const disponibles: { alcance: AlcanceTurno; mes: number; anioAcademico: number; nombre: string }[] = [];
    for (const anio of [anioActual, anioActual - 1]) {
      for (const [alcance, meses] of Object.entries(MESES_TURNO) as [AlcanceTurno, number[]][]) {
        const primero = existentes
          .filter((t) => t.alcance === alcance)
          .reduce<Date | null>((min, t) => (!min || t.fechaInicio < min ? t.fechaInicio : min), null);
        for (const mes of [...meses].reverse()) {
          const inicio = inicioDelMes(anio, mes);
          if (inicio > hoy) continue;
          if (primero ? inicio < primero : anio !== anioActual) continue;
          if (existentes.some((t) => t.alcance === alcance && t.mes === mes && t.anioAcademico === anio))
            continue;
          disponibles.push({ alcance, mes, anioAcademico: anio, nombre: nombreTurno(alcance, mes, anio) });
        }
      }
    }
    return disponibles.sort(
      (x, y) => +inicioDelMes(y.anioAcademico, y.mes) - +inicioDelMes(x.anioAcademico, x.mes),
    );
  }

  /** Abre un turno: desde ese momento los docentes lo ven y queda abierto siempre. */
  async abrirTurno(dto: AbrirTurnoDto, actor: Actor) {
    if (!MESES_TURNO[dto.alcance].includes(dto.mes)) {
      throw AppError.solicitudInvalida(
        dto.alcance === 'RESIDENCIAS'
          ? 'Los turnos de residencias son en febrero, mayo, agosto y noviembre'
          : 'Los turnos de fellowships son en febrero y julio',
      );
    }
    const fechaInicio = inicioDelMes(dto.anioAcademico, dto.mes);
    const nombre = nombreTurno(dto.alcance, dto.mes, dto.anioAcademico);
    if (fechaInicio > this.hoy())
      throw AppError.reglaDeNegocio(`El ${nombre} todavía no empezó: se abre desde su mes`);
    const t = await this.repositorio.crearTurno({ ...dto, nombre, fechaInicio });
    if (!t) throw AppError.conflicto(`El ${nombre} ya está abierto`);
    this.auditar(actor, 'TURNO_ABIERTO', 'PeriodoEvaluacion', t.id, { nombre });
    return t;
  }

  // -------------------------------------------------------------- evaluaciones

  async listar(f: FiltroEvaluacionesDto & { pagina: number; porPagina: number }) {
    const filtro = aFiltro(f);
    const [total, evaluaciones] = await Promise.all([
      this.repositorio.contar(filtro),
      this.repositorio.listar(filtro, { saltar: (f.pagina - 1) * f.porPagina, tomar: f.porPagina }),
    ]);
    return {
      total,
      pagina: f.pagina,
      porPagina: f.porPagina,
      evaluaciones: evaluaciones.map((e) => ({ ...filaEvaluacion(e), fechaImpresion: e.fechaImpresion })),
    };
  }

  async detalle(id: number) {
    const e = await this.repositorio.evaluacion(id);
    if (!e) throw AppError.noEncontrado('Evaluación');
    return detalleEvaluacion(e, (await this.repositorio.plantilla(e.plantillaId))!);
  }

  /** Vuelve a NO_CARGADA una evaluación enviada y sin conformidad. Una cerrada no se reabre nunca. */
  async reabrir(id: number, motivo: string, actor: Actor) {
    const e = await this.repositorio.evaluacion(id);
    if (!e) throw AppError.noEncontrado('Evaluación');
    estadoEvaluacion(e.estado).reabrir();
    if (!(await this.repositorio.reabrir(id, actor.usuarioId!, motivo))) {
      throw AppError.conflicto(
        'La evaluación cambió de estado mientras tanto (¿el residente dio conformidad?)',
      );
    }
    this.bus.emitir('evaluacion.reabierta', { evaluacionId: id, motivo });
    this.auditar(actor, 'EVALUACION_REEDICION_HABILITADA', 'Evaluacion', id, {
      motivo,
      turno: e.periodo.nombre,
      puntajeAnterior: e.puntajeTotal,
    });
    return this.detalle(id);
  }

  async pdf(id: number, actor: Actor) {
    const d = await this.detalle(id);
    if (d.estado === 'NO_CARGADA')
      throw AppError.reglaDeNegocio('La evaluación todavía no fue enviada por el docente');
    this.auditar(actor, 'EVALUACION_IMPRESA', 'Evaluacion', id);
    await this.repositorio.marcarImpresas([id], new Date());
    return {
      contenido: await this.exportador.exportar([d]),
      tipoContenido: 'application/pdf',
      nombre: `evaluacion-${d.residente.numeroDocumento}-${d.id}.pdf`,
    };
  }

  /** Varias evaluaciones enviadas en un solo PDF (una por página). */
  async imprimir(f: FiltroEvaluacionesDto, actor: Actor) {
    const filtro: FiltroEvaluaciones = {
      ...aFiltro(f),
      ...(f.estado ? {} : { estados: ['DOCENTE_CARGO_EVALUACION', 'EVALUACION_CERRADA'] }),
    };
    if (f.estado === 'NO_CARGADA')
      throw AppError.reglaDeNegocio('Las evaluaciones no cargadas no se imprimen');
    const total = await this.repositorio.contar(filtro);
    if (total === 0) throw AppError.reglaDeNegocio('No hay evaluaciones enviadas con esos filtros');
    if (total > MAXIMO_IMPRESION) {
      throw AppError.reglaDeNegocio(
        `Son ${total} evaluaciones: el máximo por impresión es ${MAXIMO_IMPRESION}. Acotá los filtros.`,
      );
    }
    const evaluaciones = await this.repositorio.listar(filtro);
    const plantillas = new Map<number, Awaited<ReturnType<EvaluacionesRepository['plantilla']>>>();
    const detalles = [];
    for (const e of evaluaciones) {
      if (!plantillas.has(e.plantillaId))
        plantillas.set(e.plantillaId, await this.repositorio.plantilla(e.plantillaId));
      detalles.push(detalleEvaluacion(e, plantillas.get(e.plantillaId)!));
    }
    this.auditar(actor, 'EVALUACIONES_IMPRESAS', 'Evaluacion', undefined, {
      cantidad: detalles.length,
      filtros: f,
    });
    await this.repositorio.marcarImpresas(
      evaluaciones.map((e) => e.id),
      new Date(),
    );
    return {
      contenido: await this.exportador.exportar(detalles),
      tipoContenido: 'application/pdf',
      nombre: 'evaluaciones.pdf',
    };
  }

  /** Vuelve a "sin imprimir" (por ejemplo, si la hoja se perdió o la impresora falló). */
  async desmarcarImpresa(id: number, actor: Actor) {
    const e = await this.repositorio.evaluacion(id);
    if (!e) throw AppError.noEncontrado('Evaluación');
    if (!(await this.repositorio.desmarcarImpresa(id))) {
      throw AppError.reglaDeNegocio('La evaluación no estaba marcada como impresa');
    }
    this.auditar(actor, 'EVALUACION_IMPRESION_DESMARCADA', 'Evaluacion', id, { turno: e.periodo.nombre });
    return { id, fechaImpresion: null };
  }

  // -------------------------------------------------------------- plantillas (solo lectura)

  plantillas() {
    return this.repositorio.plantillas();
  }

  async plantilla(id: number) {
    const p = await this.repositorio.plantilla(id);
    if (!p) throw AppError.noEncontrado('Plantilla de evaluación');
    return p;
  }

  // -------------------------------------------------------------- auxiliares

  private auditar(
    actor: Actor,
    accion: string,
    entidad: string,
    id: number | undefined,
    detalle?: Record<string, unknown>,
  ) {
    this.bus.emitir('accion.auditable', { actor, accion, entidad, entidadId: id, detalle });
  }
}

function aFiltro(f: FiltroEvaluacionesDto): FiltroEvaluaciones {
  return {
    periodoId: f.periodoId,
    programaIds: f.programaId ? [f.programaId] : undefined,
    estado: f.estado,
    buscar: f.buscar,
    impresa: f.impresion === undefined ? undefined : f.impresion === 'SI',
  };
}

function inicioDelMes(anio: number, mes: number): Date {
  return new Date(Date.UTC(anio, mes - 1, 1));
}
