import { estadoRegistro } from '../../src/modules/registros/dominio/estado-registro';
import { validarFechasRegistro } from '../../src/modules/registros/dominio/fechas-registro';
import {
  camposVisibles,
  validarValores,
  type CampoFormulario,
} from '../../src/modules/registros/dominio/formulario';
import { datosDelRegistro } from '../../src/modules/registros/dominio/presentacion';
import { ESTRATEGIAS_CAMPO } from '../../src/modules/registros/dominio/tipos-campo';
import { fecha } from '../../src/shared/domain/fechas';

const campo = (id: number, extra: Partial<CampoFormulario>): CampoFormulario => ({
  id,
  clave: `c${id}`,
  etiqueta: `Campo ${id}`,
  tipo: 'TEXTO',
  obligatorio: false,
  sensible: false,
  esProcedimiento: true,
  opciones: [],
  condicionCampoId: null,
  condicionValores: [],
  ...extra,
});

// Estructura de Oftalmología: tipo → (cirugía | práctica | consultas), con un rol y el paciente
const tipo = campo(1, {
  etiqueta: 'Tipo',
  tipo: 'DESPLEGABLE',
  obligatorio: true,
  opciones: ['Práctica', 'Cirugías', 'Consultas'],
});
const rol = campo(2, {
  etiqueta: 'Rol',
  tipo: 'DESPLEGABLE',
  obligatorio: true,
  esProcedimiento: false,
  opciones: ['Principal', 'Asistente'],
});
const paciente = campo(3, { etiqueta: 'Paciente', sensible: true, esProcedimiento: false });
const cirugia = campo(4, {
  etiqueta: 'Cirugía',
  tipo: 'DESPLEGABLE',
  obligatorio: true,
  opciones: ['Catarata', 'Chalazion'],
  condicionCampoId: 1,
  condicionValores: ['Cirugías'],
});
const consultas = campo(5, {
  etiqueta: 'Número de consultas',
  tipo: 'NUMERO',
  obligatorio: true,
  condicionCampoId: 1,
  condicionValores: ['Consultas'],
});
const ojo = campo(6, {
  etiqueta: 'Ojo',
  tipo: 'DESPLEGABLE',
  opciones: ['Derecho', 'Izquierdo'],
  esProcedimiento: false,
  condicionCampoId: 4,
  condicionValores: ['Catarata'],
});
const obs = campo(7, { etiqueta: 'Observaciones', tipo: 'TEXTO_LARGO', esProcedimiento: false });
const oftalmo = [tipo, rol, paciente, cirugia, consultas, ojo, obs];

describe('Formulario dinámico', () => {
  it('muestra solo los campos cuya condición se cumple, incluso encadenadas', () => {
    // Arrange
    const valores = new Map([
      [1, 'Cirugías'],
      [4, 'Catarata'],
    ]);
    // Act
    const visibles = camposVisibles(oftalmo, valores);
    // Assert
    expect([...visibles]).toEqual([1, 2, 3, 4, 6, 7]);
    expect(
      camposVisibles(
        oftalmo,
        new Map([
          [1, 'Consultas'],
          [4, 'Catarata'],
        ]),
      ).has(6),
    ).toBe(false);
  });

  it('descarta valores de campos ocultos y exige los obligatorios visibles', () => {
    const { valores, errores } = validarValores(oftalmo, { 1: 'Cirugías', 2: 'Principal', 5: '12' });
    expect(errores).toEqual([{ campoId: 4, mensaje: 'Cirugía: es obligatorio' }]);
    expect(valores.has(5)).toBe(false);
  });

  it('valida cada tipo con su estrategia', () => {
    const { errores } = validarValores(oftalmo, { 1: 'Consultas', 2: 'Jefe', 5: '3.5' });
    expect(errores.map((e) => e.campoId)).toEqual([2, 5]);
  });

  it('pide al menos un procedimiento: en una planilla, alguna cantidad mayor a cero', () => {
    const planilla = [
      campo(1, { tipo: 'NUMERO' }),
      campo(2, { tipo: 'NUMERO' }),
      campo(3, { tipo: 'TEXTO_LARGO', esProcedimiento: false }),
    ];
    expect(validarValores(planilla, { 1: '0', 3: 'algo' }).errores).toEqual([
      { campoId: null, mensaje: 'Completá al menos un procedimiento' },
    ]);
    expect(validarValores(planilla, { 2: ' 4 ' }).valores.get(2)).toBe('4');
  });

  it('una condición rota (ciclo) oculta el campo en vez de colgarse', () => {
    const a = campo(1, {
      tipo: 'DESPLEGABLE',
      opciones: ['x'],
      condicionCampoId: 2,
      condicionValores: ['x'],
    });
    const b = campo(2, {
      tipo: 'DESPLEGABLE',
      opciones: ['x'],
      condicionCampoId: 1,
      condicionValores: ['x'],
    });
    expect(
      camposVisibles(
        [a, b],
        new Map([
          [1, 'x'],
          [2, 'x'],
        ]),
      ).size,
    ).toBe(0);
  });
});

