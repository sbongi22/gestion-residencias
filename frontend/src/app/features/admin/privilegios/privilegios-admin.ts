import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { mensajeDeError, mensajeDeErrorBlob } from '../../../core/api/errores';
import { type FilaPanelAdmin, PrivilegiosApi } from '../../../core/api/privilegios-api';
import { guardarArchivo } from '../../../core/api/registros-api';
import { FechaPipe } from '../../../shared/pipes/fecha.pipe';

type Filtro = 'TODOS' | 'A_VALIDAR' | 'SIN_MATRIZ' | 'FICHAS_PENDIENTES';

const FILTROS: { valor: Filtro; texto: string }[] = [
  { valor: 'TODOS', texto: 'Todos' },
  { valor: 'A_VALIDAR', texto: 'Falta validar' },
  { valor: 'SIN_MATRIZ', texto: 'Sin matriz' },
  { valor: 'FICHAS_PENDIENTES', texto: 'Fichas sin firmar' },
];

/** Docencia: matriz de cada programa (no depende del ciclo) y fichas de sus residentes en un ciclo. */
@Component({
  selector: 'app-privilegios-admin',
  imports: [RouterLink, FechaPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Privilegios</h1>

    @if (panel.hasValue()) {
      @let p = panel.value();
      <div class="filtros-panel">
        <label class="campo-ciclo">
          <span>Fichas del ciclo</span>
          <select (change)="cicloId.set(+$any($event.target).value)">
            @for (c of p.ciclos; track c.id) {
              @if (c.estado !== 'EN_PREPARACION') {
                <option [value]="c.id" [selected]="c.id === p.ciclo?.id">
                  {{ c.nombre }}{{ c.estado === 'ACTIVO' ? ' (activo)' : '' }}
                </option>
              }
            }
          </select>
        </label>
        <input
          type="search"
          placeholder="Buscar programa"
          aria-label="Buscar programa"
          [value]="busqueda()"
          (input)="busqueda.set($any($event.target).value)"
        />
      </div>
      <div class="chips" role="group" aria-label="Filtrar">
        @for (f of filtros; track f.valor) {
          <button
            type="button"
            class="chip"
            [class.activo]="filtro() === f.valor"
            [attr.aria-pressed]="filtro() === f.valor"
            (click)="filtro.set(f.valor)"
          >
            {{ f.texto }} ({{ contar(p.programas, f.valor) }})
          </button>
        }
      </div>

      @if (error()) {
        <p class="mensaje-error" role="alert">{{ error() }}</p>
      }

      <table class="tabla-responsive">
        <thead>
          <tr>
            <th>Programa</th>
            <th>Matriz</th>
            <th>Fichas</th>
            <th><span class="solo-lectores">Acciones</span></th>
          </tr>
        </thead>
        <tbody>
          @for (f of filas(); track f.programa.id) {
            <tr>
              <td data-etiqueta="Programa">{{ f.programa.nombre }}</td>
              <td data-etiqueta="Matriz">
                @if (f.matriz; as m) {
                  <div>
                    @if (m.estado === 'VALIDADA') {
                      <span class="estado estado-ok">Validada</span>
                      <div class="ayuda-campo">
                        v{{ m.version }}{{ m.validadaPor ? ' · ' + m.validadaPor : '' }} ·
                        {{ m.fechaValidacion | fecha }}
                      </div>
                    } @else {
                      <span class="estado estado-pendiente">Falta validar</span>
                      <div class="ayuda-campo">v{{ m.version }} en borrador</div>
                    }
                  </div>
                } @else {
                  <span class="estado estado-inactivo">Sin matriz</span>
                }
              </td>
              <td data-etiqueta="Fichas">
                @if (f.fichasFirmadas + f.fichasPendientes > 0) {
                  {{ f.fichasFirmadas }} firmadas
                  @if (f.fichasPendientes) {
                    · <strong>{{ f.fichasPendientes }} sin firmar</strong>
                  }
                } @else {
                  —
                }
              </td>
              <td data-etiqueta="Acciones">
                <div class="acciones">
                  @if (f.matriz; as m) {
                    <a class="boton-secundario" [routerLink]="['/privilegios/matrices', m.id]">
                      {{ m.estado === 'BORRADOR' ? 'Editar' : 'Ver' }}
                    </a>
                    @if (f.fichasFirmadas + f.fichasPendientes > 0) {
                      <a
                        class="boton-secundario"
                        [routerLink]="['/privilegios/programas', f.programa.id, 'fichas']"
                        [queryParams]="{ ciclo: p.ciclo?.id }"
                        >Fichas</a
                      >
                    }
                    <button class="boton-secundario" (click)="pdf(m.id)" [disabled]="trabajando()">
                      PDF
                    </button>
                  } @else {
                    <button
                      class="boton-secundario"
                      (click)="crear(f.programa.id)"
                      [disabled]="trabajando()"
                    >
                      Cargar matriz
                    </button>
                  }
                </div>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="4" class="vacio">No hay programas con este filtro.</td>
            </tr>
          }
        </tbody>
      </table>
    } @else if (panel.error()) {
      <p class="mensaje-error">{{ errorCarga() }}</p>
    } @else {
      <p class="texto-suave">Cargando…</p>
    }
  `,
  styles: `
    .filtros-panel {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      gap: 0.75rem;
      margin-bottom: 0.75rem;
    }
    .filtros-panel input {
      flex: 1 1 14rem;
    }
    .campo-ciclo {
      display: grid;
      gap: 0.2rem;
      font-size: 0.85rem;
      color: var(--texto-suave);
    }
  `,
})
export class PrivilegiosAdmin {
  private readonly api = inject(PrivilegiosApi);
  private readonly router = inject(Router);

  protected readonly filtros = FILTROS;
  protected readonly cicloId = signal<number | undefined>(undefined);
  protected readonly filtro = signal<Filtro>('TODOS');
  protected readonly busqueda = signal('');
  protected readonly trabajando = signal(false);
  protected readonly error = signal('');

  protected readonly panel = rxResource({
    params: () => ({ cicloId: this.cicloId() }),
    stream: ({ params }) => this.api.panelAdmin(params.cicloId),
  });
  protected readonly errorCarga = computed(() => mensajeDeError(this.panel.error()));
  protected readonly filas = computed(() => {
    if (!this.panel.hasValue()) return [];
    const texto = normalizar(this.busqueda());
    return this.panel
      .value()
      .programas.filter((f) => cumple(f, this.filtro()))
      .filter((f) => !texto || normalizar(f.programa.nombre).includes(texto));
  });

  protected contar(filas: FilaPanelAdmin[], filtro: Filtro): number {
    return filas.filter((f) => cumple(f, filtro)).length;
  }

  protected crear(programaId: number): void {
    this.trabajando.set(true);
    this.error.set('');
    this.api.crearMatriz(programaId).subscribe({
      next: (m) => void this.router.navigate(['/privilegios/matrices', m.id]),
      error: (e) => {
        this.trabajando.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }

  protected pdf(id: number): void {
    this.trabajando.set(true);
    this.api.pdfMatriz(id).subscribe({
      next: (a) => {
        this.trabajando.set(false);
        guardarArchivo(a);
      },
      error: async (e: unknown) => {
        this.trabajando.set(false);
        this.error.set(await mensajeDeErrorBlob(e));
      },
    });
  }
}

function cumple(f: FilaPanelAdmin, filtro: Filtro): boolean {
  if (filtro === 'A_VALIDAR') return f.matriz?.estado === 'BORRADOR';
  if (filtro === 'SIN_MATRIZ') return !f.matriz;
  if (filtro === 'FICHAS_PENDIENTES') return f.fichasPendientes > 0;
  return true;
}

function normalizar(t: string): string {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}
