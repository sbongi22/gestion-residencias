import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AdminApi } from '../../../core/api/admin-api';
import { mensajeDeError, mensajeDeErrorBlob } from '../../../core/api/errores';
import { guardarArchivo, RegistrosApi } from '../../../core/api/registros-api';
import {
  CLASE_ESTADO,
  ETIQUETA_ESTADO,
  type DetalleRegistro,
  type EstadoRegistro,
} from '../../../core/api/registros-modelos';
import { DetalleRegistroVista } from '../../../shared/formulario-registro/detalle-registro';
import { FechaPipe } from '../../../shared/pipes/fecha.pipe';

const POR_PAGINA = 20;

/** Listados e impresión de registros (Docencia): filtros por servicio, residente, estado y período. */
@Component({
  selector: 'app-registros-listado',
  imports: [FormsModule, FechaPipe, DetalleRegistroVista],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Registros de procedimientos</h1>

    <div class="filtros filtros-listado">
      <input
        type="search"
        placeholder="Residente (DNI, apellido o nombre)"
        aria-label="Buscar residente"
        [ngModel]="buscar()"
        (ngModelChange)="filtrar(buscar, $event)"
      />
      <select
        aria-label="Servicio"
        [ngModel]="programaId()"
        (ngModelChange)="filtrar(programaId, $event)"
      >
        <option value="">Todos los servicios</option>
        @for (p of programas(); track p.id) {
          <option [value]="p.id">{{ p.nombre }}</option>
        }
      </select>
      <select aria-label="Estado" [ngModel]="estado()" (ngModelChange)="filtrar(estado, $event)">
        <option value="">Todos los estados</option>
        <option value="PENDIENTE">A validar por docente</option>
        <option value="VALIDADO">Validados</option>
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

    <div class="panel impresion">
      <strong>Imprimir los registros filtrados</strong>
      <div class="casillas">
        <label class="casilla">
          <input type="checkbox" [(ngModel)]="unoPorPagina" />
          Uno por página
        </label>
        <label class="casilla">
          <input type="checkbox" [(ngModel)]="incluirSensibles" />
          Incluir datos de pacientes
        </label>
      </div>
      @if (incluirSensibles()) {
        <p class="ayuda-campo">
          Son datos de salud (Ley 25.326): la impresión queda registrada en la auditoría.
        </p>
      }
      <div class="acciones">
        <button class="boton" (click)="exportar('pdf')" [disabled]="descargando() || total() === 0">
          PDF
        </button>
        <button
          class="boton-secundario"
          (click)="exportar('csv')"
          [disabled]="descargando() || total() === 0"
        >
          Excel (CSV, sin pacientes)
        </button>
      </div>
    </div>

    @if (error()) {
      <p class="mensaje-error" role="alert">{{ error() }}</p>
    }

    @if (pagina.hasValue()) {
      @let pg = pagina.value();
      @if (pg.registros.length === 0) {
        <p class="vacio panel">No hay registros con estos filtros.</p>
      } @else {
        <table class="tabla-responsive">
          <thead>
            <tr>
              <th>Residente</th>
              <th>Registro</th>
              <th>Estado</th>
              <th><span class="solo-lectores">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            @for (r of pg.registros; track r.id) {
              <tr>
                <td data-etiqueta="Residente">
                  {{ r.residente.apellidos }}, {{ r.residente.nombres }}
                  <div class="ayuda-campo">
                    DNI {{ r.residente.numeroDocumento }} · {{ r.programaResponsable }}
                  </div>
                </td>
                <td data-etiqueta="Registro">
                  Nº {{ r.numero }} · {{ r.fechaDesde | fecha }}
                  @if (r.fechaHasta) {
                    <div class="ayuda-campo">al {{ r.fechaHasta | fecha }}</div>
                  }
                </td>
                <td data-etiqueta="Estado">
                  <span class="estado" [class]="clase[r.estado]">{{ etiqueta[r.estado] }}</span>
                </td>
                <td data-etiqueta="Acciones">
                  <div class="acciones">
                    <button class="boton-secundario" (click)="abrir(r.id)">Ver</button>
                    <button class="boton-secundario" (click)="pdf(r.id)" [disabled]="descargando()">
                      PDF
                    </button>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
        <div class="paginacion">
          <span>{{ pg.total }} registros · página {{ pg.pagina }} de {{ paginas() }}</span>
          <div class="acciones">
            <button
              class="boton-secundario"
              (click)="irA(pg.pagina - 1)"
              [disabled]="pg.pagina <= 1"
            >
              Anterior
            </button>
            <button
              class="boton-secundario"
              (click)="irA(pg.pagina + 1)"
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

    <dialog #dialogoRef class="dialogo-registro">
      @if (detalle(); as d) {
        <h2>Registro Nº {{ d.numero }}</h2>
        <app-detalle-registro [registro]="d" />
        <div class="acciones">
          <button class="boton" (click)="pdf(d.id)" [disabled]="descargando()">
            Descargar PDF
          </button>
          <button class="boton-secundario" (click)="cerrarDialogo()">Cerrar</button>
        </div>
      } @else {
        <p class="texto-suave">Cargando…</p>
      }
    </dialog>
  `,
  styles: `
    .campo-fecha {
      display: grid;
      gap: 0.2rem;
      font-size: 0.85rem;
      color: var(--texto-suave);
    }
    .impresion {
      display: grid;
      gap: 0.5rem;
      margin-bottom: 1rem;
    }
    .dialogo-registro {
      width: min(100% - 1rem, 640px);
      max-height: calc(100dvh - 2rem);
    }
    .dialogo-registro .acciones {
      margin-top: 1rem;
    }
    @media (min-width: 768px) {
      .filtros-listado {
        grid-template-columns: 1fr 1fr;
        align-items: end;
      }
    }
    @media (min-width: 1100px) {
      .filtros-listado {
        grid-template-columns: 2fr 1.5fr 1fr 1fr 1fr;
      }
    }
  `,
})
export class RegistrosListado {
  private readonly api = inject(RegistrosApi);
  private readonly adminApi = inject(AdminApi);
  protected readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoRef');

  protected readonly etiqueta = ETIQUETA_ESTADO;

  protected cerrarDialogo(): void {
    this.dialogo().nativeElement.close();
  }
  protected readonly clase = CLASE_ESTADO;

  protected readonly buscar = signal('');
  protected readonly programaId = signal('');
  protected readonly estado = signal<EstadoRegistro | ''>('');
  protected readonly desde = signal('');
  protected readonly hasta = signal('');
  protected readonly numeroPagina = signal(1);
  protected readonly unoPorPagina = signal(false);
  protected readonly incluirSensibles = signal(false);
  protected readonly descargando = signal(false);
  protected readonly error = signal('');
  protected readonly detalle = signal<DetalleRegistro | null>(null);

  private readonly listaProgramas = rxResource({ stream: () => this.adminApi.programas() });
  protected readonly programas = computed(() =>
    this.listaProgramas.hasValue() ? this.listaProgramas.value().filter((p) => p.activo) : [],
  );

  private readonly filtros = computed(() => ({
    buscar: this.buscar().trim(),
    programaId: this.programaId(),
    estado: this.estado(),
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

  protected filtrar(campo: { set(v: never): void }, valor: string): void {
    campo.set(valor as never);
    this.numeroPagina.set(1);
  }

  protected irA(pagina: number): void {
    this.numeroPagina.set(pagina);
  }

  protected abrir(id: number): void {
    this.detalle.set(null);
    this.dialogo().nativeElement.showModal();
    this.api.detalleAdmin(id).subscribe({
      next: (d) => this.detalle.set(d),
      error: (e) => {
        this.dialogo().nativeElement.close();
        this.error.set(mensajeDeError(e));
      },
    });
  }

  protected pdf(id: number): void {
    this.descargar(this.api.pdf(id));
  }

  protected exportar(formato: 'pdf' | 'csv'): void {
    this.descargar(
      this.api.exportar({
        ...this.filtros(),
        formato,
        unoPorPagina: this.unoPorPagina(),
        incluirSensibles: formato === 'pdf' && this.incluirSensibles(),
      }),
    );
  }

  private descargar(pedido: ReturnType<RegistrosApi['pdf']>): void {
    this.descargando.set(true);
    this.error.set('');
    pedido.subscribe({
      next: (archivo) => {
        this.descargando.set(false);
        guardarArchivo(archivo);
      },
      error: async (e: unknown) => {
        this.descargando.set(false);
        this.error.set(await mensajeDeErrorBlob(e));
      },
    });
  }
}
