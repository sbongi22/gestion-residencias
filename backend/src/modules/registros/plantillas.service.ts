import { AppError } from '../../shared/errors/app-error';
import type { Actor, BusEventos } from '../../shared/events/bus-eventos';
import type { CampoPlantillaDto, PlantillaDto } from './registros.dto';
import type {
  CampoDestino,
  PlantillaCompleta,
  RegistrosRepository,
  SeccionDestino,
} from './registros.repository';

const OBSERVACIONES: CampoDestino = {
  clave: 'observaciones',
  etiqueta: 'Observaciones',
  tipo: 'TEXTO_LARGO',
  obligatorio: false,
  sensible: false,
  esProcedimiento: false,
  ayuda: null,
  opciones: [],
  activo: true,
  condicionClave: null,
  condicionValores: [],
};

/** Editor de plantillas de registro (admin). Las plantillas son datos: se arman sin tocar código. */
export class PlantillasService {
  constructor(
    private readonly repositorio: RegistrosRepository,
    private readonly bus: BusEventos,
  ) {}

  listar() {
    return this.repositorio.listarPlantillas();
  }

  /** Estructura completa para el editor, incluidos los campos desactivados (versionado). */
  async detalle(id: number) {
    const p = await this.obtener(id);
    const conValores = await this.repositorio.camposConValores(id);
    const resumen = (await this.repositorio.listarPlantillas()).find((r) => r.id === id)!;
    const clavePorId = new Map(p.secciones.flatMap((s) => s.campos).map((c) => [c.id, c.clave]));
    return {
      id: p.id,
      nombre: p.nombre,
      descripcion: p.descripcion,
      esGeneral: p.esGeneral,
      cantidadRegistros: resumen.cantidadRegistros,
      programas: resumen.programas,
      secciones: p.secciones.map((s) => ({
        id: s.id,
        titulo: s.titulo,
        activa: s.activa,
        campos: s.campos.map((c) => ({
          id: c.id,
          clave: c.clave,
          etiqueta: c.etiqueta,
          tipo: c.tipo,
          obligatorio: c.obligatorio,
          sensible: c.sensible,
          esProcedimiento: c.esProcedimiento,
          ayuda: c.ayuda,
          opciones: c.opciones,
          activo: c.activo,
          condicionClave: c.condicionCampoId ? (clavePorId.get(c.condicionCampoId) ?? null) : null,
          condicionValores: c.condicionValores,
          tieneValores: conValores.has(c.id),
        })),
      })),
    };
  }

  /** Alta con una estructura mínima (o la enviada); siempre termina con Observaciones. */
  async crear(dto: PlantillaDto, actor: Actor) {
    await this.verificarNombre(dto.nombre);
    const secciones = dto.secciones
      ? this.validarEstructura(dto.secciones, null, new Set())
      : estructuraInicial();
    const id = await this.repositorio.crearPlantilla(datos(dto), secciones);
    this.auditar(actor, 'PLANTILLA_ALTA', id, { nombre: dto.nombre });
    return this.detalle(id);
  }

  /** Duplica las secciones y campos activos (ej. partir de la General). */
  async duplicar(id: number, nombre: string, actor: Actor) {
    const origen = await this.obtener(id);
    await this.verificarNombre(nombre);
    const clavePorId = new Map(origen.secciones.flatMap((s) => s.campos).map((c) => [c.id, c.clave]));
    const secciones: SeccionDestino[] = origen.secciones
      .filter((s) => s.activa)
      .map((s) => ({
        titulo: s.titulo,
        campos: s.campos
          .filter((c) => c.activo)
          .map((c) => ({
            clave: c.clave,
            etiqueta: c.etiqueta,
            tipo: c.tipo,
            obligatorio: c.obligatorio,
            sensible: c.sensible,
            esProcedimiento: c.esProcedimiento,
            ayuda: c.ayuda,
            opciones: c.opciones,
            activo: true,
            condicionClave: c.condicionCampoId ? (clavePorId.get(c.condicionCampoId) ?? null) : null,
            condicionValores: c.condicionValores,
          })),
      }))
      .filter((s) => s.campos.length > 0);
    const nueva = await this.repositorio.crearPlantilla(
      { nombre, descripcion: origen.descripcion },
      secciones,
      id,
    );
    this.auditar(actor, 'PLANTILLA_DUPLICADA', nueva, { origen: origen.nombre, nombre });
    return this.detalle(nueva);
  }

