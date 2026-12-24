import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import {
  CLASE_ESTADO_EVALUACION,
  type DetalleEvaluacion,
} from '../../core/api/evaluaciones-modelos';
import { FechaHoraPipe } from '../pipes/fecha.pipe';

/** Lectura de una evaluación (residente, docente y Docencia): solo la opción elegida de cada criterio. */
@Component({
  selector: 'app-vista-evaluacion',
  imports: [FechaHoraPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let e = evaluacion();
    <dl class="datos">
      <div>
        <dt>Residente</dt>
        <dd>{{ e.residente.apellidos }}, {{ e.residente.nombres }}</dd>
      </div>
      <div>
        <dt>Programa</dt>
        <dd>{{ e.programa }} · {{ e.anio }}</dd>
      </div>
      <div>
        <dt>Turno</dt>
        <dd>{{ e.turno.nombre }}</dd>
      </div>
      <div>
        <dt>Estado</dt>
        <dd>
          <span class="estado" [class]="clase[e.estado]">{{ e.etiquetaEstado }}</span>
        </dd>
      </div>
      @if (e.evaluador) {
        <div>
          <dt>Evaluador</dt>
          <dd>{{ e.evaluador }}</dd>
        </div>
      }
      @if (e.fechaEnvio) {
        <div>
          <dt>Enviada</dt>
          <dd>{{ e.fechaEnvio | fechaHora }}</dd>
        </div>
      }
      @if (e.fechaConformidad) {
        <div>
          <dt>Conformidad</dt>
          <dd>{{ e.fechaConformidad | fechaHora }}</dd>
        </div>
      }
    </dl>

    <ol class="criterios">
      @for (c of e.criterios; track c.id) {
        <li>
          <strong>{{ c.numero }}. {{ c.titulo }}</strong>
          @if (c.tipo === 'ESCALA') {
            <p class="descripcion">{{ c.descripcion }}</p>
            @if (c.opcionElegida; as o) {
              <p class="respuesta">
                <span class="letra">{{ o.letra }}</span> {{ o.descripcion }}
                <span class="puntos">({{ o.puntos }} {{ o.puntos === 1 ? 'pto.' : 'ptos.' }})</span>
              </p>
            } @else {
              <p class="respuesta texto-suave">Sin responder</p>
            }
          } @else {
            <p class="respuesta">
              {{
                c.realizado === null
                  ? 'Sin responder'
                  : c.realizado
                    ? 'Realizados'
                    : 'No realizados'
              }}
            </p>
          }
        </li>
      }
    </ol>

    <p class="total">
      Puntaje total: <strong>{{ e.puntajeTotal }}</strong> de {{ e.puntajeMaximo }}
    </p>

    <dl class="textos">
      <div>
        <dt>Fortalezas</dt>
        <dd>{{ e.fortalezas || '—' }}</dd>
      </div>
      <div>
        <dt>Debilidades</dt>
        <dd>{{ e.debilidades || '—' }}</dd>
      </div>
      <div>
        <dt>Plan de mejoras</dt>
        <dd>{{ e.planMejoras || '—' }}</dd>
      </div>
      @if (e.observacionResidente) {
        <div>
          <dt>Observaciones del residente</dt>
          <dd>{{ e.observacionResidente }}</dd>
        </div>
      }
    </dl>

    @if (mostrarReaperturas() && e.reaperturas.length > 0) {
      <div class="aviso">
        <strong>Reedición habilitada por Docencia:</strong>
        @for (r of e.reaperturas; track r.fecha) {
          <div>{{ r.fecha | fechaHora }} · {{ r.habilitadaPor }}: {{ r.motivo }}</div>
        }
      </div>
    }
  `,
  styles: `
    .criterios {
      margin: 1rem 0;
      padding: 0;
      list-style: none;
    }
    .criterios li {
      padding: 0.75rem 0;
      border-bottom: 1px solid var(--borde);
    }
    .descripcion {
      margin: 0.25rem 0;
      font-size: 0.85rem;
      color: var(--texto-suave);
    }
    .respuesta {
      margin: 0.25rem 0 0;
    }
    .letra {
      display: inline-grid;
      place-items: center;
      width: 1.5rem;
      height: 1.5rem;
      margin-right: 0.25rem;
      border-radius: 50%;
      background: var(--acento);
      color: #fff;
      font-size: 0.8rem;
      font-weight: 600;
    }
    .puntos {
      color: var(--texto-suave);
      white-space: nowrap;
    }
    .total {
      font-size: 1.1rem;
    }
    .textos dt {
      font-weight: 600;
    }
    .textos dd {
      margin: 0 0 0.75rem;
      white-space: pre-line;
    }
  `,
})
export class VistaEvaluacion {
  readonly evaluacion = input.required<DetalleEvaluacion>();
  readonly mostrarReaperturas = input(false);
  protected readonly clase = CLASE_ESTADO_EVALUACION;
}
