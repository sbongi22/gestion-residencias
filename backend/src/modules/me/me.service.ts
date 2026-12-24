import type { Rol } from '../../generated/prisma/enums';
import { etiquetaInscripcion } from '../../shared/domain/etiqueta-inscripcion';
import { hoyBuenosAires } from '../../shared/domain/fechas';
import { type EvaluacionAdeudada, evaluacionesQueCorresponden } from '../../shared/domain/turnos';
import { AppError } from '../../shared/errors/app-error';
import type { MeRepository } from './me.repository';

export interface ProgramaDelUsuario {
  inscripcionId: number;
  etiqueta: string;
  activa: boolean;
}

export interface Perfil {
  id: number;
  apellidos: string;
  nombres: string;
  tratamiento: string;
  email: string;
  roles: Rol[];
  rolPrincipal: Rol;
  /** Perfil con el que entra: el último que eligió (si todavía lo tiene) o el principal. */
  rolInicial: Rol;
  /** El programa activo primero y después los anteriores, del más reciente al más viejo. */
  programas: ProgramaDelUsuario[];
}

export type Pendientes = Record<string, number>;

export class MeService {
  constructor(
    private readonly repositorio: MeRepository,
    private readonly hoy: () => Date = () => hoyBuenosAires(),
  ) {}

  async perfil(usuarioId: number): Promise<Perfil> {
    const u = await this.repositorio.perfil(usuarioId);
    if (!u) throw AppError.noEncontrado('Usuario');
    const roles = u.roles.map((r) => r.rol);
    const rolPrincipal = u.roles.find((r) => r.esPrincipal)?.rol ?? roles[0];
    const programas = [...u.inscripciones]
      .sort((a, b) => Number(b.estado === 'ACTIVA') - Number(a.estado === 'ACTIVA'))
      .map((i) => ({ inscripcionId: i.id, etiqueta: etiquetaInscripcion(i), activa: i.estado === 'ACTIVA' }));

    return {
      id: u.id,
      apellidos: u.apellidos,
      nombres: u.nombres,
      tratamiento: u.tratamiento,
      email: u.email,
      roles,
      rolPrincipal,
      rolInicial: u.ultimoRolActivo && roles.includes(u.ultimoRolActivo) ? u.ultimoRolActivo : rolPrincipal,
      programas,
    };
  }

  /** Recuerda el perfil elegido para el próximo ingreso (en cualquier dispositivo). */
  async guardarRolActivo(usuarioId: number, roles: Rol[], rol: Rol): Promise<void> {
    if (!roles.includes(rol)) throw AppError.sinPermiso('No tenés ese perfil');
    await this.repositorio.guardarUltimoRol(usuarioId, rol);
  }

  /** Contadores de los badges de la pantalla de inicio, según el rol activo. */
  async pendientes(usuarioId: number, rol: Rol): Promise<Pendientes> {
    if (rol === 'RESIDENTE') return this.repositorio.contarPendientesResidente(usuarioId);
    if (rol === 'DOCENTE') return this.pendientesDocente(usuarioId);
    return this.pendientesAdmin();
  }

  private async pendientesDocente(usuarioId: number): Promise<Pendientes> {
    const [programas, esJefeDeResidentes] = await Promise.all([
      this.repositorio.programasDelDocente(usuarioId),
      this.repositorio.esResidenteActivo(usuarioId),
    ]);
    if (programas.length === 0) {
      return { registrosPendientes: 0, evaluacionesSinEnviar: 0, matricesEnBorrador: 0 };
    }
    const [registrosPendientes, evaluacionesSinEnviar, matricesEnBorrador] = await Promise.all([
      // El JR no valida registros: no se le cuentan
      esJefeDeResidentes ? 0 : this.repositorio.contarRegistrosPendientes(programas),
      this.evaluacionesSinCargar(
        (e) => programas.includes(e.programaResponsableId) && e.residenteId !== usuarioId,
      ),
      // Tampoco valida la matriz de privilegios
      esJefeDeResidentes ? 0 : this.repositorio.contarMatricesEnBorrador(programas),
    ]);
    return { registrosPendientes, evaluacionesSinEnviar, matricesEnBorrador };
  }

  private async pendientesAdmin(): Promise<Pendientes> {
    const [evaluacionesSinCargar, enviadasSinConformidad, fichasSinFirmar, matricesSinValidar] =
      await Promise.all([
        this.evaluacionesSinCargar(() => true),
        this.repositorio.contarEvaluacionesEnEstado('DOCENTE_CARGO_EVALUACION'),
        this.repositorio.contarFichasSinFirmar(),
        this.repositorio.contarMatricesEnBorrador(),
      ]);
    return {
      evaluacionesSinCargar,
      enviadasSinConformidad,
      fichasSinFirmar,
      matricesSinValidar,
      resumenTablero: evaluacionesSinCargar + enviadasSinConformidad + fichasSinFirmar + matricesSinValidar,
    };
  }

  /**
   * Evaluaciones que corresponden (turnos ya iniciados, con el año que cursaba el residente en cada uno)
   * y que todavía no se enviaron. Incluye las atrasadas de turnos anteriores.
   */
  private async evaluacionesSinCargar(incluir: (e: EvaluacionAdeudada) => boolean): Promise<number> {
    const hoy = this.hoy();
    const turnos = await this.repositorio.turnosAbiertos(hoy);
    if (turnos.length === 0) return 0;
    const [inscripciones, ciclos, cargadas] = await Promise.all([
      this.repositorio.inscripcionesActivas(),
      this.repositorio.iniciosDeCiclo(),
      this.repositorio.evaluacionesCargadas(turnos.map((t) => t.id)),
    ]);
    return evaluacionesQueCorresponden(inscripciones, turnos, ciclos, hoy).filter(
      (e) => incluir(e) && !cargadas.has(`${e.inscripcionId}|${e.turno.id}`),
    ).length;
  }
}