  async guardar(id: number, dto: PlantillaDto, actor: Actor) {
    const actual = await this.obtener(id);
    if (!dto.secciones) throw AppError.solicitudInvalida('Falta la estructura de la plantilla');
    await this.verificarNombre(dto.nombre, id);
    const conValores = await this.repositorio.camposConValores(id);
    const secciones = this.validarEstructura(dto.secciones, actual, conValores);
    await this.repositorio.guardarEstructura(id, datos(dto), secciones);

    const antes = new Set(
      actual.secciones.flatMap((s) => s.campos.filter((c) => c.activo).map((c) => c.clave)),
    );
    const despues = new Set(secciones.flatMap((s) => s.campos.filter((c) => c.activo).map((c) => c.clave)));
    this.auditar(actor, 'PLANTILLA_MODIFICADA', id, {
      agregados: [...despues].filter((c) => !antes.has(c)),
      quitados: [...antes].filter((c) => !despues.has(c)),
    });
    return this.detalle(id);
  }

  async asignarProgramas(id: number, programaIds: number[], actor: Actor) {
    const p = await this.obtener(id);
    if (p.esGeneral) {
      throw AppError.reglaDeNegocio('La plantilla General se usa sola en los programas sin plantilla propia');
    }
    const existentes = await this.repositorio.programasExistentes(programaIds);
    const inexistentes = programaIds.filter((x) => !existentes.includes(x));
    if (inexistentes.length > 0)
      throw AppError.solicitudInvalida('Hay programas que no existen', { inexistentes });
    await this.repositorio.asignarProgramas(id, programaIds, await this.repositorio.plantillaGeneralId());
    this.auditar(actor, 'PLANTILLA_PROGRAMAS_ASIGNADOS', id, { programaIds });
    return this.detalle(id);
  }

  // -------------------------------------------------------------- validación de la estructura

