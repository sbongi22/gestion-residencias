import {
  PLANTILLA_CONSTANCIA_POR_DEFECTO,
  renderizarConstancia,
  variablesDesconocidas,
  type DatosConstancia,
} from '../../src/shared/domain/constancia';
import { fecha, fechaEnLetras, fechaNumerica, numeroConPuntos } from '../../src/shared/domain/fechas';

describe('fechas', () => {
  it('escribe el día 1 como "1°"', () => {
    expect(fechaEnLetras(fecha('2026-09-01'))).toBe('1° de septiembre de 2026');
    expect(fechaEnLetras(fecha('2026-11-18'))).toBe('18 de noviembre de 2026');
  });

  it('formatea dd/mm/aaaa', () => {
    expect(fechaNumerica(fecha('2027-08-31'))).toBe('31/08/2027');
  });

  it('agrega puntos de miles al DNI', () => {
    expect(numeroConPuntos('30123456')).toBe('30.123.456');
    expect(numeroConPuntos('123456')).toBe('123.456');
  });
});

describe('renderizarConstancia', () => {
  const base: DatosConstancia & { genero: 'FEMENINO' | 'MASCULINO' } = {
    tratamiento: 'Dra.',
    genero: 'FEMENINO',
    apellidos: 'Pérez',
    nombres: 'Ana María',
    numeroDocumento: '35111222',
    matriculaNacional: '160123',
    denominacion: 'el Programa de Residencias Médicas del Servicio de Clínica Médica',
    estado: 'ACTIVA',
    fechaInicio: fecha('2024-09-01'),
    fechaFinPrevista: fecha('2028-08-31'),
    fechaFinReal: null,
  };

  it('usa "se encuentra llevando a cabo" y la fecha prevista si está en curso', () => {
    const texto = renderizarConstancia(PLANTILLA_CONSTANCIA_POR_DEFECTO, base, 'LETRAS');
    expect(texto).toContain(
      'que la Dra. Pérez, Ana María (D.N.I. 35.111.222, M.N. 160.123) se encuentra llevando a cabo el Programa de Residencias Médicas del Servicio de Clínica Médica en el Hospital Universitario Demo, en el período comprendido entre el 1° de septiembre de 2024 y el 31 de agosto de 2028.',
    );
  });

  it('usa "llevó a cabo" y la fecha real si egresó', () => {
    const texto = renderizarConstancia(
      PLANTILLA_CONSTANCIA_POR_DEFECTO,
      { ...base, estado: 'EGRESADO', fechaFinReal: fecha('2028-06-30') },
      'NUMERICO',
    );
    expect(texto).toContain(') llevó a cabo el Programa');
    expect(texto).toContain('y el 30/06/2028.');
  });

  it('omite la M.N. si la persona no tiene matrícula', () => {
    const texto = renderizarConstancia(
      PLANTILLA_CONSTANCIA_POR_DEFECTO,
      { ...base, matriculaNacional: null },
      'LETRAS',
    );
    expect(texto).toContain('(D.N.I. 35.111.222) se encuentra');
    expect(texto).not.toContain('M.N.');
  });

  it('no emite constancias de inscripciones dadas de baja', () => {
    expect(() =>
      renderizarConstancia(PLANTILLA_CONSTANCIA_POR_DEFECTO, { ...base, estado: 'BAJA' }, 'LETRAS'),
    ).toThrow();
  });
});

describe('variablesDesconocidas', () => {
  it('detecta variables mal escritas una sola vez y acepta las conocidas', () => {
    expect(variablesDesconocidas('{apellidos} {apelido} {verbo} {apelido} {x1}')).toEqual(['apelido', 'x1']);
    expect(variablesDesconocidas(PLANTILLA_CONSTANCIA_POR_DEFECTO)).toEqual([]);
  });
});
