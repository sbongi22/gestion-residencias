import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { of } from 'rxjs';
import { ConstanciasApi } from '../../../core/api/constancias-api';
import { mensajeDeError, mensajeDeErrorBlob } from '../../../core/api/errores';
import { guardarArchivo } from '../../../core/api/registros-api';
import { FechaPipe } from '../../../shared/pipes/fecha.pipe';

const POR_PAGINA = 20;

/** Docencia: emite la constancia de cualquier residente y consulta todas las emitidas. */
@Component({
  selector: 'app-constancias-admin',
  imports: [FormsModule, FechaPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="encabezado-pagina">
      <h1>Constancias</h1>
      <a class="boton-secundario" routerLink="/constancias/configuracion">Configurar constancia</a>
    </div>

    <section class="panel emitir">
      <h2>Emitir una constancia</h2>
      <form class="fila" (ngSubmit)="buscar()">
        <input
          type="search"
          name="busqueda"
          placeholder="DNI, apellido o nombre del residente"
          aria-label="Buscar residente"
          [(ngModel)]="texto"
        />
        <button class="boton-secundario" type="submit">Buscar</button>
      </form>
      @if (encontrados.hasValue() && termino()) {
        @let lista = encontrados.value();
        @if (lista.length === 0) {
          <p class="texto-suave">No se encontraron residentes con "{{ termino() }}".</p>
        } @else {
          <ul class="resultados">
            @for (i of lista; track i.inscripcionId) {
              <li>
                <div>
                  <strong>{{ i.residente.apellidos }}, {{ i.residente.nombres }}</strong>
                  <div class="ayuda-campo">
                    DNI {{ i.residente.numeroDocumento }} · {{ i.etiqueta }}
                  </div>
                </div>
                @if (i.puedeEmitir) {
                  <button class="boton" (click)="emitir(i.inscripcionId)" [disabled]="trabajando()">
                    Emitir y descargar
                  </button>
                } @else {
                  <span class="estado estado-inactivo">Baja</span>
                }
              </li>
            }
          </ul>
        }
      } @else if (encontrados.error()) {
        <p class="mensaje-error">{{ errorBusqueda() }}</p>
      }
    </section>

    @if (mensaje()) {
      <p class="exito" role="status">{{ mensaje() }}</p>
    }
    @if (error()) {
      <p class="mensaje-error" role="alert">{{ error() }}</p>
    }

    <h2>Constancias emitidas</h2>
    <input
      class="filtro-historial"
      type="search"
      placeholder="Filtrar por residente"
      aria-label="Filtrar constancias por residente"
      [ngModel]="filtro()"
      (ngModelChange)="filtro.set($event); pagina.set(1)"
    />
    @if (historial.hasValue()) {
      @let h = historial.value();
      @if (h.filas.length === 0) {
        <p class="vacio panel">No hay constancias.</p>
      } @else {
        <table class="tabla-responsive">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Residente</th>
              <th>Programa</th>
              <th>Pedida por</th>
              <th><span class="solo-lectores">Acción</span></th>
            </tr>
          </thead>
          <tbody>
            @for (c of h.filas; track c.id) {
              <tr>
                <td data-etiqueta="Fecha">{{ c.fechaEmision | fecha }}</td>
                <td data-etiqueta="Residente">
                  <div>
                    {{ c.residente.apellidos }}, {{ c.residente.nombres }}
                    <div class="ayuda-campo">
                      DNI {{ c.residente.numeroDocumento }} · Nº {{ c.numero }}
                    </div>
                  </div>
                </td>
                <td data-etiqueta="Programa">{{ c.programa }}</td>
                <td data-etiqueta="Pedida por">
                  {{ c.emitidaPorElResidente ? 'El residente' : c.emitidaPor }}
                </td>
                <td data-etiqueta="Acción">
                  <button
                    class="boton-secundario"
                    (click)="descargar(c.id)"
                    [disabled]="trabajando()"
                  >
                    PDF
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </table>
        <div class="paginacion">
          <span>{{ h.total }} constancias · página {{ h.pagina }} de {{ paginas() }}</span>
          <div class="acciones">
            <button
              class="boton-secundario"
              (click)="pagina.set(h.pagina - 1)"
              [disabled]="h.pagina <= 1"
            >
              Anterior
            </button>
            <button
              class="boton-secundario"
              (click)="pagina.set(h.pagina + 1)"
              [disabled]="h.pagina >= paginas()"
            >
              Siguiente
            </button>
          </div>
        </div>
      }
    } @else if (historial.error()) {
      <p class="mensaje-error">{{ errorHistorial() }}</p>
    }
  `,
  styles: `
    h2 {
      font-size: 1.1rem;
    }
    .emitir {
      margin-bottom: 1.5rem;
    }
    .emitir h2 {
      margin-top: 0;
    }
    .fila {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .fila input {
      flex: 1 1 16rem;
    }
    .resultados {
      margin: 0.75rem 0 0;
      padding: 0;
      list-style: none;
    }
    .resultados li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      padding: 0.6rem 0;
      border-top: 1px solid var(--borde);
    }
    .filtro-historial {
      width: 100%;
      max-width: 24rem;
      margin-bottom: 0.75rem;
    }
  `,
})
export class ConstanciasAdmin {
  private readonly api = inject(ConstanciasApi);

  /** Desde el detalle del usuario se llega con ?dni= para emitir directo. */
  protected texto = inject(ActivatedRoute).snapshot.queryParamMap.get('dni') ?? '';
  protected readonly termino = signal(this.texto.trim());
  protected readonly filtro = signal('');
  protected readonly pagina = signal(1);
  protected readonly trabajando = signal(false);
  protected readonly mensaje = signal('');
  protected readonly error = signal('');

  protected readonly encontrados = rxResource({
    params: () => this.termino(),
    stream: ({ params }) => (params.length >= 2 ? this.api.buscarInscripciones(params) : of([])),
  });
  protected readonly errorBusqueda = computed(() => mensajeDeError(this.encontrados.error()));

  protected readonly historial = rxResource({
    params: () => ({ filtro: this.filtro().trim(), pagina: this.pagina() }),
    stream: ({ params }) => this.api.historial(params.filtro, params.pagina, POR_PAGINA),
  });
  protected readonly errorHistorial = computed(() => mensajeDeError(this.historial.error()));
  protected readonly paginas = computed(() =>
    this.historial.hasValue()
      ? Math.max(1, Math.ceil(this.historial.value().total / POR_PAGINA))
      : 1,
  );

  protected buscar(): void {
    const t = this.texto.trim();
    this.error.set(t.length < 2 ? 'Escribí al menos 2 caracteres para buscar.' : '');
    this.termino.set(t);
  }

  protected emitir(inscripcionId: number): void {
    this.trabajando.set(true);
    this.error.set('');
    this.mensaje.set('');
    this.api.emitir(inscripcionId).subscribe({
      next: (c) => {
        this.mensaje.set(`Constancia Nº ${c.numero} emitida.`);
        this.historial.reload();
        this.descargar(c.id);
      },
      error: (e) => {
        this.trabajando.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }

  protected descargar(id: number): void {
    this.trabajando.set(true);
    this.api.pdfAdmin(id).subscribe({
      next: (archivo) => {
        this.trabajando.set(false);
        guardarArchivo(archivo);
      },
      error: async (e: unknown) => {
        this.trabajando.set(false);
        this.error.set(await mensajeDeErrorBlob(e));
      },
    });
  }
}
