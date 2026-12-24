import { conTratamiento } from '../../shared/domain/tratamiento';
import { nombrePrograma } from '../../shared/domain/etiqueta-inscripcion';
import { hoyBuenosAires } from '../../shared/domain/fechas';
import { alcanceDePrograma, evaluacionesQueCorresponden, type TurnoBasico } from '../../shared/domain/turnos';
import { AppError } from '../../shared/errors/app-error';
import type { Conteo, TableroRepository } from './tablero.repository';

export interface FilaPrograma {
  id: number;
  nombre: string;
  docentes: string[];
  /** false si el turno elegido es de otro tipo (residencias / fellowships): no aplica. */
  evaluaEnTurno: boolean;
  sinCargar: number;
  sinConformidad: number;
  conformadas: number;
  registrosPendientes: number;
  fichasSinFirmar: number;
  matriz: 'VALIDADA' | 'BORRADOR' | null;
}

export interface FilaDocente {
  id: number;
  nombre: string;
  esJefeDeResidentes: boolean;
  programas: string[];
  sinCargar: number;
  registrosPendientes: number;
  matricesSinValidar: number;
}

/**
 * Tablero de seguimiento del admin: por turno, evaluaciones sin cargar, enviadas sin conformidad
 * y conformadas; además registros a validar, fichas sin firmar y matrices sin validar.
 * Todo se cuenta según el programa responsable (un R1 de Cardiología suma en Clínica Médica).
 */
export class TableroService {
  constructor(
    private readonly repositorio: TableroRepository,
    private readonly hoy: () => Date = () => hoyBuenosAires(),
  ) {}

  /** Sin turno elegido, suma todos los turnos ya abiertos (incluye lo atrasado, igual que la tarjeta de inicio). */
  async tablero(turnoId?: number) {
    const hoy = this.hoy();
    const turnos = await this.repositorio.turnosIniciados(hoy);
    const turno = turnoId === undefined ? null : turnos.find((t) => t.id === turnoId);
    if (turno === undefined) throw AppError.noEncontrado('Turno');
    const elegidos = turno ? [turno] : turnos;
    const ids = elegidos.map((t) => t.id);
    const vacio = Promise.resolve(new Map<number, number>());

    const [programas, sinCargar, sinConformidad, conformadas, registros, fichas, matrices, jefes] =
      await Promise.all([
        this.repositorio.programasActivos(),
        ids.length ? this.sinCargarPorPrograma(elegidos, hoy) : vacio,
        ids.length
          ? this.repositorio.evaluacionesPorEstado(ids, 'DOCENTE_CARGO_EVALUACION').then(aMapa)
          : vacio,
        ids.length ? this.repositorio.evaluacionesPorEstado(ids, 'EVALUACION_CERRADA').then(aMapa) : vacio,
        this.repositorio.registrosPendientes().then(aMapa),
        this.repositorio.fichasSinFirmar().then(aMapa),
        this.repositorio.ultimaMatrizPorPrograma(),
        this.repositorio.jefesDeResidentes(),
      ]);

    const filas: FilaPrograma[] = programas.map((p) => ({
      id: p.id,
      nombre: nombrePrograma(p),
      docentes: p.docentes.map(
        (d) =>
          `${conTratamiento(d.tratamiento, `${d.apellidos}, ${d.nombres}`)}${jefes.has(d.id) ? ' (JR)' : ''}`,
      ),
      evaluaEnTurno: turno === null || alcanceDePrograma(p.tipo) === turno.alcance,
      sinCargar: sinCargar.get(p.id) ?? 0,
      sinConformidad: sinConformidad.get(p.id) ?? 0,
      conformadas: conformadas.get(p.id) ?? 0,
      registrosPendientes: registros.get(p.id) ?? 0,
      fichasSinFirmar: fichas.get(p.id) ?? 0,
      matriz: matrices.get(p.id) ?? null,
    }));

    return {
      turnos: turnos.map((t) => ({ id: t.id, nombre: t.nombre, alcance: t.alcance })),
      turno: turno ? { id: turno.id, nombre: turno.nombre, alcance: turno.alcance } : null,
      totales: {
        sinCargar: suma(filas, 'sinCargar'),
        sinConformidad: suma(filas, 'sinConformidad'),
        conformadas: suma(filas, 'conformadas'),
        registrosPendientes: suma(filas, 'registrosPendientes'),
        fichasSinFirmar: suma(filas, 'fichasSinFirmar'),
        matricesSinValidar: filas.filter((f) => f.matriz === 'BORRADOR').length,
        programasSinMatriz: filas.filter((f) => f.matriz === null).length,
      },
      programas: filas,
      docentes: porDocente(programas, filas, jefes),
    };
  }

