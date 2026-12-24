import type { TipoPrograma } from '../../generated/prisma/enums';
import { tratamientoSugerido } from '../../shared/domain/tratamiento';
import { esAnioValido, etiquetaAnio } from '../../shared/domain/anio-cursada';
import { nombrePrograma } from '../../shared/domain/etiqueta-inscripcion';
import { hoyBuenosAires } from '../../shared/domain/fechas';
import { AppError } from '../../shared/errors/app-error';
import type { Actor, BusEventos } from '../../shared/events/bus-eventos';
import { leerCsv } from './csv';
import type { ImportacionRepository, ProgramaImportable, ResidenteAImportar } from './importacion.repository';
import {
  fechasDeInscripcion,
  interpretarFila,
  mapearColumnas,
  NOMBRE_COLUMNA,
  normalizar,
  type Cargo,
  type FilaInterpretada,
  type PersonaDeNomina,
} from './nomina';

export const MAXIMO_FILAS = 1000;

export type EstadoFila = 'LISTA' | 'ERROR' | 'EXISTENTE';

export interface FilaAnalizada {
  linea: number;
  estado: EstadoFila;
  apellidos: string | null;
  nombres: string | null;
  documento: string | null;
  email: string | null;
  especialidad: string;
  cargo: string;
  programa: { id: number; nombre: string; tipo: TipoPrograma } | null;
  anio: string | null;
  etiquetaAnio: string | null;
  fechaInicio: string | null;
  fechaFinPrevista: string | null;
  errores: string[];
  advertencias: string[];
}

/** Especialidad del archivo que no se pudo asociar sola a un programa. */
export interface EspecialidadPendiente {
  clave: string;
  texto: string;
  filas: number;
  motivo: 'NO_ENCONTRADA' | 'AMBIGUA';
  candidatos: { id: number; nombre: string; tipo: TipoPrograma }[];
}

export interface Analisis {
  ciclo: string | null;
  erroresGenerales: string[];
  especialidadesPendientes: EspecialidadPendiente[];
  filas: FilaAnalizada[];
  resumen: { total: number; listas: number; conError: number; existentes: number };
}

/** Especialidad del archivo → programa elegido a mano en la vista previa (clave normalizada). */
export type MapeoEspecialidades = Record<string, number>;

export class ImportacionService {
  constructor(
    private readonly repositorio: ImportacionRepository,
    private readonly bus: BusEventos,
    private readonly hoy: () => Date = () => hoyBuenosAires(),
  ) {}

  /** Vista previa: interpreta el archivo y marca qué se va a crear y qué no. No guarda nada. */
  async analizar(contenido: string, mapeo: MapeoEspecialidades = {}): Promise<Analisis> {
    const { analisis } = await this.procesar(contenido, mapeo);
    return analisis;
  }

  /** Crea los residentes de las filas listas (todas juntas); las demás se informan y se omiten. */
  async importar(contenido: string, mapeo: MapeoEspecialidades, actor: Actor) {
    const { analisis, aCrear } = await this.procesar(contenido, mapeo);
    if (analisis.erroresGenerales.length > 0) {
      throw AppError.reglaDeNegocio('El archivo no se puede importar', {
        errores: analisis.erroresGenerales,
      });
    }
    if (aCrear.length === 0) throw AppError.reglaDeNegocio('No hay filas listas para importar');

    const creados = await this.repositorio.crearResidentes(aCrear.map((a) => a.datos));
    creados.forEach(({ usuarioId, inscripcionId }, i) => {
      const { datos, linea } = aCrear[i];
      this.bus.emitir('inscripcion.creada', { inscripcionId });
      this.bus.emitir('accion.auditable', {
        actor,
        accion: 'USUARIO_ALTA',
        entidad: 'Usuario',
        entidadId: usuarioId,
        detalle: { documento: datos.persona.numeroDocumento, origen: 'IMPORTACION_CSV', linea },
      });
    });
    this.bus.emitir('accion.auditable', {
      actor,
      accion: 'IMPORTACION_USUARIOS',
      entidad: 'Usuario',
      detalle: { creados: creados.length, ...analisis.resumen },
    });
    return {
      creados: creados.length,
      omitidos: analisis.filas
        .filter((f) => f.estado !== 'LISTA')
        .map((f) => ({ linea: f.linea, estado: f.estado })),
    };
  }

