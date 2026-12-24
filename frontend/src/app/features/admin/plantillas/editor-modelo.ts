import type {
  CampoEditor,
  PlantillaEditor,
  PlantillaFormulario,
  SeccionEditor,
  TipoCampo,
} from '../../../core/api/registros-modelos';

/** Campo y sección del editor con un identificador local estable (para @for y la vista previa). */
export type CampoLocal = CampoEditor & { uid: number };
export type SeccionLocal = Omit<SeccionEditor, 'campos'> & { uid: number; campos: CampoLocal[] };

export interface EstadoEditor {
  nombre: string;
  descripcion: string;
  secciones: SeccionLocal[];
}

let siguienteUid = 1;
const uid = () => siguienteUid++;

export function desdeApi(p: PlantillaEditor): EstadoEditor {
  return {
    nombre: p.nombre,
    descripcion: p.descripcion ?? '',
    secciones: p.secciones.map((s) => ({
      ...s,
      uid: uid(),
      campos: s.campos.map((c) => ({ ...c, uid: uid() })),
    })),
  };
}

/** Cuerpo para PUT /plantillas-registro/:id (sin los datos locales). */
export function aApi(e: EstadoEditor) {
  return {
    nombre: e.nombre.trim(),
    descripcion: e.descripcion.trim() || null,
    secciones: e.secciones.map((s) => ({
      id: s.id,
      titulo: s.titulo.trim(),
      campos: s.campos.map((local) => {
        const { uid, tieneValores, ...c } = local;
        void uid;
        void tieneValores;
        return {
          ...c,
          opciones: c.tipo === 'DESPLEGABLE' ? c.opciones : [],
          condicionValores: c.condicionClave ? c.condicionValores : [],
        };
      }),
    })),
  };
}

/** "Número de consultas" → "numero_de_consultas" (la clave no cambia después de guardar). */
export function claveDesdeEtiqueta(etiqueta: string, existentes: Set<string>): string {
  const base =
    etiqueta
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .replace(/^(\d)/, 'c_$1')
      .slice(0, 50) || 'campo';
  let clave = base;
  for (let i = 2; existentes.has(clave); i++) clave = `${base}_${i}`;
  return clave;
}

export function campoNuevo(tipo: TipoCampo, existentes: Set<string>): CampoLocal {
  const etiqueta = 'Nuevo campo';
  return {
    uid: uid(),
    clave: claveDesdeEtiqueta(etiqueta, existentes),
    etiqueta,
    tipo,
    obligatorio: false,
    sensible: false,
    esProcedimiento: true,
    ayuda: null,
    opciones: tipo === 'DESPLEGABLE' ? ['Opción 1'] : [],
    activo: true,
    condicionClave: null,
    condicionValores: [],
  };
}

export function seccionNueva(): SeccionLocal {
  return { uid: uid(), titulo: 'Nueva sección', campos: [] };
}

export function mover<T>(lista: T[], indice: number, delta: -1 | 1): T[] {
  const destino = indice + delta;
  if (destino < 0 || destino >= lista.length) return lista;
  const copia = [...lista];
  [copia[indice], copia[destino]] = [copia[destino], copia[indice]];
  return copia;
}

/** Valores posibles de un campo condicionante. */
export function valoresPosibles(c: CampoEditor): string[] {
  if (c.tipo === 'DESPLEGABLE') return c.opciones;
  if (c.tipo === 'SI_NO') return ['SI', 'NO'];
  return [];
}

/** La plantilla tal como la vería el residente (solo lo activo). */
export function vistaPrevia(e: EstadoEditor): PlantillaFormulario {
  const idPorClave = new Map(
    e.secciones.flatMap((s) => s.campos).map((c) => [c.clave, c.id ?? -c.uid]),
  );
  return {
    id: 0,
    nombre: e.nombre,
    secciones: e.secciones
      .map((s) => ({
        id: s.id ?? -s.uid,
        titulo: s.titulo,
        campos: s.campos
          .filter((c) => c.activo)
          .map((c) => ({
            id: c.id ?? -c.uid,
            clave: c.clave,
            etiqueta: c.etiqueta,
            tipo: c.tipo,
            obligatorio: c.obligatorio,
            sensible: c.sensible,
            esProcedimiento: c.esProcedimiento,
            ayuda: c.ayuda,
            opciones: c.opciones,
            condicionCampoId: c.condicionClave ? (idPorClave.get(c.condicionClave) ?? null) : null,
            condicionValores: c.condicionValores,
          })),
      }))
      .filter((s) => s.campos.length > 0),
  };
}
