import type {
  ImportacionRepository,
  ProgramaImportable,
} from '../../src/modules/importacion/importacion.repository';
import { ImportacionService } from '../../src/modules/importacion/importacion.service';
import { fecha } from '../../src/shared/domain/fechas';
import { BusEventos } from '../../src/shared/events/bus-eventos';

const actor = { usuarioId: 1, rolActivo: 'ADMIN' as const };

const PROGRAMAS: ProgramaImportable[] = [
  { id: 1, nombre: 'Clínica Médica', tipo: 'RESIDENCIA_BASICA', duracionAnios: 4, tieneJefeResidentes: true },
  {
    id: 2,
    nombre: 'Enfermedades Infecciosas',
    tipo: 'RESIDENCIA_BASICA',
    duracionAnios: 4,
    tieneJefeResidentes: false,
  },
  {
    id: 3,
    nombre: 'Enfermedades Infecciosas',
    tipo: 'RESIDENCIA_POSTBASICA',
    duracionAnios: 3,
    tieneJefeResidentes: false,
  },
  { id: 4, nombre: 'Nutrición', tipo: 'FELLOWSHIP', duracionAnios: 2, tieneJefeResidentes: false },
  { id: 5, nombre: 'Bioquímica', tipo: 'RESIDENCIA_BASICA', duracionAnios: 3, tieneJefeResidentes: true },
];

const ENCABEZADO =
  'ESPECIALIDAD;CARGO;APELLIDOS Y NOMBRES;DNI;MN;PF;CUIL;FECHA DE NACIMIENTO;CORREO ELECTRÓNICO;TELÉFONO;GÉNERO';
const fila = (esp: string, cargo: string, nombre: string, dni: string, genero = 'F') =>
  `${esp};${cargo};${nombre};${dni};;;;10/05/1997;${dni}@ejemplo.com;;${genero}`;

function armar(existentes: [string, string][] = []) {
  const repo: jest.Mocked<ImportacionRepository> = {
    programasActivos: jest.fn().mockResolvedValue(PROGRAMAS),
    cicloActivo: jest
      .fn()
      .mockResolvedValue({ id: 9, nombre: '2026-2027', fechaInicio: fecha('2026-09-01') }),
    existentes: jest.fn().mockResolvedValue(new Map(existentes)),
    crearResidentes: jest.fn(async (lista) =>
      lista.map((_, i) => ({ usuarioId: 100 + i, inscripcionId: 200 + i })),
    ),
  };
  return { servicio: new ImportacionService(repo, new BusEventos(), () => fecha('2026-11-25')), repo };
}

