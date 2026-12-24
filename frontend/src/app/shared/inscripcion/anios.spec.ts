import { finPrevista, opcionesDeAnio } from './anios';

describe('años de cursada en el formulario de inscripción', () => {
  it('lista R1 a R4 y JR en una residencia con jefe de residentes', () => {
    const opciones = opcionesDeAnio({
      tipo: 'RESIDENCIA_BASICA',
      duracionAnios: 4,
      tieneJefeResidentes: true,
    });
    expect(opciones.map((o) => o.valor)).toEqual(['1', '2', '3', '4', 'JR']);
    expect(opciones[0].etiqueta).toBe('R1');
  });

  it('en fellowships muestra 1° año, 2° año', () => {
    const opciones = opcionesDeAnio({
      tipo: 'FELLOWSHIP',
      duracionAnios: 2,
      tieneJefeResidentes: false,
    });
    expect(opciones.map((o) => o.etiqueta)).toEqual(['1° año', '2° año']);
  });

  it('calcula la finalización prevista según los años que le faltan', () => {
    expect(finPrevista('2026-09-01', '1', 4)).toBe('2030-08-31');
    expect(finPrevista('2026-09-01', '3', 4)).toBe('2028-08-31');
    expect(finPrevista('2026-09-01', 'JR', 4)).toBe('2027-08-31');
  });
});
