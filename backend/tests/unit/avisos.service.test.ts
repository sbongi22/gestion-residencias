import type { AvisosRepository, Candidato } from '../../src/modules/avisos/avisos.repository';
import { AvisosService } from '../../src/modules/avisos/avisos.service';
import type { EstrategiaAviso } from '../../src/modules/avisos/estrategias';
import { BusEventos } from '../../src/shared/events/bus-eventos';

const actor = { usuarioId: 1, rolActivo: 'ADMIN' as const };
const AHORA = new Date('2026-11-25T15:00:00Z'); // 12:00 en Buenos Aires

const candidato = (id: number): Candidato => ({
  usuarioId: id,
  apellidos: `Apellido${id}`,
  nombres: 'Ana',
  email: `r${id}@ejemplo.com`,
  programa: { nombre: 'Nutrición', tipo: 'FELLOWSHIP' },
  pendiente: '1 evaluación: Turno Noviembre 2026',
});

function armar(ultimos: [number, Date][] = []) {
  const repo: jest.Mocked<AvisosRepository> = {
    pendientesDeActivacion: jest.fn(),
    conEvaluacionesSinConformidad: jest.fn(),
    conFichaSinFirmar: jest.fn(),
    ultimosAvisos: jest.fn().mockResolvedValue(new Map(ultimos)),
    registrar: jest.fn(),
    historial: jest.fn(),
    docentesHabilitados: jest.fn(),
  };
  const estrategia: jest.Mocked<EstrategiaAviso> = {
    tipo: 'EVALUACIONES',
    titulo: 'Evaluaciones',
    destinatarios: 'RESIDENTES',
    candidatos: jest.fn().mockResolvedValue([candidato(10), candidato(11)]),
    enviar: jest.fn(),
  };
  return { servicio: new AvisosService(repo, [estrategia], new BusEventos(), () => AHORA), repo, estrategia };
}

describe('AvisosService', () => {
  it('muestra la especialidad y si ya se le avisó hoy (según el día de Buenos Aires)', async () => {
    const { servicio } = armar([
      [10, new Date('2026-11-25T03:30:00Z')], // 00:30 del 25 en Buenos Aires: hoy
      [11, new Date('2026-11-25T02:30:00Z')], // 23:30 del 24 en Buenos Aires: ayer
    ]);
    const lista = await servicio.destinatarios('EVALUACIONES');
    expect(lista.map((d) => [d.usuarioId, d.especialidad, d.avisadoHoy])).toEqual([
      [10, 'Fellowship de Nutrición', true],
      [11, 'Fellowship de Nutrición', false],
    ]);
  });

  it('envía con la estrategia del tipo, registra el aviso y omite al que ya avisó hoy o ya no corresponde', async () => {
    const { servicio, repo, estrategia } = armar([[10, new Date('2026-11-25T12:00:00Z')]]);
    const r = await servicio.enviar('EVALUACIONES', [10, 11, 99], actor);
    expect(r).toEqual({
      enviados: 1,
      omitidos: [
        { usuarioId: 10, motivo: 'Ya se le avisó hoy' },
        { usuarioId: 99, motivo: 'Ya no tiene este pendiente' },
      ],
    });
    expect(estrategia.enviar).toHaveBeenCalledTimes(1);
    expect(repo.registrar).toHaveBeenCalledWith('EVALUACIONES', 11, 1, '1 evaluación: Turno Noviembre 2026');
  });

  it('rechaza un tipo de aviso sin estrategia', async () => {
    const { servicio } = armar();
    await expect(servicio.destinatarios('PRIVILEGIOS')).rejects.toMatchObject({ status: 400 });
  });
});
