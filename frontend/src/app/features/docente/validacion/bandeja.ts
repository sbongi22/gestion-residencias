import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { mensajeDeError } from '../../../core/api/errores';
import { RegistrosApi } from '../../../core/api/registros-api';

/** Bandeja de validación: residentes de mis programas con los registros que faltan validar. */
@Component({
  selector: 'app-bandeja-validacion',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Validación de registros de procedimientos</h1>
    <p class="texto-suave">
      Residentes de tus programas. Entrá a cada uno para validar sus registros.
    </p>

    @if (bandeja.hasValue()) {
      @let filas = bandeja.value();
      @if (filas.length === 0) {
        <p class="vacio panel">No tenés residentes asignados a tus programas.</p>
      } @else {
        <table class="tabla-responsive">
          <thead>
            <tr>
              <th>Nº de documento</th>
              <th>Apellido y nombre</th>
              <th>Falta validar</th>
              <th><span class="solo-lectores">Acción</span></th>
            </tr>
          </thead>
          <tbody>
            @for (f of filas; track f.residenteId) {
              <tr [class.con-pendientes]="f.faltaValidar > 0">
                <td data-etiqueta="Documento">{{ f.numeroDocumento }}</td>
                <td data-etiqueta="Residente">{{ f.apellidos }}, {{ f.nombres }}</td>
                <td data-etiqueta="Falta validar">
                  @if (f.faltaValidar > 0) {
                    <span class="estado estado-pendiente">{{ f.faltaValidar }}</span>
                  } @else {
                    —
                  }
                </td>
                <td data-etiqueta="Acción">
                  <a
                    [class]="f.faltaValidar > 0 ? 'boton' : 'boton-secundario'"
                    [routerLink]="['/validacion', f.residenteId]"
                  >
                    {{ f.faltaValidar > 0 ? 'Validar' : 'Ver' }}
                  </a>
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    } @else if (bandeja.error()) {
      <p class="mensaje-error">{{ error() }}</p>
    } @else {
      <p class="texto-suave">Cargando…</p>
    }
  `,
  styles: `
    .con-pendientes td:nth-child(2) {
      font-weight: 600;
    }
  `,
})
export class BandejaValidacion {
  private readonly api = inject(RegistrosApi);
  protected readonly bandeja = rxResource({ stream: () => this.api.bandeja() });
  protected readonly error = computed(() => mensajeDeError(this.bandeja.error()));
}
