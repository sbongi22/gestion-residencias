import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { mensajeDeError } from '../../../core/api/errores';
import { EvaluacionesApi } from '../../../core/api/evaluaciones-api';
import { CLASE_ESTADO_EVALUACION, type Turno } from '../../../core/api/evaluaciones-modelos';

/**
 * Listado del docente por turno. Los turnos no se cierran: arriba se ve cuántas
 * evaluaciones le faltan en total y por dónde empezar (de cada residente, la más vieja primero).
 */
@Component({
  selector: 'app-evaluaciones-turno',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'cerrarSiAfuera($event)',
    '(document:keydown.escape)': 'abierto.set(false)',
  },
  template: `
    <h1>Evaluaciones de desempeño</h1>

    @if (resumen.hasValue()) {
      @let r = resumen.value();
      @if (r.turnos.length === 0) {
        <p class="vacio panel">No tenés programas asignados con turnos de evaluación.</p>
      } @else {
        @if (r.totalPendientes === 0) {
          <p class="exito estado-carga" role="status">✓ Tenés todas las evaluaciones cargadas.</p>
        } @else {
          <p class="aviso estado-carga" role="status">
            Te
            {{
              r.totalPendientes === 1
                ? 'falta cargar 1 evaluación'
                : 'faltan cargar ' + r.totalPendientes + ' evaluaciones'
            }}.
            @if (r.turnoMasViejoPendiente; as viejo) {
              Se cargan de la más vieja a la más nueva: empezá por el
              <button type="button" class="enlace" (click)="elegir(viejo.id)">
                {{ viejo.nombre }}</button>.
            }
          </p>
        }

        <div class="campo selector-turno">
          <span class="etiqueta" id="etiqueta-turno">Turno</span>
          @let actual = turnoElegido();
          <button
            type="button"
            class="desplegable"
            aria-haspopup="listbox"
            aria-labelledby="etiqueta-turno"
            [attr.aria-expanded]="abierto()"
            (click)="abierto.set(!abierto())"
          >
            @if (actual) {
              <span>{{ actual.nombre }}</span>
              <span [class]="claseEstado(actual)">{{ estadoTurno(actual) }}</span>
            } @else {
              <span>Elegí un turno</span>
            }
            <span class="flecha" aria-hidden="true">▾</span>
          </button>
          @if (abierto()) {
            <ul class="opciones" role="listbox" aria-labelledby="etiqueta-turno">
              @for (t of r.turnos; track t.id) {
                <li role="option" [attr.aria-selected]="t.id === periodoId()">
                  <button
                    type="button"
                    [class.elegido]="t.id === periodoId()"
                    (click)="elegir(t.id)"
                  >
                    <span>{{ t.nombre }}</span>
                    <span [class]="claseEstado(t)">{{ estadoTurno(t) }}</span>
                  </button>
                </li>
              }
            </ul>
          }
        </div>
      }
    }

    @if (listado.hasValue()) {
      @let l = listado.value();
      @if (l.filas.length === 0) {
        <p class="vacio panel">No hay residentes a tu cargo en este turno.</p>
      } @else {
        <p class="texto-suave">
          @if (l.pendientes === 0) {
            Todas las evaluaciones de este turno están cargadas.
          } @else {
            {{
              l.pendientes === 1 ? 'Falta 1 evaluación' : 'Faltan ' + l.pendientes + ' evaluaciones'
            }}
            en este turno.
          }
        </p>
        <table class="tabla-responsive">
          <thead>
            <tr>
              <th>Nº de documento</th>
              <th>Apellido y nombre</th>
              <th>Puntaje</th>
              <th>Observación</th>
              <th>Estado</th>
              <th><span class="solo-lectores">Acción</span></th>
            </tr>
          </thead>
          <tbody>
            @for (f of l.filas; track f.inscripcionId) {
              <tr>
                <td data-etiqueta="Documento">{{ f.residente.numeroDocumento }}</td>
                <td data-etiqueta="Residente">
                  {{ f.residente.apellidos }}, {{ f.residente.nombres }}
                  <div class="ayuda-campo">{{ f.programa }} · en este turno: {{ f.anio }}</div>
                </td>
                <td data-etiqueta="Puntaje">{{ f.puntajeTotal ?? '—' }}</td>
                <td data-etiqueta="Observación">
                  <span
                    [class]="f.conformidad ? 'marca-ok' : 'marca-no'"
                    [attr.aria-label]="f.conformidad ? 'Con conformidad' : 'Sin conformidad'"
                    >{{ f.conformidad ? '✓' : '✗' }}</span
                  >
                </td>
                <td data-etiqueta="Estado">
                  <span class="estado" [class]="clase[f.estado]">{{ f.etiquetaEstado }}</span>
                  @if (f.bloqueadaPor) {
                    <div class="ayuda-campo">Primero cargá la del {{ f.bloqueadaPor }}</div>
                  }
                </td>
                <td data-etiqueta="Acción">
                  <a
                    [class]="f.puedeEditar ? 'boton' : 'boton-secundario'"
                    [routerLink]="['/evaluaciones', l.turno.id, f.inscripcionId]"
                  >
                    {{ f.puedeEditar ? (f.evaluacionId ? 'Editar' : 'Completar') : 'Ver' }}
                  </a>
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    } @else if (listado.error()) {
      <p class="mensaje-error">{{ error() }}</p>
    }
  `,
  styles: `
    .selector-turno {
      position: relative;
      max-width: 30rem;
    }
    .etiqueta {
      display: block;
      margin-bottom: 0.25rem;
      font-weight: 600;
    }
    .desplegable,
    .opciones button {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      width: 100%;
      min-height: var(--toque);
      padding: 0.5rem 0.75rem;
      border: none;
      background: var(--superficie);
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .desplegable {
      border: 1px solid var(--borde);
      border-radius: var(--radio);
    }
    .flecha {
      margin-left: auto;
    }
    .opciones {
      position: absolute;
      z-index: 10;
      top: 100%;
      left: 0;
      right: 0;
      max-height: 20rem;
      overflow-y: auto;
      margin: 0.25rem 0 0;
      padding: 0;
      list-style: none;
      border: 1px solid var(--borde);
      border-radius: var(--radio);
      background: var(--superficie);
      box-shadow: 0 4px 12px rgb(0 0 0 / 0.12);
    }
    .opciones button:hover,
    .opciones button.elegido {
      background: var(--acento-suave);
    }
    .completo,
    .falta {
      font-size: 0.85rem;
      font-weight: 600;
      white-space: nowrap;
    }
    .completo {
      color: var(--exito);
    }
    .falta {
      color: var(--peligro);
    }
    .estado-carga {
      margin-bottom: 1rem;
    }
    .enlace {
      padding: 0;
      border: none;
      background: none;
      color: var(--acento);
      font: inherit;
      font-weight: 600;
      text-decoration: underline;
      cursor: pointer;
    }
    .marca-ok {
      color: var(--exito, #1e7d3a);
      font-weight: 700;
    }
    .marca-no {
      color: var(--texto-suave);
    }
  `,
})
export class EvaluacionesTurno {
  private readonly api = inject(EvaluacionesApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly clase = CLASE_ESTADO_EVALUACION;
  protected readonly resumen = rxResource({ stream: () => this.api.turnosDocente() });
  /** Turno elegido (queda en la dirección para volver desde el formulario). */
  protected readonly periodoId = signal<number | null>(
    Number(this.route.snapshot.queryParamMap.get('turno')) || null,
  );

  protected readonly listado = rxResource({
    params: () => this.periodoId() ?? undefined,
    stream: ({ params }) => this.api.listadoTurno(params),
  });
  protected readonly error = computed(() => mensajeDeError(this.listado.error()));
  protected readonly abierto = signal(false);
  protected readonly turnoElegido = computed(() =>
    this.resumen.hasValue()
      ? this.resumen.value().turnos.find((t) => t.id === this.periodoId())
      : undefined,
  );
  private readonly host = inject(ElementRef<HTMLElement>);

  constructor() {
    // Por defecto: el turno más viejo con algo pendiente; si está todo cargado, el más nuevo
    effect(() => {
      if (this.periodoId() !== null || !this.resumen.hasValue()) return;
      const r = this.resumen.value();
      const inicial = r.turnoMasViejoPendiente ?? r.turnos[0];
      if (inicial) this.periodoId.set(inicial.id);
    });
  }

  protected estadoTurno(t: Turno): string {
    const p = t.pendientes ?? 0;
    return p === 0 ? 'completo' : p === 1 ? 'falta 1' : `faltan ${p}`;
  }

  protected claseEstado(t: Turno): string {
    return (t.pendientes ?? 0) === 0 ? 'completo' : 'falta';
  }

  /** Cierra el desplegable con Escape o al hacer clic afuera. */
  protected cerrarSiAfuera(e: Event): void {
    if (!this.host.nativeElement.querySelector('.selector-turno')?.contains(e.target as Node)) {
      this.abierto.set(false);
    }
  }

  protected elegir(id: number): void {
    this.abierto.set(false);
    this.periodoId.set(id);
    void this.router.navigate([], { queryParams: { turno: id }, replaceUrl: true });
  }
}
