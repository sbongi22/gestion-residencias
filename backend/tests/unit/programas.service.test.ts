import type { ProgramaDto } from '../../src/modules/programas/programas.dto';
import type { ProgramaCompleto, ProgramasRepository } from '../../src/modules/programas/programas.repository';
import { ProgramasService } from '../../src/modules/programas/programas.service';
import { BusEventos } from '../../src/shared/events/bus-eventos';

const actor = { usuarioId: 1, rolActivo: 'ADMIN' as const };

const dto: ProgramaDto = {
  nombre: 'Cardiología',
  tipo: 'RESIDENCIA_BASICA',
  duracionAnios: 4,
  tieneJefeResidentes: true,
  servicio: null,
  programaBaseId: 4,
  aniosEnProgramaBase: 1,
  denominacionConstancia: null,
  activo: true,
};

const completo = {
  id: 2,
  ...dto,
  denominacionConstancia: 'x',
  programaBase: null,
  plantillaRegistro: null,
  docentes: [],
  _count: { inscripciones: 0 },
} as unknown as ProgramaCompleto;

function armar() {
  const repo: jest.Mocked<ProgramasRepository> = {
    listar: jest.fn(),
    detalle: jest.fn().mockResolvedValue(completo),
    basico: jest.fn().mockImplementation(async (id: number) => ({
      id,
      nombre: id === 4 ? 'Clínica Médica' : 'Cardiología',
      tipo: 'RESIDENCIA_BASICA',
      programaBaseId: null,
      cantidadDerivados: 0,
    })),
    idPorNombreYTipo: jest.fn().mockResolvedValue(null),
    crear: jest.fn().mockResolvedValue({ id: 2 }),
    actualizar: jest.fn(),
    aniosDeInscripcionesActivas: jest.fn().mockResolvedValue([]),
  };
  return { servicio: new ProgramasService(repo, new BusEventos()), repo };
}

describe('ProgramasService', () => {
  it('completa la denominación de la constancia según el tipo', async () => {
    const { servicio, repo } = armar();
    await servicio.crear(dto, actor);
    expect(repo.crear).toHaveBeenCalledWith(
      expect.objectContaining({
        denominacionConstancia: 'el Programa de Residencias Médicas del Servicio de Cardiología',
      }),
    );
  });

  it('un programa no puede ser su propio programa base', async () => {
    const { servicio } = armar();
    await expect(servicio.actualizar(4, { ...dto, programaBaseId: 4 }, actor)).rejects.toMatchObject({
      status: 422,
    });
  });

  it('un programa que es base de otros no puede tener programa base', async () => {
    const { servicio, repo } = armar();
    repo.basico.mockImplementation(async (id: number) => ({
      id,
      nombre: 'X',
      tipo: 'RESIDENCIA_BASICA',
      programaBaseId: null,
      cantidadDerivados: id === 2 ? 3 : 0,
    }));
    await expect(servicio.actualizar(2, dto, actor)).rejects.toMatchObject({ status: 422 });
  });

  it('no deja achicar la duración si hay residentes en esos años', async () => {
    const { servicio, repo } = armar();
    repo.aniosDeInscripcionesActivas.mockResolvedValue(['4']);
    await expect(
      servicio.actualizar(2, { ...dto, duracionAnios: 3, programaBaseId: null }, actor),
    ).rejects.toMatchObject({ status: 422 });
  });
});
