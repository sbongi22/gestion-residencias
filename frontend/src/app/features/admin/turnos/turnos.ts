import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { mensajeDeError } from '../../../core/api/errores';
import { EvaluacionesApi } from '../../../core/api/evaluaciones-api';
import type { Criterio } from '../../../core/api/evaluaciones-modelos';
import { FechaPipe } from '../../../shared/pipes/fecha.pipe';

/**
 * Turnos de evaluación: son fijos (residencias en febrero, mayo, agosto y noviembre; fellowships en
 * febrero y julio). Docencia los abre de a uno, desde el día 1 de su mes, y no se cierran.
 */
@Component({
  selector: 'app-turnos',
  imports: [FechaPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Turnos de evaluación</h1>
    <p class="texto-suave">
      Los turnos son fijos: residencias en febrero, mayo, agosto y noviembre; fellowships en febrero
      y julio. Docencia abre cada uno desde el día 1 de su mes y queda abierto siempre, para que los
      docentes puedan cargar lo que adeudan (de la evaluación más vieja a la más nueva).
    </p>

    <div class="agregar panel">
      <label for="disponible">Abrir un turno</label>
      @if (disponibles.hasValue()) {
        @if (disponibles.value().length === 0) {
          <p class="texto-suave">
            No hay turnos para abrir: los próximos se pueden abrir desde el día 1 de su mes.
          </p>
        } @else {
          <div class="fila">
            <select id="disponible" (change)="elegido.set(+$any($event.target).value)">
              @for (d of disponibles.value(); track d.nombre; let i = $index) {
                <option [value]="i" [selected]="i === elegido()">{{ d.nombre }}</option>
              }
            </select>
            <button class="boton" (click)="abrir()" [disabled]="guardando()">Abrir turno</button>
          </div>
        }
      }
    </div>

    @if (mensaje()) {
      <p class="exito" role="status">{{ mensaje() }}</p>
    }
    @if (error()) {
      <p class="mensaje-error" role="alert">{{ error() }}</p>
    }

    @if (turnos.hasValue()) {
      <table class="tabla-responsive">
        <thead>
          <tr>
            <th>Turno</th>
            <th>Abierto el</th>
            <th>Evaluaciones</th>
          </tr>
        </thead>
        <tbody>
          @for (t of turnos.value(); track t.id) {
            <tr>
              <td data-etiqueta="Turno">{{ t.nombre }}</td>
              <td data-etiqueta="Abierto el">{{ t.creadoEn ?? t.fechaInicio | fecha }}</td>
              <td data-etiqueta="Evaluaciones">{{ t.cantidadEvaluaciones }}</td>
            </tr>
          }
        </tbody>
      </table>
    }

    @if (plantillas.hasValue() && plantillas.value().length > 0) {
      @let p = plantillas.value()[0];
      <section class="seccion">
        <h2>Plantilla de evaluación</h2>
        <p class="texto-suave">
          {{ p.nombre }} · versión {{ p.version }} · {{ p.cantidadEvaluaciones }} evaluaciones. Si
          el formulario cambia se carga una versión nueva; las evaluaciones anteriores conservan la
          suya.
        </p>
        <button class="boton-secundario" (click)="verPlantilla(p.id)">
          {{ criterios() ? 'Ocultar criterios' : 'Ver criterios' }}
        </button>
        @if (criterios(); as cs) {
          <ol class="criterios panel">
            @for (c of cs; track c.id) {
              <li>
                <strong>{{ c.numero }}. {{ c.titulo }}</strong>
                @if (c.descripcion) {
                  <p class="texto-suave">{{ c.descripcion }}</p>
                }
                @if (c.tipo === 'ESCALA') {
                  <ul>
                    @for (o of c.opciones; track o.id) {
                      <li>{{ o.letra }}) {{ o.descripcion }} ({{ o.puntos }})</li>
                    }
                  </ul>
                } @else {
                  <p>Realizados / No realizados (no suma puntos)</p>
                }
              </li>
            }
          </ol>
        }
      </section>
    }
  `,
  styles: `
    .agregar {
      display: grid;
      gap: 0.4rem;
      margin-bottom: 1rem;
    }
    .fila {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .fila select {
      flex: 1 1 16rem;
    }
    .criterios {
      margin-top: 1rem;
      padding-left: 2rem;
    }
    .criterios > li {
      margin-bottom: 0.75rem;
    }
  `,
})
export class Turnos {
  private readonly api = inject(EvaluacionesApi);

  protected readonly turnos = rxResource({ stream: () => this.api.turnos() });
  protected readonly plantillas = rxResource({ stream: () => this.api.plantillas() });
  protected readonly criterios = signal<Criterio[] | null>(null);
  protected readonly mensaje = signal('');
  protected readonly error = signal('');
  protected readonly guardando = signal(false);

  protected readonly disponibles = rxResource({ stream: () => this.api.turnosDisponibles() });
  protected readonly elegido = signal(0);

  protected abrir(): void {
    const t = this.disponibles.value()?.[this.elegido()];
    if (!t) return;
    this.guardando.set(true);
    this.error.set('');
    this.mensaje.set('');
    this.api.abrirTurno(t).subscribe({
      next: (abierto) => {
        this.guardando.set(false);
        this.mensaje.set(`Se abrió el ${abierto.nombre}.`);
        this.elegido.set(0);
        this.turnos.reload();
        this.disponibles.reload();
      },
      error: (e) => {
        this.guardando.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }

  protected verPlantilla(id: number): void {
    if (this.criterios()) {
      this.criterios.set(null);
      return;
    }
    this.api.plantilla(id).subscribe((p) => this.criterios.set(p.criterios));
  }
}
