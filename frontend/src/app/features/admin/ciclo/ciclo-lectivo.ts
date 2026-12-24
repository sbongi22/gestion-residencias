import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { CicloApi } from '../../../core/api/ciclo-api';
import { mensajeDeError } from '../../../core/api/errores';
import { FechaPipe } from '../../../shared/pipes/fecha.pipe';

/**
 * Ciclo lectivo: Docencia carga las fechas del próximo ciclo (el MSAL puede moverlas) y ese día todos
 * pasan de año solos. El próximo JR se marca en el detalle del usuario.
 */
@Component({
  selector: 'app-ciclo-lectivo',
  imports: [RouterLink, FechaPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="encabezado-pagina">
      <h1>Ciclo lectivo</h1>
      <a class="boton-secundario" routerLink="/ciclo-lectivo/egresos">Egresar residentes</a>
    </div>

    @if (datos.hasValue()) {
      @let d = datos.value();
      @if (d.activo; as a) {
        <section class="panel ciclo-activo">
          <span class="etiqueta">Ciclo actual</span>
          <strong class="nombre">{{ a.nombre }}</strong>
          <span>{{ a.fechaInicio | fecha }} al {{ a.fechaFin | fecha }}</span>
          <span class="ayuda-campo"
            >{{ d.resumen.inscripcionesActivas }} residentes y fellows cursando</span
          >
        </section>
      } @else {
        <p class="aviso">No hay un ciclo lectivo activo.</p>
      }

      <section class="panel proximo">
        <h2>Próximo ciclo</h2>
        @if (d.proximo; as p) {
          <p>
            <strong>{{ p.nombre }}</strong> empieza el <strong>{{ p.fechaInicio | fecha }}</strong>:
            ese día todos pasan de año solos y se generan las fichas de privilegios del año.
          </p>
        } @else {
          <p class="aviso">
            Todavía no están cargadas las fechas del próximo ciclo: sin ellas nadie pasa de año.
          </p>
        }
        <ul class="reglas">
          <li>Los del último año siguen igual hasta que registres su egreso.</li>
          <li>El JR sigue como JR hasta que registres su egreso.</li>
          <li>
            <strong>{{ d.resumen.proximosJR }}</strong> marcados "Próximo JR" (se marca en el
            detalle del usuario): ese día pasan a jefe de residentes.
          </li>
        </ul>

        <div class="formulario">
          <div class="campo">
            <label for="nombre">Nombre</label>
            <input id="nombre" [value]="nombre()" (input)="nombre.set($any($event.target).value)" />
          </div>
          <div class="campo">
            <label for="inicio">Empieza</label>
            <input
              id="inicio"
              type="date"
              [value]="inicio()"
              (input)="inicio.set($any($event.target).value)"
            />
          </div>
          <div class="campo">
            <label for="fin">Termina</label>
            <input
              id="fin"
              type="date"
              [value]="fin()"
              (input)="fin.set($any($event.target).value)"
            />
          </div>
        </div>
        <p class="ayuda-campo">
          Por defecto va del 1° de septiembre al 31 de agosto. Si el Ministerio adelanta o atrasa el
          inicio, cambiá la fecha: el ciclo actual termina el día anterior.
        </p>
        @if (mensaje()) {
          <p class="exito" role="status">{{ mensaje() }}</p>
        }
        @if (error()) {
          <p class="mensaje-error" role="alert">{{ error() }}</p>
        }
        <button class="boton" (click)="guardar()" [disabled]="trabajando()">
          {{ d.proximo ? 'Guardar fechas' : 'Cargar el próximo ciclo' }}
        </button>
      </section>

      @if (d.historial.length > 0) {
        <h2>Ciclos anteriores</h2>
        <table class="tabla-responsive">
          <thead>
            <tr>
              <th>Ciclo</th>
              <th>Período</th>
            </tr>
          </thead>
          <tbody>
            @for (c of d.historial; track c.id) {
              <tr>
                <td data-etiqueta="Ciclo">{{ c.nombre }}</td>
                <td data-etiqueta="Período">
                  {{ c.fechaInicio | fecha }} al {{ c.fechaFin | fecha }}
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    } @else if (datos.error()) {
      <p class="mensaje-error">{{ errorCarga() }}</p>
    } @else {
      <p class="texto-suave">Cargando…</p>
    }
  `,
  styles: `
    h2 {
      margin-top: 0;
      font-size: 1.1rem;
    }
    .ciclo-activo {
      display: grid;
      gap: 0.15rem;
      margin-bottom: 1rem;
    }
    .etiqueta {
      font-size: 0.8rem;
      color: var(--texto-suave);
    }
    .nombre {
      font-size: 1.4rem;
    }
    .proximo {
      margin-bottom: 1.5rem;
    }
    .reglas {
      margin: 0 0 1rem;
      padding-left: 1.1rem;
    }
    .formulario {
      display: grid;
      gap: 0 1rem;
    }
    @media (min-width: 768px) {
      .formulario {
        grid-template-columns: 1fr 1fr 1fr;
      }
    }
  `,
})
export class CicloLectivo {
  private readonly api = inject(CicloApi);
  protected readonly datos = rxResource({ stream: () => this.api.ciclos() });
  protected readonly errorCarga = computed(() => mensajeDeError(this.datos.error()));
  protected readonly nombre = signal('');
  protected readonly inicio = signal('');
  protected readonly fin = signal('');
  protected readonly trabajando = signal(false);
  protected readonly mensaje = signal('');
  protected readonly error = signal('');

  constructor() {
    // El formulario arranca con el próximo ciclo cargado o, si no hay, con la sugerencia
    effect(() => {
      if (!this.datos.hasValue()) return;
      const d = this.datos.value();
      const base = d.proximo ?? d.sugerencia;
      if (!base) return;
      this.nombre.set(base.nombre);
      this.inicio.set(base.fechaInicio.slice(0, 10));
      this.fin.set(base.fechaFin.slice(0, 10));
    });
  }

  protected guardar(): void {
    this.trabajando.set(true);
    this.error.set('');
    this.mensaje.set('');
    this.api
      .guardarProximo({
        nombre: this.nombre().trim(),
        fechaInicio: this.inicio(),
        fechaFin: this.fin(),
      })
      .subscribe({
        next: (d) => {
          this.trabajando.set(false);
          this.datos.set(d);
          this.mensaje.set(
            d.proximo
              ? `Listo: el ciclo ${d.proximo.nombre} empieza el ${d.proximo.fechaInicio.slice(8, 10)}/${d.proximo.fechaInicio.slice(5, 7)}/${d.proximo.fechaInicio.slice(0, 4)}.`
              : `Empezó el ciclo ${d.activo?.nombre}: se pasó a todos de año.`,
          );
        },
        error: (e) => {
          this.trabajando.set(false);
          this.error.set(mensajeDeError(e));
        },
      });
  }
}
