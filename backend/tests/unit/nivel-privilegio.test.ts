import { analizarNivel, esNivelValido } from '../../src/shared/domain/nivel-privilegio';

describe('analizarNivel', () => {
  it.each([
    [1, [1]],
    ['4', [4]],
  ])('acepta el nivel simple %p', (valor, esperado) => {
    expect(analizarNivel(valor)).toEqual({ tipo: 'NIVEL', niveles: esperado });
  });

  it.each([
    ['2-3', [2, 3]],
    ['1-4', [1, 2, 3, 4]],
    ['3 y 4', [3, 4]],
    ['1 Y 2', [1, 2]],
    ['1, 2 y 3', [1, 2, 3]],
    ['2, 3 y 4', [2, 3, 4]],
  ])('acepta el rango "%s" tal como figura en los documentos', (valor, esperado) => {
    expect(analizarNivel(valor)).toEqual({ tipo: 'RANGO', niveles: esperado });
  });

  it.each(['-', '–', '', null, undefined])('interpreta %p como "no aplica"', (valor) => {
    expect(analizarNivel(valor)).toEqual({ tipo: 'NO_APLICA', niveles: [] });
  });

  it.each(['5', 0, '3-2', '2-5', 'A', '2 o 3'])('rechaza %p', (valor) => {
    expect(esNivelValido(valor)).toBe(false);
  });
});
