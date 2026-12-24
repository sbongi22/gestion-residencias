import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ActividadesApi } from '../../../core/api/actividades-api';
import { AdminApi } from '../../../core/api/admin-api';
import { mensajeDeError, mensajeDeErrorBlob } from '../../../core/api/errores';
import { guardarArchivo } from '../../../core/api/registros-api';
import { FechaPipe } from '../../../shared/pipes/fecha.pipe';

const POR_PAGINA = 20;

/** Docencia: actividades académicas de todos los residentes, con filtros y exportación a Excel. */
@Component({
  selector: 'app-listado-actividades',
  imports: [FormsModule, FechaPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="encabezado-pagina">
      <h1>Actividades académicas</h1>
      <div class="acciones">
        <a class="boton-secundario" routerLink="/listado-actividades/tipos">Tipos de actividad</a>
        <button
          class="boton-secundario"
          (click)="exportar()"
          [disabled]="descargando() || total() === 0"
        >
          Excel (CSV)
        </button>
      </div>
    </div>

    <div class="filtros filtros-listado">
      <input
        type="search"
        placeholder="Residente (DNI, apellido o nombre)"
        aria-label="Buscar residente"
        [ngModel]="busqueda()"
        (ngModelChange)="filtrar(busqueda, $event)"
      />
      <select
        aria-label="Programa"
        [ngModel]="programaId()"
        (ngModelChange)="filtrar(programaId, $event)"
      >
        <option value="">Todos los programas</option>
        @for (p of programas(); track p.id) {
          <option [value]="p.id">{{ p.nombre }}</option>
        }
      </select>
      <select
        aria-label="Tipo de actividad"
        [ngModel]="tipoActividadId()"
        (ngModelChange)="filtrar(tipoActividadId, $event)"
      >
        <option value="">Todos los tipos</option>
        @for (t of tipos(); track t.id) {
          <option [value]="t.id">{{ t.nombre }}</option>
        }
      </select>
      <label class="campo-fecha">
        <span>Desde</span>
        <input type="date" [ngModel]="desde()" (ngModelChange)="filtrar(desde, $event)" />
      </label>
      <label class="campo-fecha">
        <span>Hasta</span>
        <input type="date" [ngModel]="hasta()" (ngModelChange)="filtrar(hasta, $event)" />
      </label>
    </div>

    @if (error()) {
      <p class="mensaje-error" role="alert">{{ error() }}</p>
    }

    @if (pagina.hasValue()) {
      @let pg = pagina.value();
      @if (pg.filas.length === 0) {
        <p class="vacio panel">No hay actividades con estos filtros.</p>
      } @else {
        <table class="tabla-responsive">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Residente</th>
              <th>Actividad</th>
              <th>Asistencia</th>
            </tr>
          </thead>
          <tbody>
            @for (a of pg.filas; track a.id) {
              <tr>
                <td data-etiqueta="Fecha">{{ a.fechaEvento | fecha }}</td>
                <td data-etiqueta="Residente">
                  <div>
                    {{ a.residente.apellidos }}, {{ a.residente.nombres }}
                    <div class="ayuda-campo">
                      DNI {{ a.residente.numeroDocumento }} · {{ a.programa }}
                    </div>
                  </div>
                </td>
                <td data-etiqueta="Actividad">
                  <div>
                    <strong>{{ a.tipoActividad }}</strong>
                    @if (a.titulo) {
                      <div>{{ a.titulo }}</div>
                    }
                    @if (a.lugar) {
                      <div class="ayuda-campo">{{ a.lugar }}</div>
                    }
                  </div>
                </td>
                <td data-etiqueta="Asistencia">{{ a.tipoAsistencia }}</td>
              </tr>
            }
          </tbody>
        </table>
        <div class="paginacion">
          <span>{{ pg.total }} actividades · página {{ pg.pagina }} de {{ paginas() }}</span>
          <div class="acciones">
            <button
              class="boton-secundario"
              (click)="numeroPagina.set(pg.pagina - 1)"
              [disabled]="pg.pagina <= 1"
            >
              Anterior
            </button>
            <button
              class="boton-secundario"
              (click)="numeroPagina.set(pg.pagina + 1)"
              [disabled]="pg.pagina >= paginas()"
            >
              Siguiente
            </button>
          </div>
        </div>
      }
    } @else if (pagina.error()) {
      <p class="mensaje-error">{{ errorCarga() }}</p>
    } @else {
      <p class="texto-suave">Cargando…</p>
    }
  `,
  styles: `
    .campo-fecha {
      display: grid;
      gap: 0.2rem;
      font-size: 0.85rem;
      color: var(--texto-suave);
    }
    @media (min-width: 768px) {
      .filtros-listado {
        grid-template-columns: 1fr 1fr;
        align-items: end;
      }
    }
    @media (min-width: 1100px) {
      .filtros-listado {
        grid-template-columns: 2fr 1.5fr 1.5fr 1fr 1fr;
      }
    }
  `,
})
export class ListadoActividades {
  private readonly api = inject(ActividadesApi);
  private readonly adminApi = inject(AdminApi);

  protected readonly busqueda = signal('');
  protected readonly programaId = signal('');
  protected readonly tipoActividadId = signal('');
  protected readonly desde = signal('');
  protected readonly hasta = signal('');
  protected readonly numeroPagina = signal(1);
  protected readonly descargando = signal(false);
  protected readonly error = signal('');

  private readonly listaProgramas = rxResource({ stream: () => this.adminApi.programas() });
  protected readonly programas = computed(() =>
    this.listaProgramas.hasValue() ? this.listaProgramas.value().filter((p) => p.activo) : [],
  );
  private readonly catalogos = rxResource({ stream: () => this.api.catalogos() });
  protected readonly tipos = computed(() =>
    this.catalogos.hasValue() ? this.catalogos.value().tiposActividad : [],
  );

  private readonly filtros = computed(() => ({
    busqueda: this.busqueda().trim(),
    programaId: this.programaId(),
    tipoActividadId: this.tipoActividadId(),
    desde: this.desde(),
    hasta: this.hasta(),
  }));
  protected readonly pagina = rxResource({
    params: () => ({ ...this.filtros(), pagina: this.numeroPagina(), porPagina: POR_PAGINA }),
    stream: ({ params }) => this.api.listado(params),
  });
  protected readonly errorCarga = computed(() => mensajeDeError(this.pagina.error()));
  protected readonly total = computed(() =>
    this.pagina.hasValue() ? this.pagina.value().total : 0,
  );
  protected readonly paginas = computed(() => Math.max(1, Math.ceil(this.total() / POR_PAGINA)));

  protected filtrar(campo: { set(v: string): void }, valor: string): void {
    campo.set(valor);
    this.numeroPagina.set(1);
  }

  protected exportar(): void {
    this.descargando.set(true);
    this.error.set('');
    this.api.exportar(this.filtros()).subscribe({
      next: (a) => {
        this.descargando.set(false);
        guardarArchivo(a);
      },
      error: async (e: unknown) => {
        this.descargando.set(false);
        this.error.set(await mensajeDeErrorBlob(e));
      },
    });
  }
}