  /**
   * Reglas del editor: claves únicas, ids que pertenezcan a la plantilla, desplegables con opciones,
   * condiciones sobre un desplegable o sí/no de la misma plantilla y sin ciclos, al menos un
   * procedimiento activo, y no cambiar el tipo de un campo que ya tiene registros.
   */
  validarEstructura(
    secciones: NonNullable<PlantillaDto['secciones']>,
    actual: PlantillaCompleta | null,
    conValores: Set<number>,
  ): SeccionDestino[] {
    const errores: string[] = [];
    const camposActuales = new Map(actual?.secciones.flatMap((s) => s.campos).map((c) => [c.id, c]) ?? []);
    const seccionesActuales = new Set(actual?.secciones.map((s) => s.id) ?? []);
    const campos = secciones.flatMap((s) => s.campos);
    const porClave = new Map<string, CampoPlantillaDto>();

    if (secciones.length === 0) errores.push('La plantilla necesita al menos una sección');
    for (const s of secciones) {
      if (s.id && !seccionesActuales.has(s.id))
        errores.push(`La sección "${s.titulo}" no pertenece a esta plantilla`);
      if (s.campos.length === 0) errores.push(`La sección "${s.titulo}" no tiene campos`);
    }

    for (const c of campos) {
      if (porClave.has(c.clave)) errores.push(`La clave "${c.clave}" está repetida`);
      porClave.set(c.clave, c);
      const previo = c.id ? camposActuales.get(c.id) : undefined;
      if (c.id && !previo) errores.push(`El campo "${c.etiqueta}" no pertenece a esta plantilla`);
      if (previo && previo.tipo !== c.tipo && conValores.has(previo.id)) {
        errores.push(`"${c.etiqueta}" ya tiene registros cargados: no se puede cambiar su tipo`);
      }
      if (c.tipo === 'DESPLEGABLE') {
        if (c.opciones.length === 0) errores.push(`"${c.etiqueta}": el desplegable necesita opciones`);
        if (new Set(c.opciones).size !== c.opciones.length)
          errores.push(`"${c.etiqueta}": hay opciones repetidas`);
      }
    }

    // Una clave de un campo quitado que se conserva (por tener registros) no se puede reutilizar
    const idsEnDestino = new Set(campos.filter((c) => c.id).map((c) => c.id));
    for (const previo of camposActuales.values()) {
      const nuevo = porClave.get(previo.clave);
      if (nuevo && nuevo.id !== previo.id && !idsEnDestino.has(previo.id) && conValores.has(previo.id)) {
        errores.push(`La clave "${previo.clave}" la usa un campo quitado que tiene registros: elegí otra`);
      }
    }

    for (const c of campos) {
      if (!c.condicionClave) continue;
      const padre = porClave.get(c.condicionClave);
      if (!padre || padre === c) {
        errores.push(`"${c.etiqueta}": la condición apunta a un campo que no existe`);
        continue;
      }
      const posibles =
        padre.tipo === 'DESPLEGABLE' ? padre.opciones : padre.tipo === 'SI_NO' ? ['SI', 'NO'] : null;
      if (!posibles) errores.push(`"${c.etiqueta}": solo se puede condicionar a un desplegable o a un sí/no`);
      else if (c.condicionValores.length === 0 || c.condicionValores.some((v) => !posibles.includes(v))) {
        errores.push(`"${c.etiqueta}": elegí para qué valores de "${padre.etiqueta}" se muestra`);
      }
    }
    if (tieneCiclo(campos)) errores.push('Las condiciones de visibilidad forman un ciclo');

    if (!campos.some((c) => c.activo && c.esProcedimiento)) {
      errores.push('La plantilla necesita al menos un campo activo que cuente como procedimiento');
    }

    if (errores.length > 0) throw AppError.reglaDeNegocio(errores[0], { errores });

    return secciones.map((s) => ({ id: s.id, titulo: s.titulo, campos: s.campos }));
  }

  private async obtener(id: number): Promise<PlantillaCompleta> {
    const p = await this.repositorio.plantilla(id);
    if (!p) throw AppError.noEncontrado('Plantilla de registro');
    return p;
  }

  private async verificarNombre(nombre: string, id?: number) {
    const existente = await this.repositorio.idPlantillaPorNombre(nombre);
    if (existente !== null && existente !== id)
      throw AppError.conflicto('Ya existe una plantilla con ese nombre');
  }

  private auditar(actor: Actor, accion: string, id: number, detalle: Record<string, unknown>) {
    this.bus.emitir('accion.auditable', {
      actor,
      accion,
      entidad: 'PlantillaRegistro',
      entidadId: id,
      detalle,
    });
  }
}

function datos(dto: PlantillaDto) {
  return { nombre: dto.nombre, descripcion: dto.descripcion };
}

/** Plantilla nueva: un campo de texto de procedimiento y Observaciones (después se agregan los que hagan falta). */
function estructuraInicial(): SeccionDestino[] {
  const procedimiento: CampoDestino = {
    ...OBSERVACIONES,
    clave: 'procedimiento',
    etiqueta: 'Procedimiento',
    tipo: 'TEXTO',
    obligatorio: true,
    esProcedimiento: true,
  };
  return [
    { titulo: 'Procedimientos', campos: [procedimiento] },
    { titulo: 'Observaciones', campos: [OBSERVACIONES] },
  ];
}

function tieneCiclo(campos: { clave: string; condicionClave: string | null }[]): boolean {
  const padre = new Map(campos.map((c) => [c.clave, c.condicionClave]));
  return campos.some((c) => {
    const vistos = new Set<string>();
    let actual: string | null | undefined = c.clave;
    while (actual) {
      if (vistos.has(actual)) return true;
      vistos.add(actual);
      actual = padre.get(actual);
    }
    return false;
  });
}
