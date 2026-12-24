import { tratamientoConArticulo } from '../../src/shared/domain/constancia';
import { tratamientoSugerido } from '../../src/shared/domain/tratamiento';

describe('tratamiento', () => {
  it('sugiere según el programa: Bioquímica → Bq., Enfermería → Lic., médicos → Dr./Dra.', () => {
    expect(tratamientoSugerido('Bioquímica', 'FEMENINO')).toBe('Bq.');
    expect(tratamientoSugerido('Enfermería en Cardiología', 'MASCULINO')).toBe('Lic.');
    expect(tratamientoSugerido('Clínica Médica', 'FEMENINO')).toBe('Dra.');
    expect(tratamientoSugerido(null, 'MASCULINO')).toBe('Dr.');
  });

  it('en la constancia lleva el artículo según el género', () => {
    expect(tratamientoConArticulo('Bq.', 'FEMENINO')).toBe('la Bq.');
    expect(tratamientoConArticulo('Lic.', 'MASCULINO')).toBe('el Lic.');
  });
});
