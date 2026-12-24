import { computed, Injectable, signal } from '@angular/core';
import { almacen, CLAVE_TOKEN } from './almacen';
import type { ProgramaSesion, Rol, UsuarioSesion } from './rol';

/**
 * Estado de la sesión con signals: token, usuario, rol activo y programa seleccionado.
 * El rol activo viaja al backend en cada pedido (X-Rol-Activo) y el backend lo valida.
 */
@Injectable({ providedIn: 'root' })
export class SesionService {
  private readonly tokenActual = signal<string | null>(almacen.leer(CLAVE_TOKEN));
  private readonly usuarioActual = signal<UsuarioSesion | null>(null);
  private readonly rolSeleccionado = signal<Rol | null>(null);
  private readonly inscripcionSeleccionada = signal<number | null>(null);

  readonly token = this.tokenActual.asReadonly();
  readonly usuario = this.usuarioActual.asReadonly();
  readonly autenticado = computed(() => this.usuarioActual() !== null);
  readonly rolActivo = computed<Rol | null>(() => {
    const usuario = this.usuarioActual();
    if (!usuario) return null;
    const elegido = this.rolSeleccionado();
    return elegido && usuario.roles.includes(elegido) ? elegido : usuario.rolPrincipal;
  });
  /** true si puede cambiar de perfil ("Ver como: Residente | Docente"). */
  readonly tieneVariosRoles = computed(() => (this.usuarioActual()?.roles.length ?? 0) > 1);
  readonly nombreVisible = computed(() => {
    const u = this.usuarioActual();
    return u ? [u.tratamiento, u.nombres, u.apellidos].filter(Boolean).join(' ') : '';
  });

  /** Residente con un programa en curso que además es docente (JR): no valida registros. */
  readonly esJefeDeResidentes = computed(() => {
    const u = this.usuarioActual();
    return (
      !!u &&
      u.roles.includes('RESIDENTE') &&
      u.roles.includes('DOCENTE') &&
      (u.programas ?? []).some((p) => p.activa)
    );
  });

  /** Programas del residente (vacío si no tiene inscripciones). */
  readonly programas = computed<ProgramaSesion[]>(() => this.usuarioActual()?.programas ?? []);
  /** El selector de programa aparece solo para el residente que cursó más de un programa. */
  readonly puedeCambiarPrograma = computed(
    () => this.rolActivo() === 'RESIDENTE' && this.programas().length > 1,
  );
  /** Programa con el que está trabajando: el elegido en el selector o, si no eligió, el activo. */
  readonly programaActual = computed<ProgramaSesion | null>(() => {
    const programas = this.programas();
    const elegido = programas.find((p) => p.inscripcionId === this.inscripcionSeleccionada());
    return elegido ?? programas.find((p) => p.activa) ?? programas[0] ?? null;
  });
  /** true cuando el residente está mirando un programa ya finalizado. */
  readonly soloLectura = computed(
    () => this.rolActivo() === 'RESIDENTE' && this.programaActual()?.activa === false,
  );

  establecerToken(token: string): void {
    this.tokenActual.set(token);
    almacen.guardar(CLAVE_TOKEN, token);
  }

  /** Carga el usuario y arranca con el último perfil que eligió (lo guarda el backend). */
  iniciar(usuario: UsuarioSesion): void {
    const inicial =
      usuario.rolInicial && usuario.roles.includes(usuario.rolInicial) ? usuario.rolInicial : null;
    this.usuarioActual.set(usuario);
    this.rolSeleccionado.set(inicial ?? usuario.rolPrincipal);
    this.inscripcionSeleccionada.set(null);
  }

  cambiarRol(rol: Rol): void {
    const usuario = this.usuarioActual();
    if (!usuario?.roles.includes(rol)) {
      throw new Error(`El usuario no tiene el rol ${rol}`);
    }
    this.rolSeleccionado.set(rol);
  }

  seleccionarPrograma(inscripcionId: number): void {
    if (!this.programas().some((p) => p.inscripcionId === inscripcionId)) {
      throw new Error(`La inscripción ${inscripcionId} no es del usuario`);
    }
    this.inscripcionSeleccionada.set(inscripcionId);
  }

  cerrar(): void {
    this.tokenActual.set(null);
    this.usuarioActual.set(null);
    this.rolSeleccionado.set(null);
    this.inscripcionSeleccionada.set(null);
    almacen.guardar(CLAVE_TOKEN, null);
  }
}