  /**
   * Lo pendiente de cada docente en sus programas (todos los turnos abiertos), para los avisos.
   * El JR solo tiene evaluaciones: no valida registros ni privilegios.
   */
  async pendientesDocentes() {
    const t = await this.tablero();
    const porNombre = new Map(t.programas.map((p) => [p.nombre, p]));
    return t.docentes.map((d) => {
      const programas = d.programas.map((n) => porNombre.get(n)!).filter(Boolean);
      return {
        docenteId: d.id,
        evaluaciones: programas
          .filter((p) => p.sinCargar > 0)
          .map((p) => ({ programa: p.nombre, cantidad: p.sinCargar })),
        registros: d.esJefeDeResidentes
          ? []
          : programas
              .filter((p) => p.registrosPendientes > 0)
              .map((p) => ({ programa: p.nombre, cantidad: p.registrosPendientes })),
        privilegios: d.esJefeDeResidentes
          ? []
          : programas.filter((p) => p.matriz === 'BORRADOR').map((p) => p.nombre),
      };
    });
  }

  /** Evaluaciones que corresponden en los turnos y todavía no se enviaron, por programa responsable. */
  private async sinCargarPorPrograma(turnos: TurnoBasico[], hoy: Date): Promise<Map<number, number>> {
    const [inscripciones, ciclos, cargadas] = await Promise.all([
      this.repositorio.inscripcionesEvaluables(),
      this.repositorio.iniciosDeCiclo(),
      this.repositorio.evaluacionesCargadas(turnos.map((t) => t.id)),
    ]);
    const mapa = new Map<number, number>();
    for (const e of evaluacionesQueCorresponden(inscripciones, turnos, ciclos, hoy)) {
      if (cargadas.has(`${e.inscripcionId}|${e.turno.id}`)) continue;
      mapa.set(e.programaResponsableId, (mapa.get(e.programaResponsableId) ?? 0) + 1);
    }
    return mapa;
  }
}

function aMapa(conteos: Conteo[]): Map<number, number> {
  return new Map(conteos.map((c) => [c.programaId, c.cantidad]));
}

type CampoNumerico =
  'sinCargar' | 'sinConformidad' | 'conformadas' | 'registrosPendientes' | 'fichasSinFirmar';

function suma(filas: FilaPrograma[], campo: CampoNumerico): number {
  return filas.reduce((total, f) => total + f[campo], 0);
}

/** Lo pendiente en los programas de cada docente (el JR no valida registros ni matrices). */
function porDocente(
  programas: {
    id: number;
    docentes: { id: number; tratamiento: string; apellidos: string; nombres: string }[];
  }[],
  filas: FilaPrograma[],
  jefes: Set<number>,
): FilaDocente[] {
  const fila = new Map(filas.map((f) => [f.id, f]));
  const docentes = new Map<number, FilaDocente>();
  for (const p of programas) {
    const f = fila.get(p.id)!;
    for (const d of p.docentes) {
      const esJefe = jefes.has(d.id);
      let x = docentes.get(d.id);
      if (!x) {
        x = {
          id: d.id,
          nombre: conTratamiento(d.tratamiento, `${d.apellidos}, ${d.nombres}`),
          esJefeDeResidentes: esJefe,
          programas: [],
          sinCargar: 0,
          registrosPendientes: 0,
          matricesSinValidar: 0,
        };
        docentes.set(d.id, x);
      }
      x.programas.push(f.nombre);
      if (f.evaluaEnTurno) x.sinCargar += f.sinCargar;
      if (!esJefe) {
        x.registrosPendientes += f.registrosPendientes;
        if (f.matriz === 'BORRADOR') x.matricesSinValidar += 1;
      }
    }
  }
  return [...docentes.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}
