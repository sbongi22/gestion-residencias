import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { SesionService } from '../../sesion/sesion.service';

/**
 * Programa del usuario en el encabezado. Si el residente cursó más de un programa,
 * es un desplegable para ver los anteriores (en solo lectura).
 */
@Component({
  selector: 'app-selector-programa',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (sesion.puedeCambiarPrograma()) {
      <select aria-label="Programa" (change)="seleccionar($event)">
        @for (p of sesion.programas(); track p.inscripcionId) {
          <option
            [value]="p.inscripcionId"
            [selected]="p.inscripcionId === sesion.programaActual()?.inscripcionId"
          >
            {{ p.etiqueta }}{{ p.activa ? '' : ' · finalizado' }}
          </option>
        }
      </select>
    } @else if (sesion.programaActual(); as programa) {
      <span>{{ programa.etiqueta }}</span>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    span {
      font-size: 0.85rem;
      color: var(--texto-suave);
    }
    select {
      max-width: 100%;
      min-height: 2rem;
      padding: 0.15rem 0.5rem;
      font-size: 0.85rem;
      color: var(--texto-suave);
    }
  `,
})
export class SelectorPrograma {
  protected readonly sesion = inject(SesionService);

  protected seleccionar(evento: Event): void {
    this.sesion.seleccionarPrograma(Number((evento.target as HTMLSelectElement).value));
  }
}
