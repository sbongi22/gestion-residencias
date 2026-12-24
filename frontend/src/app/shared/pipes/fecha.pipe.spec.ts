import { FechaHoraPipe, FechaPipe } from './fecha.pipe';

describe('pipes de fecha', () => {
  it('fecha: lee la fecha sin correrla un día', () => {
    expect(new FechaPipe().transform('2026-09-01T00:00:00.000Z')).toBe('01/09/2026');
    expect(new FechaPipe().transform(null)).toBe('—');
  });

  it('fechaHora: hora de Buenos Aires en 24 h', () => {
    expect(new FechaHoraPipe().transform('2026-09-16T19:00:00.000Z')).toBe('16/09/2026 16:00');
  });
});
