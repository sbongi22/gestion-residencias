import type { PrismaClient } from '../../src/generated/prisma/client';
import type { TipoPrograma } from '../../src/generated/prisma/enums';

export interface ProgramaCargado {
  id: number;
  nombre: string;
  tipo: TipoPrograma;
  duracionAnios: number;
  tieneJefeResidentes: boolean;
  programaBaseId: number | null;
  aniosEnProgramaBase: number;
  plantillaRegistroId: number;
}

/** Ids generados durante el seed, para relacionar los datos de demo. */
export interface ContextoSeed {
  prisma: PrismaClient;
  /** clave "nombre|tipo" → programa */
  programas: Map<string, ProgramaCargado>;
  /** nombre de plantilla → id */
  plantillasRegistro: Map<string, number>;
  /** clave de campo por plantilla: "plantilla.clave" → id */
  camposRegistro: Map<string, number>;
  plantillaEvaluacionId: number;
  /** "numero" de criterio → { id, opciones letra→id } */
  criterios: Map<
    string,
    { id: number; tipo: 'ESCALA' | 'REALIZADO'; opciones: Map<string, { id: number; puntos: number }> }
  >;
  ciclos: { anterior: number; actual: number };
  /** "alcance|numero" → id del turno 2026 */
  turnos: Map<string, number>;
  /** clave del usuario demo → id */
  usuarios: Map<string, number>;
  /** "programaId" → id de la matriz del ciclo actual */
  matrices: Map<number, number>;
  tiposActividad: number[];
  tiposAsistencia: number[];
}

export function clavePrograma(nombre: string, tipo: TipoPrograma): string {
  return `${nombre}|${tipo}`;
}

export function programa(ctx: ContextoSeed, nombre: string, tipo: TipoPrograma = 'RESIDENCIA_BASICA') {
  const p = ctx.programas.get(clavePrograma(nombre, tipo));
  if (!p) throw new Error(`Programa no cargado: ${nombre} (${tipo})`);
  return p;
}

export function usuario(ctx: ContextoSeed, clave: string): number {
  const id = ctx.usuarios.get(clave);
  if (id === undefined) throw new Error(`Usuario demo no cargado: ${clave}`);
  return id;
}
