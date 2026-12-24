import { etiquetaAnio } from '../../shared/domain/anio-cursada';
import { etiquetaInscripcion } from '../../shared/domain/etiqueta-inscripcion';
import { hoyBuenosAires } from '../../shared/domain/fechas';
import {
  alcanceDePrograma,
  type EvaluacionAdeudada,
  evaluacionesQueCorresponden,
  primeraPendientePorInscripcion,
  type TurnoBasico,
  turnoIniciado,
} from '../../shared/domain/turnos';
import { AppError } from '../../shared/errors/app-error';
import type { Actor, BusEventos } from '../../shared/events/bus-eventos';
import { estadoEvaluacion, ETIQUETA_ESTADO_EVALUACION } from './dominio/estado-evaluacion';
import { calcularPuntaje, criteriosFaltantes, normalizarRespuestas } from './dominio/puntaje';
import type { GuardarEvaluacionDto } from './evaluaciones.dto';
import type {
  EvaluacionCompleta,
  EvaluacionesRepository,
  InscripcionParaEvaluar,
  Turno,
} from './evaluaciones.repository';
import { detalleEvaluacion, nombreEvaluador, residenteDe } from './vistas';

const clave = (inscripcionId: number, turnoId: number) => `${inscripcionId}|${turnoId}`;

/** Todo lo que le corresponde evaluar a un docente, calculado una vez por pedido. */
interface Asignaciones {
  turnos: Turno[];
  programaIds: number[];
  /** Evaluaciones que le tocan (turno ya iniciado, residente de sus programas en ese momento). */
  corresponden: EvaluacionAdeudada[];
  /** Evaluaciones ya existentes de sus programas, por "inscripción|turno". */
  existentes: Map<string, EvaluacionCompleta>;
  inscripciones: Map<number, InscripcionParaEvaluar>;
  /** De cada residente, el turno más viejo que todavía falta enviar (hay que cargarlas en orden). */
  primeraPendiente: Map<number, TurnoBasico>;
  pendientes: EvaluacionAdeudada[];
}

/**
 * Evaluaciones desde el lado del docente. Los turnos se abren el día 1 de su mes y no se cierran
 * nunca: lo que se adeuda se carga más tarde, de cada residente de la más vieja a la más nueva.
 * El JR evalúa a los de su programa, nunca a sí mismo.
 */
export class EvaluarService {
  constructor(
    private readonly repositorio: EvaluacionesRepository,
    private readonly bus: BusEventos,
    private readonly hoy: () => Date = () => hoyBuenosAires(),
  ) {}

  /** Turnos ya iniciados de sus programas, del más nuevo al más viejo, con cuántas le faltan. */
  async turnos(docenteId: number) {
    const a = await this.asignaciones(docenteId);
    const turnos = a.turnos.map((t) => ({
      ...t,
      pendientes: a.pendientes.filter((p) => p.turno.id === t.id).length,
    }));
    return {
      turnos,
      totalPendientes: a.pendientes.length,
      /** Turno más viejo con algo pendiente: por ahí conviene empezar. */
      turnoMasViejoPendiente: [...turnos].reverse().find((t) => t.pendientes > 0) ?? null,
    };
  }

  /** Listado del turno: Nº de documento, residente, puntaje, conformidad y estado. */
  async listado(docenteId: number, periodoId: number) {
    const a = await this.asignaciones(docenteId);
    const turno = this.turnoDe(a, periodoId);
    const filas = a.corresponden
      .filter((c) => c.turno.id === turno.id)
      .map((c) => this.fila(a, a.inscripciones.get(c.inscripcionId)!, turno, c.anio));
    // Evaluaciones del turno que ya no le corresponderían hoy (por ejemplo, una baja)
    for (const e of a.existentes.values()) {
      if (e.periodoId === turno.id && !filas.some((f) => f.inscripcionId === e.inscripcionId)) {
        filas.push(this.fila(a, e.inscripcion, turno, e.anioCursado));
      }
    }
    filas.sort(
      (x, y) =>
        x.residente.apellidos.localeCompare(y.residente.apellidos, 'es') ||
        x.residente.nombres.localeCompare(y.residente.nombres, 'es'),
    );
    return {
      turno,
      pendientes: filas.filter((f) => f.estado === 'NO_CARGADA').length,
      filas,
    };
  }

