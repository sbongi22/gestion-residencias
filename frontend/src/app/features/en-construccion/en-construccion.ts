import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { modulosDe } from '../../core/navegacion/modulos';
import { SesionService } from '../../core/sesion/sesion.service';

/** Pantalla provisoria de los módulos que se construyen en fases siguientes. */
@Component({
  selector: 'app-en-construccion',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>{{ modulo()?.titulo ?? 'Módulo' }}</h1>
    <div class="panel">
      <p>{{ modulo()?.descripcion }}</p>
      <p>
        Este módulo se construye en la <strong>Fase {{ modulo()?.fase }}</strong
        >.
      </p>
      <a routerLink="/inicio" class="boton">Volver al inicio</a>
    </div>
  `,
})
export class EnConstruccion {
  private readonly sesion = inject(SesionService);
  private readonly ruta = toSignal(inject(ActivatedRoute).url.pipe(map((u) => u[0]?.path ?? '')), {
    initialValue: '',
  });
  protected readonly modulo = computed(() =>
    modulosDe(this.sesion.rolActivo(), this.sesion.esJefeDeResidentes()).find(
      (m) => m.ruta === this.ruta(),
    ),
  );
}
