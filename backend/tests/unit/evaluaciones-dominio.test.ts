import { estadoEvaluacion } from '../../src/modules/evaluaciones/dominio/estado-evaluacion';
import {
  calcularPuntaje,
  criteriosFaltantes,
  normalizarRespuestas,
  puntajeMaximo,
  type CriterioPuntuable,
} from '../../src/modules/evaluaciones/dominio/puntaje';
import { programaEnMayusculas, turnoCorto } from '../../src/modules/evaluaciones/pdf-evaluacion';
import { fecha } from '../../src/shared/domain/fechas';
import {
  alcanceDePrograma,
  anioEnTurno,
  evaluacionesQueCorresponden,
  MESES_TURNO,
  nombreTurno,
  primeraPendientePorInscripcion,
  turnoIniciado,
} from '../../src/shared/domain/turnos';

/** 8 criterios A–E (opciones id = criterio*10 + puntos) y dos Realizado / No realizado. */
const criterios: CriterioPuntuable[] = [
  ...Array.from({ length: 8 }, (_, i) => ({
    id: i + 1,
    numero: String(i + 1),
    titulo: `Criterio ${i + 1}`,
    tipo: 'ESCALA' as const,
    opciones: [1, 2, 3, 4, 5].map((p) => ({ id: (i + 1) * 10 + p, letra: 'ABCDE'[p - 1], puntos: p })),
  })),
  { id: 9, numero: '9', titulo: 'Competencias', tipo: 'REALIZADO' as const, opciones: [] },
  { id: 10, numero: '9.1', titulo: 'Metas internacionales', tipo: 'REALIZADO' as const, opciones: [] },
];
const todas = (puntos: number) => [
  ...Array.from({ length: 8 }, (_, i) => ({ criterioId: i + 1, opcionId: (i + 1) * 10 + puntos })),
  { criterioId: 9, realizado: true },
  { criterioId: 10, realizado: false },
];

describe('Puntaje de la evaluación', () => {
  it('suma A=1 … E=5 en los 8 criterios (máximo 40); los realizados no suman', () => {
    // Arrange
    const { respuestas } = normalizarRespuestas(criterios, todas(5));
    // Act + Assert
    expect(calcularPuntaje(criterios, respuestas)).toBe(40);
    expect(calcularPuntaje(criterios, normalizarRespuestas(criterios, todas(1)).respuestas)).toBe(8);
    expect(puntajeMaximo(criterios)).toBe(40);
  });

  it('rechaza opciones de otro criterio y criterios desconocidos', () => {
    const { errores } = normalizarRespuestas(criterios, [
      { criterioId: 1, opcionId: 25 },
      { criterioId: 99, opcionId: 1 },
    ]);
    expect(errores).toHaveLength(2);
  });

  it('ignora lo que no corresponde al tipo y avisa qué falta para enviar', () => {
    const { respuestas } = normalizarRespuestas(criterios, [
      { criterioId: 1, opcionId: 13 },
      { criterioId: 9, opcionId: 13 }, // un "realizado" con opción: no cuenta
    ]);
    expect(respuestas).toEqual([{ criterioId: 1, opcionId: 13, realizado: null }]);
    expect(criteriosFaltantes(criterios, respuestas)).toHaveLength(9);
  });
});

describe('Estados de la evaluación (State)', () => {
  it('NO_CARGADA → DOCENTE_CARGO_EVALUACION → EVALUACION_CERRADA', () => {
    expect(estadoEvaluacion('NO_CARGADA').editablePorDocente).toBe(true);
    expect(estadoEvaluacion('NO_CARGADA').enviar()).toBe('DOCENTE_CARGO_EVALUACION');
    expect(estadoEvaluacion('DOCENTE_CARGO_EVALUACION').darConformidad()).toBe('EVALUACION_CERRADA');
  });

  it('enviada: bloqueada para el docente; solo Docencia la reabre', () => {
    const enviada = estadoEvaluacion('DOCENTE_CARGO_EVALUACION');
    expect(enviada.editablePorDocente).toBe(false);
    expect(() => enviada.enviar()).toThrow('solo Docencia puede habilitar la reedición');
    expect(enviada.reabrir()).toBe('NO_CARGADA');
  });

  it('cerrada: nadie la modifica ni la reabre', () => {
    const cerrada = estadoEvaluacion('EVALUACION_CERRADA');
    expect(() => cerrada.reabrir()).toThrow('no se puede reabrir');
    expect(() => cerrada.darConformidad()).toThrow('Ya diste conformidad');
    expect(() => cerrada.enviar()).toThrow('cerrada');
    expect(() => estadoEvaluacion('NO_CARGADA').darConformidad()).toThrow();
  });
});