  /** Formulario: datos del residente, criterios con sus opciones y lo cargado hasta ahora. */
  async formulario(docenteId: number, periodoId: number, inscripcionId: number) {
    const a = await this.asignaciones(docenteId);
    const { turno, ins, existente, anio, bloqueadaPor } = await this.objetivo(
      a,
      docenteId,
      periodoId,
      inscripcionId,
    );
    const plantilla = existente
      ? (await this.repositorio.plantilla(existente.plantillaId))!
      : await this.repositorio.plantillaActiva();
    const editable = !bloqueadaPor && (!existente || estadoEvaluacion(existente.estado).editablePorDocente);
    return {
      turno,
      residente: residenteDe(ins),
      programa: etiquetaInscripcion(ins),
      anio: etiquetaAnio(anio, ins.programa.tipo),
      editable,
      bloqueadaPor,
      evaluacion: existente ? detalleEvaluacion(existente, plantilla) : null,
      plantilla: { id: plantilla.id, nombre: plantilla.nombre, version: plantilla.version },
      criterios: plantilla.criterios,
    };
  }

  /** Guarda el borrador o lo envía. El puntaje que queda guardado lo calcula siempre el backend. */
  async guardar(docenteId: number, dto: GuardarEvaluacionDto, actor: Actor) {
    const a = await this.asignaciones(docenteId);
    const { turno, ins, existente, anio, programaResponsableId, bloqueadaPor } = await this.objetivo(
      a,
      docenteId,
      dto.periodoId,
      dto.inscripcionId,
    );
    const estado = estadoEvaluacion(existente?.estado ?? 'NO_CARGADA');
    if (!estado.editablePorDocente) estado.enviar(); // lanza el mensaje que corresponde al estado
    if (bloqueadaPor) {
      throw AppError.reglaDeNegocio(
        `Las evaluaciones se cargan de la más vieja a la más nueva: primero completá la del ${bloqueadaPor}`,
      );
    }

    const plantilla = existente
      ? (await this.repositorio.plantilla(existente.plantillaId))!
      : await this.repositorio.plantillaActiva();
    const { respuestas, errores } = normalizarRespuestas(plantilla.criterios, dto.respuestas);
    if (errores.length > 0) throw AppError.solicitudInvalida(errores[0], { errores });

    let envio: { puntajeTotal: number } | null = null;
    if (dto.enviar) {
      const faltan = [
        ...criteriosFaltantes(plantilla.criterios, respuestas),
        ...(!dto.fortalezas ? ['Fortalezas'] : []),
        ...(!dto.debilidades ? ['Debilidades'] : []),
        ...(!dto.planMejoras ? ['Plan de mejoras'] : []),
      ];
      if (faltan.length > 0) {
        throw AppError.reglaDeNegocio('Para enviar la evaluación completá todos los criterios y los textos', {
          faltan,
        });
      }
      estado.enviar();
      envio = { puntajeTotal: calcularPuntaje(plantilla.criterios, respuestas) };
    }

    const id = await this.repositorio.guardarBorrador({
      inscripcionId: ins.id,
      periodoId: turno.id,
      plantillaId: plantilla.id,
      programaResponsableId,
      anioCursado: anio,
      evaluadorId: docenteId,
      fortalezas: dto.fortalezas,
      debilidades: dto.debilidades,
      planMejoras: dto.planMejoras,
      respuestas,
      envio,
    });
    if (id === null)
      throw AppError.conflicto('Otro docente envió esta evaluación mientras tanto. Actualizá la pantalla.');

    if (envio)
      this.bus.emitir('evaluacion.enviada', { evaluacionId: id, residenteId: ins.residenteId, docenteId });
    this.bus.emitir('accion.auditable', {
      actor,
      accion: envio ? 'EVALUACION_ENVIADA' : 'EVALUACION_BORRADOR',
      entidad: 'Evaluacion',
      entidadId: id,
      detalle: { turno: turno.nombre, residenteId: ins.residenteId, puntajeTotal: envio?.puntajeTotal },
    });
    return detalleEvaluacion((await this.repositorio.evaluacion(id))!, plantilla);
  }

  // -------------------------------------------------------------- auxiliares