describe('Estrategias de tipo de campo', () => {
  it('sí/no acepta booleanos y textos y se muestra con acento', () => {
    const s = ESTRATEGIAS_CAMPO.SI_NO;
    expect(s.normalizar(true)).toBe('SI');
    expect(s.normalizar('sí')).toBe('SI');
    expect(s.mostrar('SI')).toBe('Sí');
    expect(s.validar('QUIZAS', { etiqueta: 'X', opciones: [] })).toMatch(/Sí o No/);
  });

  it('número: enteros no negativos con tope', () => {
    const n = ESTRATEGIAS_CAMPO.NUMERO;
    expect(n.validar('-1', { etiqueta: 'X', opciones: [] })).not.toBeNull();
    expect(n.validar('10000', { etiqueta: 'X', opciones: [] })).toMatch(/máximo/);
    expect(n.mostrar('007')).toBe('7');
  });
});

describe('Estados del registro (State)', () => {
  it('PENDIENTE (a validar por docente) se valida o se sigue editando', () => {
    expect(estadoRegistro('PENDIENTE').validar()).toBe('VALIDADO');
    expect(estadoRegistro('PENDIENTE').editar()).toBe('PENDIENTE');
    expect(estadoRegistro('PENDIENTE').editable).toBe(true);
  });

  it('un VALIDADO no se modifica ni se vuelve a revisar', () => {
    expect(() => estadoRegistro('VALIDADO').editar()).toThrow(
      'No se puede modificar un registro ya validado',
    );
    expect(() => estadoRegistro('VALIDADO').validar()).toThrow();
    expect(estadoRegistro('VALIDADO').editable).toBe(false);
  });
});

describe('Fechas del registro', () => {
  const periodo = { fechaInicio: fecha('2025-09-01'), fechaFin: fecha('2029-08-31') };
  const hoy = fecha('2026-11-25');

  it('no acepta fechas futuras ni un "hasta" anterior', () => {
    expect(validarFechasRegistro(fecha('2222-12-06'), null, hoy, periodo)[0]).toMatch(/futura/);
    expect(validarFechasRegistro(fecha('2026-11-10'), fecha('2026-11-01'), hoy, periodo)[0]).toMatch(
      /anterior/,
    );
  });

  it('tiene que caer dentro de la inscripción', () => {
    expect(validarFechasRegistro(fecha('2025-08-20'), null, hoy, periodo)[0]).toMatch(
      /01\/09\/2025 al 31\/08\/2029/,
    );
    expect(validarFechasRegistro(fecha('2026-11-17'), fecha('2026-11-22'), hoy, periodo)).toEqual([]);
  });
});

describe('Presentación del registro', () => {
  const seccion = (campos: CampoFormulario[], inactivos: number[] = []) => [
    {
      id: 1,
      titulo: 'S',
      activa: true,
      campos: campos.map((c) => ({
        ...c,
        activo: !inactivos.includes(c.id),
      })),
    },
  ];

  it('muestra solo lo visible y con valor', () => {
    const valores = new Map([
      [1, 'Cirugías'],
      [2, 'Asistente'],
      [3, 'Pérez, Ana'],
      [4, 'Catarata'],
    ]);
    expect(datosDelRegistro(seccion(oftalmo), valores).map((d) => d.etiqueta)).toEqual([
      'Tipo',
      'Rol',
      'Paciente',
      'Cirugía',
    ]);
  });

  it('cantidades: las que están en cero o vacías no se muestran; una desactivada sigue si el registro la usó', () => {
    const planilla = [
      campo(1, { tipo: 'NUMERO' }),
      campo(2, { tipo: 'NUMERO' }),
      campo(3, { tipo: 'NUMERO' }),
    ];
    const valores = new Map([
      [1, '0'],
      [2, '5'],
    ]);
    expect(datosDelRegistro(seccion(planilla, [2, 3]), valores).map((d) => [d.campoId, d.valor])).toEqual([
      [2, '5'],
    ]);
  });
});
