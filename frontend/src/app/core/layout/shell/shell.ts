import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { Icono } from '../../../shared/icono/icono';
import { DemoService } from '../../demo/demo.service';
import { modulosDe } from '../../navegacion/modulos';
import { SelectorPrograma } from '../selector-programa/selector-programa';
import { SaludService } from '../../salud/salud.service';
import { ETIQUETA_ROL, type Rol } from '../../sesion/rol';
import { AuthService } from '../../sesion/auth.service';
import { SesionService } from '../../sesion/sesion.service';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icono, SelectorPrograma],
  templateUrl: './shell.html',
  styleUrl: './shell.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Shell {
  private readonly router = inject(Router);
  protected readonly sesion = inject(SesionService);
  private readonly auth = inject(AuthService);
  protected readonly estadoApi = toSignal(inject(SaludService).consultar(), { initialValue: null });

  protected readonly demo = inject(DemoService);
  protected readonly cambiando = signal(false);
  protected readonly menuAbierto = signal(false);
  protected readonly modulos = computed(() =>
    modulosDe(this.sesion.rolActivo(), this.sesion.esJefeDeResidentes()),
  );
  protected readonly etiquetaRol = ETIQUETA_ROL;

  constructor() {
    this.demo.cargar();
    // En celular el menú se cierra al navegar
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => this.menuAbierto.set(false));
  }

  protected alternarMenu(): void {
    this.menuAbierto.update((abierto) => !abierto);
  }

  protected cambiarRol(rol: Rol): void {
    this.sesion.cambiarRol(rol);
    this.auth.recordarRol(rol);
    void this.router.navigate(['/inicio']);
  }

  /** Demo pública: cambia de persona sin contraseña y vuelve al inicio. */
  protected async entrarComo(evento: Event): Promise<void> {
    const select = evento.target as HTMLSelectElement;
    const documento = select.value;
    if (!documento) return;
    this.cambiando.set(true);
    try {
      await this.demo.ingresar(documento);
      await this.router.navigateByUrl('/inicio');
    } finally {
      this.cambiando.set(false);
      select.value = '';
    }
  }

  protected salir(): void {
    this.sesion.cerrar();
    void this.router.navigate(['/login']);
  }
}
