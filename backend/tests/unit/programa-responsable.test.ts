import {
  calcularProgramaResponsable,
  cursaEnProgramaBase,
} from '../../src/shared/domain/programa-responsable';

describe('calcularProgramaResponsable', () => {
  const CLINICA = 1;
  const cardiologia = { id: 2, programaBaseId: CLINICA, aniosEnProgramaBase: 1 };
  const clinica = { id: CLINICA, programaBaseId: null, aniosEnProgramaBase: 1 };

  it('en R1 el responsable de Cardiología es Clínica Médica', () => {
    expect(calcularProgramaResponsable(cardiologia, '1')).toBe(CLINICA);
    expect(cursaEnProgramaBase(cardiologia, '1')).toBe(true);
  });

  it('desde R2 el responsable es el propio programa', () => {
    expect(calcularProgramaResponsable(cardiologia, '2')).toBe(cardiologia.id);
    expect(cursaEnProgramaBase(cardiologia, '2')).toBe(false);
  });

  it('el JR siempre responde a su propio programa', () => {
    expect(calcularProgramaResponsable(cardiologia, 'JR')).toBe(cardiologia.id);
  });

  it('un programa sin programa base siempre es su propio responsable', () => {
    expect(calcularProgramaResponsable(clinica, '1')).toBe(CLINICA);
  });

  it('respeta aniosEnProgramaBase mayor a 1', () => {
    const dosAniosEnBase = { ...cardiologia, aniosEnProgramaBase: 2 };
    expect(calcularProgramaResponsable(dosAniosEnBase, '2')).toBe(CLINICA);
    expect(calcularProgramaResponsable(dosAniosEnBase, '3')).toBe(cardiologia.id);
  });
});