  private async procesar(contenido: string, mapeo: MapeoEspecialidades) {
    const tabla = leerCsv(contenido);
    const vacio = (erroresGenerales: string[], ciclo: string | null = null) => ({
      analisis: { ciclo, erroresGenerales, especialidadesPendientes: [], filas: [], resumen: resumen([]) },
      aCrear: [] as { linea: number; datos: ResidenteAImportar }[],
    });

    if (tabla.encabezados.length === 0) return vacio(['El archivo está vacío']);
    const { indices, faltantes } = mapearColumnas(tabla.encabezados);
    if (faltantes.length > 0) {
      return vacio([`Faltan columnas: ${faltantes.map((c) => NOMBRE_COLUMNA[c]).join(', ')}`]);
    }
    if (tabla.filas.length === 0) return vacio(['El archivo no tiene filas de datos']);
    if (tabla.filas.length > MAXIMO_FILAS) return vacio([`El archivo tiene más de ${MAXIMO_FILAS} filas`]);

    const ciclo = await this.repositorio.cicloActivo();
    if (!ciclo)
      return vacio(['No hay un ciclo lectivo activo: hace falta para calcular las fechas de inicio']);
    const inicioCiclo = ciclo.fechaInicio.toISOString().slice(0, 10);
    const hoy = this.hoy().toISOString().slice(0, 10);

    const programas = await this.repositorio.programasActivos();
    const interpretadas = tabla.filas.map((f) => ({
      linea: f.linea,
      ...interpretarFila(f.valores, indices, hoy),
    }));
    const existentes = await this.repositorio.existentes(
      interpretadas.flatMap((f) => (f.persona.numeroDocumento ? [f.persona.numeroDocumento] : [])),
    );

    const pendientes = new Map<string, EspecialidadPendiente>();
    const vistos = new Map<string, number>();
    const filas: FilaAnalizada[] = [];
    const aCrear: { linea: number; datos: ResidenteAImportar }[] = [];

    for (const f of interpretadas) {
      const { fila, residente } = this.analizarFila(f, {
        mapeo,
        programas,
        pendientes,
        vistos,
        existentes,
        inicioCiclo,
        cicloId: ciclo.id,
      });
      filas.push(fila);
      if (residente) aCrear.push({ linea: f.linea, datos: residente });
    }

    return {
      analisis: {
        ciclo: ciclo.nombre,
        erroresGenerales: [],
        especialidadesPendientes: [...pendientes.values()],
        filas,
        resumen: resumen(filas),
      },
      aCrear,
    };
  }
  /** Resuelve programa, cargo, duplicados y fechas de una fila ya interpretada. */
  private analizarFila(
    f: FilaInterpretada & { linea: number },
    ctx: {
      mapeo: MapeoEspecialidades;
      programas: ProgramaImportable[];
      pendientes: Map<string, EspecialidadPendiente>;
      vistos: Map<string, number>;
      existentes: Map<string, string>;
      inicioCiclo: string;
      cicloId: number;
    },
  ): { fila: FilaAnalizada; residente: ResidenteAImportar | null } {
    const errores = [...f.errores];
    const doc = f.persona.numeroDocumento;
    const programa = f.especialidad ? this.resolverPrograma(f, ctx, errores) : null;

    // El cargo tiene que corresponder al tipo y la duración del programa
    if (programa && f.cargo) {
      const esFellowship = programa.tipo === 'FELLOWSHIP';
      if (esFellowship !== (f.cargo.grupo === 'FELLOWSHIP')) {
        errores.push(
          esFellowship
            ? `Cargo: ${f.cargoTexto} es de residencia, pero ${programa.nombre} es un fellowship (usar 1°, 2°…)`
            : `Cargo: ${f.cargoTexto} es de fellowship, pero ${programa.nombre} es una residencia (usar R1…R4 o JR)`,
        );
      } else if (!esAnioValido(f.cargo.anio, programa)) {
        errores.push(`Cargo: ${programa.nombre} no tiene ${f.cargoTexto}`);
      }
    }

    if (doc) {
      const repetido = ctx.vistos.get(doc);
      if (repetido !== undefined) errores.push(`DNI: repetido en el archivo (línea ${repetido})`);
      else ctx.vistos.set(doc, f.linea);
    }

    const existente = doc ? ctx.existentes.get(doc) : undefined;
    const fechas =
      programa && f.cargo && errores.length === 0
        ? fechasDeInscripcion(ctx.inicioCiclo, f.cargo.anio, programa.duracionAnios)
        : null;
    const estado: EstadoFila = existente ? 'EXISTENTE' : errores.length > 0 ? 'ERROR' : 'LISTA';
    if (existente) errores.unshift(`Ya existe un usuario con ese DNI (${existente}): no se importa`);

    const fila: FilaAnalizada = {
      linea: f.linea,
      estado,
      apellidos: f.persona.apellidos ?? null,
      nombres: f.persona.nombres ?? null,
      documento: doc ?? null,
      email: f.persona.email ?? null,
      especialidad: f.especialidad,
      cargo: f.cargoTexto,
      programa: programa && { id: programa.id, nombre: nombrePrograma(programa), tipo: programa.tipo },
      anio: f.cargo?.anio ?? null,
      etiquetaAnio: programa && f.cargo ? etiquetaAnio(f.cargo.anio, programa.tipo) : null,
      fechaInicio: fechas?.fechaInicio ?? null,
      fechaFinPrevista: fechas?.fechaFinPrevista ?? null,
      errores,
      advertencias: f.advertencias,
    };
    const residente =
      estado === 'LISTA' && programa && f.cargo && fechas
        ? aResidente(f.persona as PersonaDeNomina, programa, f.cargo, fechas, ctx.cicloId)
        : null;
    return { fila, residente };
  }

