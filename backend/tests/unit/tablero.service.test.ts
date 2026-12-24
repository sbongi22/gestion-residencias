import type { TableroRepository } from '../../src/modules/tablero/tablero.repository';
import { TableroService } from '../../src/modules/tablero/tablero.service';
import type { InscripcionEvaluable, TurnoBasico } from '../../src/shared/domain/turnos';

const hoy = new Date('2026-11-28T00:00:00Z');
const mayo: TurnoBasico = {
  id: 1,
  nombre: 'Turno Mayo 2026 - Residentes',
  alcance: 'RESIDENCIAS',
  fechaInicio: new Date('2026-05-01T00:00:00Z'),
};
const noviembre: TurnoBasico = {
  id: 2,
  nombre: 'Turno Noviembre 2026 - Residentes',
  alcance: 'RESIDENCIAS',
  fechaInicio: new Date('2026-11-01T00:00:00Z'),
};

function inscripcion(
  id: number,
  residenteId: number,
  programaId: number,
  anioActual = '2',
): InscripcionEvaluable {
  return {
    id,
    residenteId,
    estado: 'ACTIVA',
    anioActual,
    fechaInicio: new Date('2025-09-01T00:00:00Z'),
    fechaFinReal: null,
    programa: {
      id: programaId,
      tipo: 'RESIDENCIA_BASICA',
      duracionAnios: 4,
      tieneJefeResidentes: true,
      programaBaseId: null,
      aniosEnProgramaBase: 1,
    },
  } as InscripcionEvaluable;
}

function repositorio(extra: Partial<TableroRepository> = {}): TableroRepository {
  return {
    turnosIniciados: async () => [noviembre, mayo],
    iniciosDeCiclo: async () => [new Date('2025-09-01T00:00:00Z'), new Date('2026-09-01T00:00:00Z')],
    inscripcionesEvaluables: async () => [
      inscripcion(1, 101, 10),
      inscripcion(2, 102, 10),
      inscripcion(3, 103, 20),
    ],
    // La inscripción 1 ya tiene la de noviembre enviada
    evaluacionesCargadas: async (ids) => new Set(ids.includes(2) ? ['1|2'] : []),
    evaluacionesPorEstado: async (_ids, estado) =>
      estado === 'DOCENTE_CARGO_EVALUACION' ? [{ programaId: 10, cantidad: 1 }] : [],
    registrosPendientes: async () => [{ programaId: 10, cantidad: 4 }],
    fichasSinFirmar: async () => [{ programaId: 20, cantidad: 2 }],
    ultimaMatrizPorPrograma: async () =>
      new Map([
        [10, 'VALIDADA' as const],
        [20, 'BORRADOR' as const],
      ]),
    programasActivos: async () => [
      {
        id: 10,
        nombre: 'Clínica Médica',
        tipo: 'RESIDENCIA_BASICA',
        docentes: [
          { id: 1, tratamiento: 'Dr.', apellidos: 'Sosa', nombres: 'Martín' },
          { id: 5, tratamiento: 'Dr.', apellidos: 'Aguirre', nombres: 'Tomás' },
        ],
      },
      {
        id: 20,
        nombre: 'Pediatría',
        tipo: 'RESIDENCIA_BASICA',
        docentes: [{ id: 1, tratamiento: 'Dr.', apellidos: 'Sosa', nombres: 'Martín' }],
      },
      { id: 30, nombre: 'Fellowship de Retina', tipo: 'FELLOWSHIP', docentes: [] },
    ],
    jefesDeResidentes: async () => new Set([5]),
    ...extra,
  };
}

describe('TableroService', () => {
  it('sin turno elegido suma todos los turnos abiertos', async () => {
    const t = await new TableroService(repositorio(), () => hoy).tablero();
    expect(t.turno).toBeNull();
    // 3 inscripciones x 2 turnos = 6, menos la ya enviada
    expect(t.totales.sinCargar).toBe(5);
    expect(t.totales).toMatchObject({
      sinConformidad: 1,
      registrosPendientes: 4,
      fichasSinFirmar: 2,
      matricesSinValidar: 1,
      programasSinMatriz: 1,
    });
  });

  it('con un turno elegido cuenta solo ese y marca lo que no se evalúa', async () => {
    const t = await new TableroService(repositorio(), () => hoy).tablero(noviembre.id);
    expect(t.turno?.id).toBe(noviembre.id);
    const clinica = t.programas.find((p) => p.id === 10)!;
    expect(clinica.sinCargar).toBe(1); // la 2; la 1 ya está enviada
    expect(t.programas.find((p) => p.id === 30)!.evaluaEnTurno).toBe(false);
  });

  it('un turno que no está abierto es 404', async () => {
    await expect(new TableroService(repositorio(), () => hoy).tablero(99)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('por docente suma sus programas; el JR no suma registros ni matrices', async () => {
    const t = await new TableroService(repositorio(), () => hoy).tablero();
    const sosa = t.docentes.find((d) => d.id === 1)!;
    expect(sosa).toMatchObject({
      programas: ['Clínica Médica', 'Pediatría'],
      registrosPendientes: 4,
      matricesSinValidar: 1,
      sinCargar: 5,
    });
    const jr = t.docentes.find((d) => d.id === 5)!;
    expect(jr).toMatchObject({ esJefeDeResidentes: true, registrosPendientes: 0, matricesSinValidar: 0 });
    expect(t.programas.find((p) => p.id === 10)!.docentes).toEqual([
      'Dr. Sosa, Martín',
      'Dr. Aguirre, Tomás (JR)',
    ]);
  });
});
