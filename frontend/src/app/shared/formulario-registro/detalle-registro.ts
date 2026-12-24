import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  CLASE_ESTADO,
  ETIQUETA_ESTADO,
  type DetalleRegistro,
} from '../../core/api/registros-modelos';
import { FechaHoraPipe, FechaPipe } from '../pipes/fecha.pipe';

/** Ficha de lectura de un registro (residente, docente y admin). */
@Component({
  selector: 'app-detalle-registro',
  imports: [FechaPipe, FechaHoraPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let r = registro();
    <dl class="datos datos-registro">
      <div>
        <dt>Registro Nº</dt>
        <dd>{{ r.numero }}</dd>
      </div>
      <div>
        <dt>Fecha de registro</dt>
        <dd>
          {{ r.fechaDesde | fecha }}
          @if (r.fechaHasta && r.fechaHasta !== r.fechaDesde) {
            al {{ r.fechaHasta | fecha }}
          }
        </dd>
      </div>
      <div>
        <dt>Estado</dt>
        <dd>
          <span class="estado" [class]="clase[r.estado]">{{ etiqueta[r.estado] }}</span>
        </dd>
      </div>
      @if (mostrarResidente()) {
        <div>
          <dt>Residente</dt>
          <dd>{{ r.residente.apellidos }}, {{ r.residente.nombres }}</dd>
        </div>
      }
      <div>
        <dt>Servicio</dt>
        <dd>{{ r.programaResponsable }}</dd>
      </div>
      @if (r.validadoPor) {
        <div>
          <dt>Validado por</dt>
          <dd>{{ r.validadoPor }} · {{ r.fechaValidacion | fechaHora }}</dd>
        </div>
      }
    </dl>

    <dl class="valores">
      @for (d of datos(); track d.campoId) {
        <div [class.vacio-dato]="d.valor === ''">
          <dt>{{ d.etiqueta }}</dt>
          <dd>{{ d.valor || '—' }}</dd>
        </div>
      }
    </dl>
  `,
  styles: `
    .datos-registro {
      margin-bottom: 1rem;
    }
    .valores {
      display: grid;
      gap: 0.25rem;
      margin: 0;
    }
    .valores div {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.4rem 0;
      border-bottom: 1px solid var(--borde);
    }
    .valores dt {
      font-weight: 600;
    }
    .valores dd {
      margin: 0;
      text-align: right;
      white-space: pre-line;
    }
    .vacio-dato {
      color: var(--texto-suave);
    }
  `,
})
export class DetalleRegistroVista {
  readonly registro = input.required<DetalleRegistro>();
  readonly mostrarResidente = input(true);

  protected readonly etiqueta = ETIQUETA_ESTADO;
  protected readonly clase = CLASE_ESTADO;
  protected readonly datos = computed(() => this.registro().datos);
}