  /** Programa elegido a mano en la vista previa, o por coincidencia de nombre; si no, queda pendiente. */
  private resolverPrograma(
    f: FilaInterpretada,
    ctx: {
      mapeo: MapeoEspecialidades;
      programas: ProgramaImportable[];
      pendientes: Map<string, EspecialidadPendiente>;
    },
    errores: string[],
  ): ProgramaImportable | null {
    const clave = claveEspecialidad(f.especialidad, f.cargo);
    const elegido = ctx.mapeo[clave];
    if (elegido !== undefined) {
      const programa = ctx.programas.find((p) => p.id === elegido) ?? null;
      if (!programa) errores.push('Especialidad: el programa elegido no existe o está inactivo');
      return programa;
    }
    const r = buscarPrograma(f.especialidad, f.cargo, ctx.programas);
    if (r.programa) return r.programa;

    const ambigua = r.candidatos.length > 1;
    const pendiente = ctx.pendientes.get(clave) ?? {
      clave,
      texto: f.especialidad,
      filas: 0,
      motivo: ambigua ? ('AMBIGUA' as const) : ('NO_ENCONTRADA' as const),
      candidatos: r.candidatos.map(({ id, nombre, tipo }) => ({ id, nombre, tipo })),
    };
    pendiente.filas += 1;
    ctx.pendientes.set(clave, pendiente);
    errores.push(
      ambigua
        ? `Especialidad: "${f.especialidad}" coincide con más de un programa, elegí cuál arriba`
        : `Especialidad: "${f.especialidad}" no se reconoce, elegí el programa arriba`,
    );
    return null;
  }
}

function resumen(filas: FilaAnalizada[]) {
  return {
    total: filas.length,
    listas: filas.filter((f) => f.estado === 'LISTA').length,
    conError: filas.filter((f) => f.estado === 'ERROR').length,
    existentes: filas.filter((f) => f.estado === 'EXISTENTE').length,
  };
}

/** La misma especialidad puede ser residencia o fellowship según el cargo: la clave distingue ambos casos. */
export function claveEspecialidad(texto: string, cargo: Cargo | null): string {
  return `${cargo?.grupo === 'FELLOWSHIP' ? 'F' : 'R'}:${limpiarNombre(texto)}`;
}

function limpiarNombre(texto: string): string {
  return normalizar(texto)
    .replace(/^(FELLOWSHIP|FELLOW|RESIDENCIA|PROGRAMA)( DE| EN)? /, '')
    .trim();
}

/** Coincidencia exacta (sin tildes ni mayúsculas) entre los programas del grupo que indica el cargo. */
export function buscarPrograma(
  texto: string,
  cargo: Cargo | null,
  programas: ProgramaImportable[],
): { programa: ProgramaImportable | null; candidatos: ProgramaImportable[] } {
  const buscado = limpiarNombre(texto);
  const delGrupo = programas.filter((p) =>
    cargo === null ? true : (p.tipo === 'FELLOWSHIP') === (cargo.grupo === 'FELLOWSHIP'),
  );
  const iguales = delGrupo.filter((p) => limpiarNombre(p.nombre) === buscado);
  if (iguales.length === 1) return { programa: iguales[0], candidatos: iguales };
  return { programa: null, candidatos: iguales };
}

function aResidente(
  p: PersonaDeNomina,
  programa: ProgramaImportable,
  cargo: Cargo,
  fechas: ReturnType<typeof fechasDeInscripcion>,
  cicloId: number,
): ResidenteAImportar {
  return {
    persona: {
      tipoDocumento: 'DNI',
      numeroDocumento: p.numeroDocumento,
      apellidos: p.apellidos,
      nombres: p.nombres,
      genero: p.genero,
      // Bioquímica → Bq.; Enfermería → Lic.; médicos → Dr./Dra.
      tratamiento: tratamientoSugerido(programa.nombre, p.genero),
      matriculaNacional: p.matriculaNacional,
      numeroProfesional: p.numeroProfesional,
      cuil: p.cuil,
      fechaNacimiento: new Date(`${p.fechaNacimiento}T00:00:00Z`),
      nacionalidad: 'Argentina',
      email: p.email,
      telefono: p.telefono,
      roles: ['RESIDENTE'],
      rolPrincipal: 'RESIDENTE',
      programasDocente: [],
    },
    inscripcion: {
      programaId: programa.id,
      anioActual: cargo.anio,
      fechaInicio: new Date(`${fechas.fechaInicio}T00:00:00Z`),
      fechaFinPrevista: new Date(`${fechas.fechaFinPrevista}T00:00:00Z`),
      cohorte: fechas.cohorte,
      cicloIngresoId: cicloId,
    },
  };
}
