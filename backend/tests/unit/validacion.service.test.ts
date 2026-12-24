import type { RegistroCompleto, RegistrosRepository } from '../../src/modules/registros/registros.repository';
import { ValidacionService } from '../../src/modules/registros/validacion.service';
import { PlantillasService } from '../../src/modules/registros/plantillas.service';
import { BusEventos } from '../../src/shared/events/bus-eventos';

const actor = { usuarioId: 2, rolActivo: 'DOCENTE' as const };

function registro(id: number, extra: Partial<RegistroCompleto> = {}): RegistroCompleto {
  return {
    id,
    numero: id,
    residenteId: 9,
    inscripcionId: 1,
    plantillaId: 1,
    programaResponsableId: 10,
    anioCursado: '2',
    fechaDesde: new Date('2026-11-01'),
    fechaHasta: null,
    estado: 'PENDIENTE',
    fechaRevision: null,
    creadoEn: new Date(),
    residente: { id: 9, apellidos: 'Herrera', nombres: 'Ana', numeroDocumento: '1' },
    programaResponsable: { id: 10, nombre: 'Clínica Médica', tipo: 'RESIDENCIA_BASICA' },
    revisadoPor: null,
    inscripcion: {
      estado: 'ACTIVA',
      programa: { id: 10, nombre: 'Clínica Médica', tipo: 'RESIDENCIA_BASICA' },
    },
    valores: [],
    ...extra,
  };
}

function repo(registros: RegistroCompleto[]): jest.Mocked<RegistrosRepository> {
  return {
    programasDelDocente: jest.fn().mockResolvedValue([10]),
    listar: jest.fn().mockResolvedValue(registros),
    validar: jest.fn().mockImplementation(async (ids: number[]) => ids.length),
    tieneInscripcionActiva: jest.fn().mockResolvedValue(false),
  } as unknown as jest.Mocked<RegistrosRepository>;
}

describe('ValidacionService.validar', () => {
  it('valida todos los seleccionados y emite un evento por registro', async () => {
    // Arrange
    const r = repo([registro(1), registro(2)]);
    const bus = new BusEventos();
    const eventos: number[] = [];
    bus.suscribir('registro.validado', (e) => {
      eventos.push(e.registroId);
    });
    // Act
    const res = await new ValidacionService(r, bus).validar(2, [1, 2, 2], actor);
    await bus.esperarPendientes();
    // Assert
    expect(res).toEqual({ validados: 2 });
    expect(r.validar).toHaveBeenCalledWith([1, 2], 2);
    expect(eventos).toEqual([1, 2]);
  });

  it('si uno no es de sus programas no valida ninguno', async () => {
    const r = repo([registro(1), registro(2, { programaResponsableId: 99 })]);
    await expect(new ValidacionService(r, new BusEventos()).validar(2, [1, 2], actor)).rejects.toThrow(
      'El registro no corresponde a tus programas',
    );
    expect(r.validar).not.toHaveBeenCalled();
  });

  it('el jefe de residentes no valida ningún registro', async () => {
    const r = repo([registro(1)]);
    r.tieneInscripcionActiva.mockResolvedValue(true);
    await expect(new ValidacionService(r, new BusEventos()).validar(2, [1], actor)).rejects.toThrow(
      'El jefe de residentes no valida registros de procedimientos',
    );
    expect(r.validar).not.toHaveBeenCalled();
  });

  it('si otro docente lo revisó en el medio, avisa con conflicto', async () => {
    const r = repo([registro(1)]);
    r.validar.mockResolvedValue(0);
    await expect(new ValidacionService(r, new BusEventos()).validar(2, [1], actor)).rejects.toMatchObject({
      status: 409,
    });
  });
});

describe('PlantillasService.validarEstructura', () => {
  const servicio = new PlantillasService({} as RegistrosRepository, new BusEventos());
  const base = {
    obligatorio: false,
    sensible: false,
    esProcedimiento: true,
    ayuda: null,
    opciones: [] as string[],
    activo: true,
    condicionClave: null as string | null,
    condicionValores: [] as string[],
  };

  it('acepta una condición sobre un desplegable', () => {
    const res = servicio.validarEstructura(
      [
        {
          titulo: 'S',
          campos: [
            { ...base, clave: 'tipo', etiqueta: 'Tipo', tipo: 'DESPLEGABLE', opciones: ['A', 'B'] },
            {
              ...base,
              clave: 'det',
              etiqueta: 'Detalle',
              tipo: 'TEXTO',
              condicionClave: 'tipo',
              condicionValores: ['B'],
            },
            {
              ...base,
              clave: 'paciente',
              etiqueta: 'Paciente',
              tipo: 'TEXTO',
              sensible: true,
            },
          ],
        },
      ],
      null,
      new Set(),
    );
    expect(res[0].campos.map((c) => c.clave)).toEqual(['tipo', 'det', 'paciente']);
  });

  it.each([
    ['clave repetida', [{ clave: 'a' }, { clave: 'a' }], /repetida/],
    ['desplegable sin opciones', [{ clave: 'a', tipo: 'DESPLEGABLE' }], /necesita opciones/],
    [
      'condición a un texto',
      [{ clave: 'a' }, { clave: 'b', condicionClave: 'a', condicionValores: ['x'] }],
      /desplegable o a un sí\/no/,
    ],
    [
      'valor que no es opción',
      [
        { clave: 'a', tipo: 'SI_NO' },
        { clave: 'b', condicionClave: 'a', condicionValores: ['TAL VEZ'] },
      ],
      /elegí para qué valores/,
    ],
    ['sin procedimiento', [{ clave: 'a', esProcedimiento: false }], /al menos un campo activo/],
  ])('rechaza: %s', (_n, campos, error) => {
    const secciones = [
      {
        titulo: 'S',
        campos: campos.map((c, i) => ({ ...base, etiqueta: `C${i}`, tipo: 'TEXTO' as const, ...c })),
      },
    ];
    expect(() => servicio.validarEstructura(secciones as never, null, new Set())).toThrow(error);
  });
});
