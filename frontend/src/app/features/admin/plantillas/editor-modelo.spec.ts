import type { PlantillaEditor } from '../../../core/api/registros-modelos';
import { aApi, claveDesdeEtiqueta, desdeApi, mover, vistaPrevia } from './editor-modelo';

const plantilla: PlantillaEditor = {
  id: 1,
  nombre: 'Oftalmología',
  descripcion: null,
  esGeneral: false,
  cantidadRegistros: 3,
  programas: [],
  secciones: [
    {
      id: 10,
      titulo: 'Procedimiento',
      campos: [
        {
          id: 100,
          clave: 'tipo',
          etiqueta: 'Tipo',
          tipo: 'DESPLEGABLE',
          obligatorio: true,
          sensible: false,
          esProcedimiento: true,
          ayuda: null,
          opciones: ['A', 'B'],
          activo: true,
          condicionClave: null,
          condicionValores: [],
          tieneValores: true,
        },
        {
          id: 101,
          clave: 'det',
          etiqueta: 'Detalle',
          tipo: 'TEXTO',
          obligatorio: false,
          sensible: false,
          esProcedimiento: true,
          ayuda: null,
          opciones: ['x'],
          activo: true,
          condicionClave: 'tipo',
          condicionValores: ['B'],
        },
        {
          id: 102,
          clave: 'viejo',
          etiqueta: 'Viejo',
          tipo: 'TEXTO',
          obligatorio: false,
          sensible: false,
          esProcedimiento: true,
          ayuda: null,
          opciones: [],
          activo: false,
          condicionClave: null,
          condicionValores: [],
        },
      ],
    },
  ],
};

describe('modelo del editor de plantillas', () => {
  it('genera claves sin acentos ni espacios y sin repetir', () => {
    expect(claveDesdeEtiqueta('Número de consultas', new Set())).toBe('numero_de_consultas');
    expect(claveDesdeEtiqueta('Cirugía', new Set(['cirugia']))).toBe('cirugia_2');
    expect(claveDesdeEtiqueta('1° año', new Set())).toBe('c_1_ano');
  });

  it('la vista previa muestra solo lo activo y traduce la condición a ids', () => {
    const v = vistaPrevia(desdeApi(plantilla));
    expect(v.secciones[0].campos.map((c) => c.id)).toEqual([100, 101]);
    expect(v.secciones[0].campos[1].condicionCampoId).toBe(100);
  });

  it('al guardar quita los datos locales y las opciones de los que no son desplegables', () => {
    const cuerpo = aApi(desdeApi(plantilla));
    const det = cuerpo.secciones[0].campos[1];
    expect(det).not.toHaveProperty('uid');
    expect(det).not.toHaveProperty('tieneValores');
    expect(det.opciones).toEqual([]);
  });

  it('mover respeta los extremos', () => {
    expect(mover([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(mover([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
  });
});
