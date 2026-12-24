import type {
  InscripcionCompleta,
  InscripcionesRepository,
} from '../../src/modules/inscripciones/inscripciones.repository';
import { InscripcionesService } from '../../src/modules/inscripciones/inscripciones.service';
import { fecha } from '../../src/shared/domain/fechas';
import { BusEventos } from '../../src/shared/events/bus-eventos';

const actor = { usuarioId: 1, rolActivo: 'ADMIN' as const };
const HOY = fecha('2026-11-24');

const programa = {
  id: 2,
  activo: true,
  tipo: 'RESIDENCIA_BASICA' as const,
  duracionAnios: 4,
  tieneJefeResidentes: true,
};

function inscripcion(extra: Partial<InscripcionCompleta> = {}): InscripcionCompleta {
  return {
    id: 10,
    cohorte: 2026,
    estado: 'ACTIVA',
    anioActual: '1',
    fechaInicio: fecha('2026-09-01'),
    fechaFinPrevista: fecha('2030-08-31'),
    fechaFinReal: null,
    motivoBaja: null,
    proximoJR: false,
    cicloIngreso: null,
    residente: { id: 5, numeroDocumento: '30111222', apellidos: 'Pérez', nombres: 'Ana' },
    programa: {
      ...programa,
      nombre: 'Cardiología',
      programaBaseId: 4,
      aniosEnProgramaBase: 1,
      programaBase: { nombre: 'Clínica Médica' },
    },
    ...extra,
  };
}

function armar() {
  const repo: jest.Mocked<InscripcionesRepository> = {
    listar: jest.fn(),
    obtener: jest.fn().mockResolvedValue(inscripcion()),
    residente: jest.fn().mockResolvedValue({ id: 5, activo: true, roles: ['RESIDENTE'] }),
    programa: jest.fn().mockResolvedValue(programa),
    tieneActiva: jest.fn().mockResolvedValue(false),
    cicloActivoId: jest.fn().mockResolvedValue(3),
    crear: jest.fn().mockResolvedValue({ id: 10 }),
    actualizar: jest.fn(),
    candidatasAEgreso: jest.fn(),
  };
  const bus = new BusEventos();
  const emitir = jest.spyOn(bus, 'emitir');
  return { servicio: new InscripcionesService(repo, bus, () => HOY), repo, emitir };
}

const nueva = {
  residenteId: 5,
  programaId: 2,
  anioActual: '1',
  fechaInicio: fecha('2026-09-01'),
  fechaFinPrevista: fecha('2030-08-31'),
};

describe('InscripcionesService', () => {
  it('crea la inscripción en el ciclo activo y con la cohorte del año de inicio', async () => {
    const { servicio, repo, emitir } = armar();
    await servicio.crear(nueva, actor);
    expect(repo.crear).toHaveBeenCalledWith(expect.objectContaining({ cicloIngresoId: 3, cohorte: 2026 }));
    expect(emitir).toHaveBeenCalledWith('inscripcion.creada', { inscripcionId: 10 });
  });

  it('no inscribe a quien ya cursa otro programa', async () => {
    const { servicio, repo } = armar();
    repo.tieneActiva.mockResolvedValue(true);
    await expect(servicio.crear(nueva, actor)).rejects.toMatchObject({ status: 409 });
  });

  it('no inscribe a un usuario sin rol Residente', async () => {
    const { servicio, repo } = armar();
    repo.residente.mockResolvedValue({ id: 5, activo: true, roles: ['DOCENTE'] });
    await expect(servicio.crear(nueva, actor)).rejects.toMatchObject({ status: 422 });
  });

  it.each(['5', 'JR4'])('rechaza el año %s que no existe en el programa', async (anio) => {
    const { servicio } = armar();
    await expect(servicio.crear({ ...nueva, anioActual: anio }, actor)).rejects.toMatchObject({
      status: 422,
    });
  });

  it('al cambiar de año avisa a los suscriptores (las fichas de privilegios lo usan en la Fase 5)', async () => {
    const { servicio, emitir } = armar();
    await servicio.cambiarAnio(10, '2', actor);
    expect(emitir).toHaveBeenCalledWith('inscripcion.anioCambiado', {
      inscripcionId: 10,
      anioAnterior: '1',
      anioNuevo: '2',
    });
  });

  it('no modifica inscripciones cerradas', async () => {
    const { servicio, repo } = armar();
    repo.obtener.mockResolvedValue(inscripcion({ estado: 'EGRESADO' }));
    await expect(servicio.cambiarAnio(10, '2', actor)).rejects.toMatchObject({ status: 422 });
  });

  it.each([
    ['anterior al inicio', '2026-08-01'],
    ['futura', '2026-12-01'],
  ])('no acepta una fecha de egreso %s', async (_caso, iso) => {
    const { servicio } = armar();
    await expect(servicio.egresar(10, fecha(iso), actor)).rejects.toMatchObject({ status: 422 });
  });

  it('marca "Próximo JR" solo a un residente del último año de un programa con JR', async () => {
    const { servicio, repo } = armar();
    await expect(servicio.marcarProximoJR(10, true, actor)).rejects.toMatchObject({ status: 422 });
    repo.obtener.mockResolvedValue(inscripcion({ anioActual: '4' }));
    await servicio.marcarProximoJR(10, true, actor);
    expect(repo.actualizar).toHaveBeenCalledWith(10, { proximoJR: true });
    repo.obtener.mockResolvedValue(
      inscripcion({ anioActual: '4', programa: { ...inscripcion().programa, tieneJefeResidentes: false } }),
    );
    await expect(servicio.marcarProximoJR(10, true, actor)).rejects.toMatchObject({ status: 422 });
  });

  it('egreso de varios: si uno no se puede, no egresa a ninguno', async () => {
    const { servicio, repo } = armar();
    repo.obtener.mockImplementation(async (id) =>
      inscripcion({ id, estado: id === 12 ? 'EGRESADO' : 'ACTIVA' }),
    );
    await expect(servicio.egresarVarios([10, 11, 12], fecha('2026-11-20'), actor)).rejects.toMatchObject({
      status: 422,
    });
    expect(repo.actualizar).not.toHaveBeenCalled();

    const r = await servicio.egresarVarios([10, 11, 11], fecha('2026-11-20'), actor);
    expect(r).toEqual({ egresados: 2 });
    expect(repo.actualizar).toHaveBeenCalledWith(11, {
      estado: 'EGRESADO',
      fechaFinReal: fecha('2026-11-20'),
      proximoJR: false,
    });
  });
});
