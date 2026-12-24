import type { CampoFormulario } from '../../core/api/registros-modelos';
import { camposVisibles, valoresVisibles } from './visibilidad';

const campo = (id: number, extra: Partial<CampoFormulario> = {}): CampoFormulario => ({
  id,
  clave: `c${id}`,
  etiqueta: `C${id}`,
  tipo: 'TEXTO',
  obligatorio: false,
  sensible: false,
  esProcedimiento: true,
  ayuda: null,
  opciones: [],
  condicionCampoId: null,
  condicionValores: [],
  ...extra,
});

const tipo = campo(1, { tipo: 'DESPLEGABLE', opciones: ['Práctica', 'Cirugías'] });
const cirugia = campo(2, { condicionCampoId: 1, condicionValores: ['Cirugías'] });
const practica = campo(3, { condicionCampoId: 1, condicionValores: ['Práctica'] });

describe('visibilidad del formulario dinámico', () => {
  it('muestra el detalle que corresponde al tipo elegido', () => {
    expect([...camposVisibles([tipo, cirugia, practica], { '1': 'Cirugías' })]).toEqual([1, 2]);
    expect([...camposVisibles([tipo, cirugia, practica], {})]).toEqual([1]);
  });

  it('no envía valores de campos ocultos ni vacíos', () => {
    const valores = { '1': 'Práctica', '2': 'quedó de antes', '3': 'Fondo de ojo', '4': '  ' };
    expect(valoresVisibles([tipo, cirugia, practica, campo(4)], valores)).toEqual({
      '1': 'Práctica',
      '3': 'Fondo de ojo',
    });
  });
});
