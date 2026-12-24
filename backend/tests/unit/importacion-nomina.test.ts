import { leerCsv } from '../../src/modules/importacion/csv';
import {
  fechasDeInscripcion,
  interpretarCargo,
  interpretarFecha,
  interpretarFila,
  mapearColumnas,
  separarApellidoYNombre,
} from '../../src/modules/importacion/nomina';
import { cuilValido } from '../../src/shared/domain/documentos';

const ENCABEZADO =
  'ESPECIALIDAD;CARGO;APELLIDOS Y NOMBRES;DNI;MN;PF;CUIL;FECHA DE NACIMIENTO;;CORREO ELECTRÓNICO;TELEFÓNO;GÉNERO';

describe('lectura del CSV', () => {
  it('detecta el separador ";" de Excel en español e ignora la columna vacía', () => {
    const t = leerCsv(
      `${ENCABEZADO}\nClínica Médica;R1;Perez, Juan Ignacio;40.111.222;;;;01/02/1998;;juan@ejemplo.com;;M`,
    );
    expect(t.encabezados).toHaveLength(12);
    expect(mapearColumnas(t.encabezados).faltantes).toEqual([]);
    expect(t.filas[0].valores[2]).toBe('Perez, Juan Ignacio');
  });

  it('acepta lo pegado desde Excel (tabulaciones) y comillas con comas adentro', () => {
    const t = leerCsv(`ESPECIALIDAD\tCARGO\tAPELLIDOS Y NOMBRES\nPediatría\tR2\t"Mendez, Victoria"`);
    expect(t.filas[0].valores).toEqual(['Pediatría', 'R2', 'Mendez, Victoria']);
  });

  it('acepta separador "," con el nombre entre comillas, BOM y fin de línea de Windows', () => {
    const t = leerCsv('\uFEFFESPECIALIDAD,APELLIDOS Y NOMBRES\r\nPediatría,"Flores, Lucia Jazmin"\r\n\r\n');
    expect(t.encabezados[0]).toBe('ESPECIALIDAD');
    expect(t.filas).toEqual([{ linea: 2, valores: ['Pediatría', 'Flores, Lucia Jazmin'] }]);
  });

  it('informa las columnas obligatorias que faltan, aunque los nombres tengan tildes o errores de tipeo comunes', () => {
    const { faltantes, indices } = mapearColumnas([
      'Especialidad',
      'CARGO',
      'Telefóno',
      'Correo electronico',
    ]);
    expect(indices.telefono).toBe(2);
    expect(indices.email).toBe(3);
    expect(faltantes).toEqual(['apellidosYNombres', 'dni', 'fechaNacimiento', 'genero']);
  });
});

describe('valores de la nómina', () => {
  it.each([
    ['Perez, Juan Ignacio', 'Perez', 'Juan Ignacio'],
    ['Mendez, Victoria', 'Mendez', 'Victoria'],
    ['Flores,  Lucia Jazmin ', 'Flores', 'Lucia Jazmin'],
    ['DE LA FUENTE, MARIA DEL CARMEN', 'De la Fuente', 'Maria del Carmen'],
  ])('separa "%s"', (texto, apellidos, nombres) => {
    expect(separarApellidoYNombre(texto)).toEqual({ apellidos, nombres });
  });

  it('sin coma no adivina dónde termina el apellido', () => {
    expect(separarApellidoYNombre('Perez Juan')).toBeNull();
  });

  it.each([
    ['R1', { grupo: 'RESIDENCIA', anio: '1' }],
    ['r 3', { grupo: 'RESIDENCIA', anio: '3' }],
    ['JR', { grupo: 'RESIDENCIA', anio: 'JR' }],
    ['1°', { grupo: 'FELLOWSHIP', anio: '1' }],
    ['2º', { grupo: 'FELLOWSHIP', anio: '2' }],
    ['3er año', { grupo: 'FELLOWSHIP', anio: '3' }],
  ])('interpreta el cargo %s', (texto, esperado) => {
    expect(interpretarCargo(texto)).toEqual(esperado);
  });

  it.each(['Residente', 'R', '', '0°'])('no reconoce el cargo "%s"', (texto) => {
    expect(interpretarCargo(texto)).toBeNull();
  });

  it.each([
    ['01/02/1998', '1998-02-01'],
    ['1/2/1998', '1998-02-01'],
    ['01-02-1998', '1998-02-01'],
    ['1998-02-01', '1998-02-01'],
    ['31/02/1998', null],
    ['02/1998', null],
  ])('fecha %s → %s', (texto, esperado) => {
    expect(interpretarFecha(texto)).toBe(esperado);
  });

  it('valida el dígito verificador del CUIL', () => {
    expect(cuilValido('20-40111222-3')).toBe(false);
    expect(cuilValido('27-36123456-7')).toBe(true);
  });
});

describe('interpretarFila', () => {
  const { indices } = mapearColumnas(ENCABEZADO.split(';'));
  const fila = (cambios: Record<number, string> = {}) => {
    const valores = [
      'Clínica Médica',
      'R1',
      'Perez, Juan Ignacio',
      '40.111.222',
      '160.123',
      '',
      '',
      '01/02/1998',
      '',
      'Juan@Ejemplo.com',
      '11 5555-0000',
      'M',
    ];
    for (const [i, v] of Object.entries(cambios)) valores[Number(i)] = v;
    return interpretarFila(valores, indices, '2026-11-25');
  };

  it('arma la persona con tratamiento según el género', () => {
    const r = fila();
    expect(r.errores).toEqual([]);
    expect(r.persona).toMatchObject({
      apellidos: 'Perez',
      nombres: 'Juan Ignacio',
      numeroDocumento: '40111222',
      genero: 'MASCULINO',
      tratamiento: 'Dr.',
      matriculaNacional: '160123',
      numeroProfesional: null,
      fechaNacimiento: '1998-02-01',
      email: 'juan@ejemplo.com',
    });
  });

  it('junta todos los errores de la fila, no solo el primero', () => {
    const r = fila({ 2: 'Perez Juan', 3: '12', 7: '1998', 9: 'sin-arroba', 11: 'X' });
    expect(r.errores).toHaveLength(5);
  });

  it('avisa (sin bloquear) si el CUIL no corresponde al DNI', () => {
    const r = fila({ 6: '27-36123456-7' });
    expect(r.errores).toEqual([]);
    expect(r.advertencias).toEqual(['CUIL: no coincide con el DNI']);
  });
});

describe('fechasDeInscripcion (ciclo que empieza el 1/9/2026)', () => {
  it('un R1 empieza con el ciclo y termina al cumplir la duración', () => {
    expect(fechasDeInscripcion('2026-09-01', '1', 4)).toEqual({
      fechaInicio: '2026-09-01',
      fechaFinPrevista: '2030-08-31',
      cohorte: 2026,
    });
  });

  it('un R3 empezó dos ciclos atrás', () => {
    expect(fechasDeInscripcion('2026-09-01', '3', 4)).toMatchObject({
      fechaInicio: '2024-09-01',
      fechaFinPrevista: '2028-08-31',
    });
  });

  it('el JR empezó su R1 hace "duración" años y termina con el año de jefe', () => {
    expect(fechasDeInscripcion('2026-09-01', 'JR', 4)).toEqual({
      fechaInicio: '2022-09-01',
      fechaFinPrevista: '2027-08-31',
      cohorte: 2022,
    });
  });
});