describe('Turnos fijos y evaluaciones adeudadas', () => {
  const ciclos = [fecha('2025-09-01'), fecha('2026-09-01')];
  const hoy = fecha('2026-11-26');
  const turno = (id: number, mes: number) => ({
    id,
    nombre: nombreTurno('RESIDENCIAS', mes, 2026),
    alcance: 'RESIDENCIAS' as const,
    fechaInicio: fecha(`2026-${String(mes).padStart(2, '0')}-01`),
  });
  const turnos = [turno(1, 2), turno(2, 5), turno(3, 8), turno(4, 11)];
  const cardiologia = {
    id: 20,
    tipo: 'RESIDENCIA_BASICA' as const,
    duracionAnios: 4,
    tieneJefeResidentes: true,
    programaBaseId: 10,
    aniosEnProgramaBase: 1,
  };
  const r2 = {
    id: 7,
    residenteId: 70,
    estado: 'ACTIVA',
    anioActual: '2',
    fechaInicio: fecha('2025-09-01'),
    fechaFinReal: null,
    programa: cardiologia,
  };

  it('los nombres son siempre "Turno Mes Año - Residentes/Fellows"', () => {
    expect(nombreTurno('RESIDENCIAS', 11, 2026)).toBe('Turno Noviembre 2026 - Residentes');
    expect(nombreTurno('FELLOWSHIPS', 7, 2027)).toBe('Turno Julio 2027 - Fellows');
    expect(MESES_TURNO).toEqual({ RESIDENCIAS: [2, 5, 8, 11], FELLOWSHIPS: [2, 7] });
  });

  it('un turno se abre el día 1 de su mes y no se cierra nunca', () => {
    expect(turnoIniciado(turnos[0], fecha('2030-01-01'))).toBe(true);
    expect(turnoIniciado({ fechaInicio: fecha('2027-02-01') }, hoy)).toBe(false);
  });

  it('el año que cursaba en un turno pasado sale de los ciclos lectivos que empezaron después', () => {
    expect(anioEnTurno(r2, turnos[2], ciclos, hoy)).toBe('1'); // agosto: todavía R1
    expect(anioEnTurno(r2, turnos[3], ciclos, hoy)).toBe('2');
    expect(
      anioEnTurno({ ...r2, anioActual: '1', fechaInicio: fecha('2026-09-01') }, turnos[2], ciclos, hoy),
    ).toBeNull();
  });

  it('a un R2 de Cardiología le corresponden los turnos de R1 con Clínica Médica y los de R2 con Cardiología', () => {
    const corresponden = evaluacionesQueCorresponden([r2], turnos, ciclos, hoy);
    expect(corresponden.map((c) => [c.turno.id, c.anio, c.programaResponsableId])).toEqual([
      [1, '1', 10],
      [2, '1', 10],
      [3, '1', 10],
      [4, '2', 20],
    ]);
  });

  it('las bajas no se evalúan y un egresado solo hasta su egreso', () => {
    expect(evaluacionesQueCorresponden([{ ...r2, estado: 'BAJA' }], turnos, ciclos, hoy)).toEqual([]);
    const egresado = { ...r2, estado: 'EGRESADO', anioActual: '4', fechaFinReal: fecha('2026-08-31') };
    expect(evaluacionesQueCorresponden([egresado], turnos, ciclos, hoy).map((c) => c.turno.id)).toEqual([
      1, 2, 3,
    ]);
  });

  it('de cada residente se carga primero la más vieja que falta', () => {
    const pendientes = evaluacionesQueCorresponden([r2], turnos, ciclos, hoy).slice(1);
    expect(primeraPendientePorInscripcion(pendientes).get(7)?.id).toBe(2);
    expect(alcanceDePrograma('FELLOWSHIP')).toBe('FELLOWSHIPS');
  });
});

describe('Encabezado del PDF', () => {
  it('usa el turno corto y el programa en mayúsculas', () => {
    expect(turnoCorto('Turno Febrero 2026 - Residentes')).toBe('Turno Febrero 2026');
    expect(programaEnMayusculas('Clínica Médica')).toBe('RESIDENCIA CLÍNICA MÉDICA');
    expect(programaEnMayusculas('Fellowship de Cirugía de Hombro y Codo')).toBe(
      'FELLOWSHIP DE CIRUGÍA DE HOMBRO Y CODO',
    );
  });
});