  private async asignaciones(docenteId: number): Promise<Asignaciones> {
    const programas = await this.repositorio.programasDelDocente(docenteId);
    const programaIds = programas.map((p) => p.id);
    const alcances = [...new Set(programas.map((p) => alcanceDePrograma(p.tipo as never)))];
    if (alcances.length === 0) {
      return {
        turnos: [],
        programaIds,
        corresponden: [],
        existentes: new Map(),
        inscripciones: new Map(),
        primeraPendiente: new Map(),
        pendientes: [],
      };
    }
    const hoy = this.hoy();
    const [todos, inscripciones, ciclos, evaluaciones] = await Promise.all([
      this.repositorio.turnos(alcances),
      this.repositorio.inscripcionesEvaluables(),
      this.repositorio.iniciosDeCiclo(),
      this.repositorio.listar({ programaIds }),
    ]);
    const turnos = todos.filter((t) => turnoIniciado(t, hoy)).sort((x, y) => +y.fechaInicio - +x.fechaInicio);
    const existentes = new Map(
      evaluaciones
        .filter((e) => e.inscripcion.residenteId !== docenteId)
        .map((e) => [clave(e.inscripcionId, e.periodoId), e]),
    );
    const corresponden = evaluacionesQueCorresponden(inscripciones, turnos, ciclos, hoy).filter(
      (c) => c.residenteId !== docenteId && programaIds.includes(c.programaResponsableId),
    );
    const pendientes = corresponden.filter((c) => {
      const e = existentes.get(clave(c.inscripcionId, c.turno.id));
      return !e || e.estado === 'NO_CARGADA';
    });
    return {
      turnos,
      programaIds,
      corresponden,
      existentes,
      inscripciones: new Map(inscripciones.map((i) => [i.id, i])),
      primeraPendiente: primeraPendientePorInscripcion(pendientes),
      pendientes,
    };
  }

  private turnoDe(a: Asignaciones, periodoId: number): Turno {
    const turno = a.turnos.find((t) => t.id === periodoId);
    if (!turno) throw AppError.sinPermiso('El turno no está disponible para tus programas');
    return turno;
  }

  /** Lo que se va a ver o cargar: le corresponde, o es una evaluación existente de sus programas. */
  private async objetivo(a: Asignaciones, docenteId: number, periodoId: number, inscripcionId: number) {
    const turno = this.turnoDe(a, periodoId);
    const existente = a.existentes.get(clave(inscripcionId, periodoId)) ?? null;
    const corresponde = a.corresponden.find(
      (c) => c.inscripcionId === inscripcionId && c.turno.id === periodoId,
    );
    const ins =
      a.inscripciones.get(inscripcionId) ??
      existente?.inscripcion ??
      (await this.repositorio.inscripcion(inscripcionId));
    if (!ins) throw AppError.noEncontrado('Inscripción');
    if (ins.residenteId === docenteId) throw AppError.sinPermiso('No podés evaluarte a vos mismo');
    if (!existente && !corresponde)
      throw AppError.sinPermiso('El residente no está a tu cargo en este turno');
    return {
      turno,
      ins,
      existente,
      anio: existente?.anioCursado ?? corresponde!.anio,
      programaResponsableId: existente?.programaResponsableId ?? corresponde!.programaResponsableId,
      bloqueadaPor: this.bloqueadaPor(a, inscripcionId, turno, existente),
    };
  }

  /** Nombre del turno anterior que hay que cargar antes que este, si corresponde. */
  private bloqueadaPor(
    a: Asignaciones,
    inscripcionId: number,
    turno: Turno,
    e: EvaluacionCompleta | null,
  ): string | null {
    if (e && e.estado !== 'NO_CARGADA') return null;
    const primera = a.primeraPendiente.get(inscripcionId);
    return primera && primera.id !== turno.id && primera.fechaInicio < turno.fechaInicio
      ? primera.nombre
      : null;
  }

  private fila(a: Asignaciones, i: InscripcionParaEvaluar, turno: Turno, anio: string) {
    const e = a.existentes.get(clave(i.id, turno.id)) ?? null;
    const estado = e?.estado ?? 'NO_CARGADA';
    const bloqueadaPor = this.bloqueadaPor(a, i.id, turno, e);
    return {
      inscripcionId: i.id,
      evaluacionId: e?.id ?? null,
      residente: residenteDe(i),
      programa: etiquetaInscripcion(i),
      anio: etiquetaAnio(anio, i.programa.tipo),
      estado,
      etiquetaEstado: ETIQUETA_ESTADO_EVALUACION[estado],
      puntajeTotal: e && estado !== 'NO_CARGADA' ? e.puntajeTotal : null,
      conformidad: estado === 'EVALUACION_CERRADA',
      evaluador: e ? nombreEvaluador(e) : null,
      puedeEditar: estadoEvaluacion(estado).editablePorDocente && !bloqueadaPor,
      bloqueadaPor,
    };
  }
}
