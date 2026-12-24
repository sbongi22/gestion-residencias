import { anioAlEmpezarCiclo, diaAnterior, sumarUnAnio } from '../../src/modules/ciclo-lectivo/dominio';
import {
  columnaDeMatriz,
  erroresDeMatriz,
  marcarCambios,
  mismoContenido,
  type SeccionMatriz,
} from '../../src/modules/privilegios/dominio/fichas';

const matriz: SeccionMatriz[] = [
  {
    titulo: 'Privilegios Generales',
    privilegios: [
      { texto: 'Historia clínica', subgrupo: null, niveles: { '1': '3', '2': '4' } },
      { texto: 'Guardia', subgrupo: 'Guardias', niveles: { '1': '-', '2': '2-3' } },
      { texto: 'Solo en R2', subgrupo: null, niveles: { '2': '1, 2 y 3' } },
    ],
  },
];

describe('fichas de privilegios', () => {
  it('copia la columna del año y saca lo que no aplica', () => {
    expect(columnaDeMatriz(matriz, '1').map((i) => [i.texto, i.nivel])).toEqual([['Historia clínica', '3']]);
    expect(columnaDeMatriz(matriz, '2').map((i) => i.nivel)).toEqual(['4', '2-3', '1, 2 y 3']);
  });

  it('marca los privilegios nuevos o con otro nivel y compara contenido', () => {
    const r1 = columnaDeMatriz(matriz, '1');
    const r2 = columnaDeMatriz(matriz, '2');
    expect(marcarCambios(r1, r2).map((i) => i.modificado)).toEqual([true, true, true]);
    expect(marcarCambios(r2, r2).some((i) => i.modificado)).toBe(false);
    expect(mismoContenido(r2, columnaDeMatriz(matriz, '2'))).toBe(true);
    expect(mismoContenido(r1, r2)).toBe(false);
  });

  it('valida la matriz editada', () => {
    expect(erroresDeMatriz(matriz, ['1', '2'])).toEqual([]);
    expect(erroresDeMatriz([], ['1'])).toEqual(['La matriz tiene que tener al menos una sección']);
    const mala: SeccionMatriz[] = [
      { titulo: '', privilegios: [{ texto: ' ', subgrupo: null, niveles: { '1': '5', JR: '2' } }] },
    ];
    expect(erroresDeMatriz(mala, ['1'])).toEqual([
      'La sección 1 no tiene título',
      'Sección 1, fila 1: falta el texto del privilegio',
      'Sección 1, fila 1, año 1: "5" no es un nivel válido',
      'Sección 1, fila 1: el año "JR" no es una columna de la matriz',
    ]);
  });
});

describe('cambio de año al empezar el ciclo', () => {
  const programa = { duracionAnios: 4, tieneJefeResidentes: true };
  const caso = (anioActual: string, extra: { proximoJR?: boolean } = {}) =>
    anioAlEmpezarCiclo({ anioActual, proximoJR: false, programa, ...extra });

  it('pasan de año, salvo el JR y el último año (egreso manual)', () => {
    expect(caso('2')).toBe('3');
    expect(caso('4')).toBe('4');
    expect(caso('4', { proximoJR: true })).toBe('JR');
    expect(caso('JR')).toBe('JR');
  });

  it('sin JR en el programa, el último año sigue igual aunque esté marcado', () => {
    expect(
      anioAlEmpezarCiclo({
        anioActual: '2',
        proximoJR: true,
        programa: { duracionAnios: 2, tieneJefeResidentes: false },
      }),
    ).toBe('2');
  });

  it('fechas: un año después y el día anterior', () => {
    expect(sumarUnAnio(new Date('2026-09-01T00:00:00Z')).toISOString().slice(0, 10)).toBe('2027-09-01');
    expect(sumarUnAnio(new Date('2028-02-29T00:00:00Z')).toISOString().slice(0, 10)).toBe('2029-02-28');
    expect(diaAnterior(new Date('2027-08-01T00:00:00Z')).toISOString().slice(0, 10)).toBe('2027-07-31');
  });
});
