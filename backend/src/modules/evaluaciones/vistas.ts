import { etiquetaAnio } from '../../shared/domain/anio-cursada';
import { etiquetaInscripcion, nombrePrograma } from '../../shared/domain/etiqueta-inscripcion';
import { ETIQUETA_ESTADO_EVALUACION } from './dominio/estado-evaluacion';
import { calcularPuntaje, puntajeMaximo, type RespuestaValida } from './dominio/puntaje';
import type {
  EvaluacionCompleta,
  InscripcionParaEvaluar,
  PlantillaEvaluacionCompleta,
} from './evaluaciones.repository';

export function nombreEvaluador(e: Pick<EvaluacionCompleta, 'evaluador'>): string | null {
  const ev = e.evaluador;
  return ev ? `${ev.apellidos}, ${ev.nombres}` : null;
}

export function residenteDe(i: InscripcionParaEvaluar) {
  return {
    id: i.residente.id,
    apellidos: i.residente.apellidos,
    nombres: i.residente.nombres,
    numeroDocumento: i.residente.numeroDocumento,
  };
}

function respuestas(e: EvaluacionCompleta): RespuestaValida[] {
  return e.respuestas.map((r) => ({
    criterioId: r.criterioId,
    opcionId: r.opcionId,
    realizado: r.realizado,
  }));
}

/** Puntaje a mostrar: el guardado si se envió; si es borrador, el parcial calculado en el backend. */
export function puntajeDe(e: EvaluacionCompleta, p: PlantillaEvaluacionCompleta): number {
  return e.puntajeTotal ?? calcularPuntaje(p.criterios, respuestas(e));
}

/** Fila de un listado de evaluaciones. */
export function filaEvaluacion(e: EvaluacionCompleta) {
  return {
    id: e.id,
    turno: { id: e.periodo.id, nombre: e.periodo.nombre },
    residente: residenteDe(e.inscripcion),
    programa: nombrePrograma(e.inscripcion.programa),
    programaResponsable: nombrePrograma(e.programaResponsable),
    anioCursado: e.anioCursado,
    anio: etiquetaAnio(e.anioCursado, e.inscripcion.programa.tipo),
    estado: e.estado,
    etiquetaEstado: ETIQUETA_ESTADO_EVALUACION[e.estado],
    puntajeTotal: e.estado === 'NO_CARGADA' ? null : e.puntajeTotal,
    conformidad: e.estado === 'EVALUACION_CERRADA',
    evaluador: nombreEvaluador(e),
    fechaEnvio: e.fechaEnvio,
    fechaConformidad: e.fechaConformidad,
  };
}

/** Criterios con las opciones y lo respondido (para el formulario y la lectura). */
export function criteriosConRespuesta(p: PlantillaEvaluacionCompleta, e: EvaluacionCompleta | null) {
  const porCriterio = new Map((e?.respuestas ?? []).map((r) => [r.criterioId, r]));
  return p.criterios.map((c) => {
    const r = porCriterio.get(c.id);
    const opcion = r?.opcionId ? c.opciones.find((o) => o.id === r.opcionId) : undefined;
    return {
      id: c.id,
      numero: c.numero,
      titulo: c.titulo,
      descripcion: c.descripcion,
      tipo: c.tipo,
      opciones: c.opciones,
      opcionId: opcion?.id ?? null,
      opcionElegida: opcion ?? null,
      realizado: r?.realizado ?? null,
    };
  });
}

/** Detalle completo de una evaluación. */
export function detalleEvaluacion(e: EvaluacionCompleta, p: PlantillaEvaluacionCompleta) {
  return {
    ...filaEvaluacion(e),
    numero: e.id,
    inscripcionId: e.inscripcionId,
    etiquetaInscripcion: etiquetaInscripcion(e.inscripcion),
    plantilla: { id: p.id, nombre: p.nombre, version: p.version },
    puntajeTotal: puntajeDe(e, p),
    puntajeMaximo: puntajeMaximo(p.criterios),
    criterios: criteriosConRespuesta(p, e),
    fortalezas: e.fortalezas,
    debilidades: e.debilidades,
    planMejoras: e.planMejoras,
    observacionResidente: e.observacionResidente,
    reaperturas: e.reaperturas.map((r) => ({
      motivo: r.motivo,
      fecha: r.fecha,
      habilitadaPor: `${r.habilitadaPor.apellidos}, ${r.habilitadaPor.nombres}`,
    })),
  };
}