describe('ImportacionService.analizar', () => {
  it('reconoce la especialidad sin importar mayúsculas ni tildes y calcula las fechas', async () => {
    const { servicio } = armar();
    const a = await servicio.analizar(
      [ENCABEZADO, fila('CLINICA MEDICA', 'R3', 'Perez, Juan Ignacio', '40111222', 'M')].join('\n'),
    );
    expect(a.resumen).toEqual({ total: 1, listas: 1, conError: 0, existentes: 0 });
    expect(a.filas[0]).toMatchObject({
      linea: 2,
      programa: { id: 1, nombre: 'Clínica Médica' },
      etiquetaAnio: 'R3',
      fechaInicio: '2024-09-01',
      fechaFinPrevista: '2028-08-31',
    });
  });

  it('usa el cargo para distinguir residencias de fellowships', async () => {
    const { servicio } = armar();
    const a = await servicio.analizar(
      [ENCABEZADO, fila('Nutrición', '2°', 'Flores, Lucia Jazmin', '40111333')].join('\n'),
    );
    expect(a.filas[0].programa).toEqual({ id: 4, nombre: 'Fellowship de Nutrición', tipo: 'FELLOWSHIP' });
  });

  it('pide elegir cuando el nombre coincide con más de un programa, y después usa la elección', async () => {
    const { servicio } = armar();
    const csv = [
      ENCABEZADO,
      fila('Enfermedades Infecciosas', 'R1', 'Mendez, Victoria', '40111444'),
      fila('Enfermedades infecciosas', 'R2', 'Paz, Ana', '40111555'),
    ].join('\n');
    const antes = await servicio.analizar(csv);
    expect(antes.especialidadesPendientes).toEqual([
      expect.objectContaining({
        motivo: 'AMBIGUA',
        filas: 2,
        candidatos: [expect.objectContaining({ id: 2 }), expect.objectContaining({ id: 3 })],
      }),
    ]);
    expect(antes.resumen.listas).toBe(0);

    const despues = await servicio.analizar(csv, { [antes.especialidadesPendientes[0].clave]: 3 });
    expect(despues.resumen.listas).toBe(2);
    expect(despues.filas[0].programa?.id).toBe(3);
  });

  it('marca cargos que no corresponden al programa', async () => {
    const { servicio } = armar();
    const a = await servicio.analizar(
      [
        ENCABEZADO,
        fila('Bioquímica', 'R4', 'Uno, Ana', '40111666'),
        fila('Enfermedades Infecciosas', 'JR', 'Dos, Ana', '40111777'),
      ].join('\n'),
      { 'R:ENFERMEDADES INFECCIOSAS': 2 },
    );
    expect(a.filas.map((f) => f.errores)).toEqual([
      ['Cargo: Bioquímica no tiene R4'],
      ['Cargo: Enfermedades Infecciosas no tiene JR'],
    ]);
  });

  it('no duplica: DNI repetido en el archivo o ya existente en el sistema', async () => {
    const { servicio } = armar([['90000031', 'Benítez, Lucía']]);
    const a = await servicio.analizar(
      [
        ENCABEZADO,
        fila('Clínica Médica', 'R1', 'Uno, Ana', '40111888'),
        fila('Clínica Médica', 'R1', 'Uno, Ana', '40111888'),
        fila('Clínica Médica', 'R1', 'Benítez, Lucía', '90000031'),
      ].join('\n'),
    );
    expect(a.filas.map((f) => f.estado)).toEqual(['LISTA', 'ERROR', 'EXISTENTE']);
    expect(a.filas[1].errores).toEqual(['DNI: repetido en el archivo (línea 2)']);
  });

  it('informa columnas faltantes sin analizar filas', async () => {
    const { servicio } = armar();
    const a = await servicio.analizar('ESPECIALIDAD;CARGO\nClínica Médica;R1');
    expect(a.erroresGenerales[0]).toContain('Faltan columnas: APELLIDOS Y NOMBRES, DNI');
  });
});

describe('ImportacionService.importar', () => {
  it('crea solo las filas listas, todas juntas, como residentes', async () => {
    const { servicio, repo } = armar();
    const r = await servicio.importar(
      [
        ENCABEZADO,
        fila('Clínica Médica', 'R1', 'Uno, Ana', '40111999'),
        fila('Inexistente', 'R1', 'Dos, Ana', '40112000'),
      ].join('\n'),
      {},
      actor,
    );
    expect(r).toEqual({ creados: 1, omitidos: [{ linea: 3, estado: 'ERROR' }] });
    const [[lista]] = repo.crearResidentes.mock.calls;
    expect(lista[0].persona).toMatchObject({
      roles: ['RESIDENTE'],
      tratamiento: 'Dra.',
      nacionalidad: 'Argentina',
    });
    expect(lista[0].inscripcion).toMatchObject({
      programaId: 1,
      anioActual: '1',
      cicloIngresoId: 9,
      cohorte: 2026,
    });
  });

  it('no importa nada si no hay filas listas', async () => {
    const { servicio, repo } = armar();
    await expect(
      servicio.importar(
        [ENCABEZADO, fila('Inexistente', 'R1', 'Dos, Ana', '40112000')].join('\n'),
        {},
        actor,
      ),
    ).rejects.toMatchObject({ status: 422 });
    expect(repo.crearResidentes).not.toHaveBeenCalled();
  });
});
