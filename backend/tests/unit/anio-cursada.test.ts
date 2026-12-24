import {
  aniosDelPrograma,
  anioSiguiente,
  esAnioValido,
  etiquetaAnio,
} from '../../src/shared/domain/anio-cursada';

describe('anio-cursada', () => {
  const clinica = { duracionAnios: 4, tieneJefeResidentes: true };
  const fellowship = { duracionAnios: 2, tieneJefeResidentes: false };

  it('lista los años con JR al final cuando el programa lo tiene', () => {
    // Arrange / Act
    const anios = aniosDelPrograma(clinica);
    // Assert
    expect(anios).toEqual(['1', '2', '3', '4', 'JR']);
  });

  it('no agrega JR si el programa no tiene jefe de residentes', () => {
    expect(aniosDelPrograma(fellowship)).toEqual(['1', '2']);
  });

  it('el año siguiente al último es JR, y después del JR egresa', () => {
    expect(anioSiguiente('4', clinica)).toBe('JR');
    expect(anioSiguiente('JR', clinica)).toBeNull();
  });

  it('en un programa sin JR, después del último año egresa', () => {
    expect(anioSiguiente('2', fellowship)).toBeNull();
  });

  it('rechaza años que no existen en el programa', () => {
    expect(esAnioValido('5', clinica)).toBe(false);
    expect(esAnioValido('JR', fellowship)).toBe(false);
    expect(() => anioSiguiente('9', clinica)).toThrow();
  });

  it('muestra R2 en residencias y 2° en fellowships', () => {
    expect(etiquetaAnio('2', 'RESIDENCIA_BASICA')).toBe('R2');
    expect(etiquetaAnio('2', 'FELLOWSHIP')).toBe('2°');
    expect(etiquetaAnio('JR', 'RESIDENCIA_BASICA')).toBe('JR');
  });
});
