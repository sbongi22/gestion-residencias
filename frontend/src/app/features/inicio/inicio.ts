import { httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import type { Pendientes } from '../../core/api/modelos';
import { modulosDe } from '../../core/navegacion/modulos';
import { ETIQUETA_ROL } from '../../core/sesion/rol';
import { SesionService } from '../../core/sesion/sesion.service';
import { TarjetaModulo } from '../../shared/tarjeta-modulo/tarjeta-modulo';

@Component({
  selector: 'app-inicio',
  imports: [TarjetaModulo],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Hola, {{ sesion.usuario()?.nombres }}</h1>
    <p class="subtitulo">Estás viendo el sistema como {{ rol() }}.</p>

    @if (sesion.soloLectura()) {
      <p class="aviso" role="status">
        Estás viendo <strong>{{ sesion.programaActual()?.etiqueta }}</strong>, un programa
        finalizado. Podés consultar sus registros, evaluaciones y actividades y descargar la
        constancia, pero no cargar ni modificar nada.
      </p>
    }

    <div class="grilla-tarjetas">
      @for (m of modulos(); track m.ruta) {
        <app-tarjeta-modulo
          [modulo]="m"
          [pendientes]="m.pendiente ? (pendientes()[m.pendiente] ?? 0) : 0"
        />
      }
    </div>
  `,
  styles: `
    h1 {
      margin-bottom: 0.25rem;
    }
    .subtitulo {
      margin-top: 0;
      color: var(--texto-suave);
    }
  `,
})
export class Inicio {
  protected readonly sesion = inject(SesionService);
  protected readonly modulos = computed(() =>
    modulosDe(this.sesion.rolActivo(), this.sesion.esJefeDeResidentes()),
  );
  protected readonly rol = computed(() => {
    const rol = this.sesion.rolActivo();
    return rol ? ETIQUETA_ROL[rol].toLowerCase() : '';
  });

  /**
   * Contadores de los badges: se piden al entrar al inicio y otra vez al cambiar de perfil
   * (leer rolActivo dentro de la función hace que el recurso se vuelva a cargar).
   * En un programa finalizado no se muestran: los pendientes son del programa activo.
   */
  private readonly recursoPendientes = httpResource<Pendientes>(() =>
    this.sesion.rolActivo() && !this.sesion.soloLectura() ? '/api/me/pendientes' : undefined,
  );
  protected readonly pendientes = computed<Pendientes>(() =>
    this.sesion.soloLectura() || !this.recursoPendientes.hasValue()
      ? {}
      : this.recursoPendientes.value(),
  );
}
