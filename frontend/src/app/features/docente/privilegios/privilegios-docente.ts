import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { mensajeDeError } from '../../../core/api/errores';
import { PrivilegiosApi } from '../../../core/api/privilegios-api';
import { FechaPipe } from '../../../shared/pipes/fecha.pipe';

/**
 * Privilegios del docente: valida la matriz de su programa que arma Docencia (no la edita).
 */
@Component({
  selector: 'app-privilegios-docente',
  imports: [RouterLink, FechaPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Privilegios</h1>

    @if (panel.hasValue()) {
      @let p = panel.value();
      <p class="texto-suave">
        Matriz de privilegios generales de tu programa. Al validarla se generan las fichas de los
        residentes.
      </p>
      <div class="tarjetas">
        @for (m of p.matrices; track m.programa.id) {
          <div class="panel tarjeta">
            <strong>{{ m.programa.nombre }}</strong>
            @if (m.matriz; as mx) {
              @if (mx.estado === 'BORRADOR') {
                <span class="estado estado-pendiente">Falta validar</span>
                <a class="boton" [routerLink]="['/privilegios/matrices', mx.id]">
                  {{ p.puedeValidar ? 'Revisar y validar' : 'Ver' }}
                </a>
              } @else {
                <span class="estado estado-ok">Validada</span>
                <span class="ayuda-campo"
                  >{{ mx.validadaPor }} · {{ mx.fechaValidacion | fecha }}</span
                >
                <a class="boton-secundario" [routerLink]="['/privilegios/matrices', mx.id]">Ver</a>
              }
            } @else {
              <span class="estado estado-inactivo">Sin matriz cargada</span>
              <span class="ayuda-campo"
                >Docencia todavía no cargó los privilegios del programa.</span
              >
            }
          </div>
        } @empty {
          <p class="vacio panel">No tenés programas asignados.</p>
        }
      </div>
    } @else if (panel.error()) {
      <p class="mensaje-error">{{ error() }}</p>
    } @else {
      <p class="texto-suave">Cargando…</p>
    }
  `,
  styles: `
    .tarjetas {
      display: grid;
      gap: 0.75rem;
      margin-bottom: 1.5rem;
    }
    .tarjeta {
      display: grid;
      gap: 0.4rem;
      justify-items: start;
    }
    @media (min-width: 768px) {
      .tarjetas {
        grid-template-columns: repeat(auto-fill, minmax(18rem, 1fr));
      }
    }
  `,
})
export class PrivilegiosDocente {
  private readonly api = inject(PrivilegiosApi);
  protected readonly panel = rxResource({ stream: () => this.api.panelDocente() });
  protected readonly error = computed(() => mensajeDeError(this.panel.error()));
}
