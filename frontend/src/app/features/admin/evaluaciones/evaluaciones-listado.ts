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
import { EvaluacionesApi } from '../../../core/api/evaluaciones-api';
import {
  CLASE_ESTADO_EVALUACION,
  type DetalleEvaluacion,
  type EstadoEvaluacion,
} from '../../../core/api/evaluaciones-modelos';
import { guardarArchivo, type Archivo } from '../../../core/api/registros-api';
import { VistaEvaluacion } from '../../../shared/evaluacion/vista-evaluacion';
import { FechaHoraPipe } from '../../../shared/pipes/fecha.pipe';
import type { Observable } from 'rxjs';

const POR_PAGINA = 20;

/** Docencia: evaluaciones con filtros por turno, servicio y estado; detalle, reedición e impresión. */
@Component({
  selector: 'app-evaluaciones-listado',
  imports: [FormsModule, VistaEvaluacion, FechaHoraPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Evaluaciones de desempeño</h1>

    <div class="filtros filtros-evaluaciones">
      <input
        type="search"
        placeholder="Residente (DNI, apellido o nombre)"
        aria-label="Buscar residente"
        [ngModel]="buscar()"
        (ngModelChange)="filtrar(buscar, $event)"
      />
      <select
        aria-label="Turno"
        [ngModel]="periodoId()"
        (ngModelChange)="filtrar(periodoId, $event)"
      >
        <option value="">Todos los turnos</option>
        @for (t of turnos(); track t.id) {
          <option [value]="t.id">{{ t.nombre }}</option>
        }
      </select>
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
        <option value="NO_CARGADA">No cargada</option>
        <option value="DOCENTE_CARGO_EVALUACION">Docente cargó evaluación</option>
        <option value="EVALUACION_CERRADA">Evaluación cerrada</option>
      </select>
      <select
        aria-label="Impresión"
        [ngModel]="impresion()"
        (ngModelChange)="filtrar(impresion, $event)"
      >
        <option value="">Impresión: todas</option>
        <option value="NO">Sin imprimir</option>
        <option value="SI">Impresas</option>
      </select>
    </div>

    <div class="acciones barra">
      <button
        class="boton-secundario"
        (click)="imprimir()"
        [disabled]="descargando() || total() === 0"
      >
        {{
          impresion() === 'NO'
            ? 'Imprimir las que faltan (' + total() + ')'
            : 'Imprimir las filtradas (PDF)'
        }}
      </button>
      <span class="ayuda-campo">
        Las cerradas que imprime Docencia quedan marcadas como impresas (las que baja el residente,
        no).
      </span>
    </div>

    @if (mensaje()) {
      <p class="exito" role="status">{{ mensaje() }}</p>
    }
    @if (error()) {
      <p class="mensaje-error" role="alert">{{ error() }}</p>
    }

    @if (pagina.hasValue()) {
      @let pg = pagina.value();
      @if (pg.evaluaciones.length === 0) {
        <p class="vacio panel">No hay evaluaciones con estos filtros.</p>
      } @else {
        <table class="tabla-responsive">
          <thead>
            <tr>
              <th>Residente</th>
              <th>Turno</th>
              <th>Puntaje</th>
              <th>Estado</th>
              <th>Impresa</th>
              <th><span class="solo-lectores">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            @for (e of pg.evaluaciones; track e.id) {
              <tr>
                <td data-etiqueta="Residente">
                  {{ e.residente.apellidos }}, {{ e.residente.nombres }}
                  <div class="ayuda-campo">
                    DNI {{ e.residente.numeroDocumento }} · {{ e.programaResponsable }} ·
                    {{ e.anio }}
                  </div>
                </td>
                <td data-etiqueta="Turno">{{ e.turno.nombre }}</td>
                <td data-etiqueta="Puntaje">{{ e.puntajeTotal ?? '—' }}</td>
                <td data-etiqueta="Estado">
                  <span class="estado" [class]="clase[e.estado]">{{ e.etiquetaEstado }}</span>
                </td>
                <td data-etiqueta="Impresa">
                  @if (e.fechaImpresion) {
                    <div>
                      {{ e.fechaImpresion | fechaHora }}
                      <button
                        type="button"
                        class="desmarcar"
                        [disabled]="trabajando()"
                        (click)="desmarcar(e.id)"
                      >
                        Desmarcar
                      </button>
                    </div>
                  } @else if (e.estado === 'EVALUACION_CERRADA') {
                    <span class="estado estado-pendiente">Sin imprimir</span>
                  } @else {
                    <span class="texto-suave">—</span>
                  }
                </td>
                <td data-etiqueta="Acciones">
                  <div class="acciones">
                    <button class="boton-secundario" (click)="abrir(e.id)">Ver</button>
                    @if (e.estado !== 'NO_CARGADA') {
                      <button
                        class="boton-secundario"
                        (click)="pdf(e.id)"
                        [disabled]="descargando()"
                      >
                        PDF
                      </button>
                    }
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
        <div class="paginacion">
          <span>{{ pg.total }} evaluaciones · página {{ pg.pagina }} de {{ paginas() }}</span>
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

    <dialog #dialogoRef class="dialogo-evaluacion">
      @if (detalle(); as d) {
        <h2>Evaluación Nº {{ d.numero }}</h2>
        <app-vista-evaluacion [evaluacion]="d" [mostrarReaperturas]="true" />

        @if (d.estado === 'DOCENTE_CARGO_EVALUACION') {
          <div class="reedicion panel">
            <strong>Habilitar reedición</strong>
            <p class="ayuda-campo">
              La evaluación vuelve a "No cargada" para que el docente la corrija. Queda registrado
              en la auditoría. No se puede si el residente ya dio su conformidad.
            </p>
            <label for="motivo">Motivo *</label>
            <textarea
              id="motivo"
              rows="2"
              maxlength="1000"
              [value]="motivo()"
              (input)="motivo.set($any($event.target).value)"
            ></textarea>
            <button class="boton-secundario" (click)="reabrir(d)" [disabled]="trabajando()">
              Habilitar reedición
            </button>
          </div>
        }
        @if (errorDialogo()) {
          <p class="mensaje-error" role="alert">{{ errorDialogo() }}</p>
        }
        <div class="acciones pie-dialogo">
          @if (d.estado !== 'NO_CARGADA') {
            <button class="boton" (click)="pdf(d.id)" [disabled]="descargando()">
              Descargar PDF
            </button>
          }
          <button class="boton-secundario" (click)="cerrar()">Cerrar</button>
        </div>
      } @else {
        <p class="texto-suave">Cargando…</p>
      }
    </dialog>
  `,
  styles: `
    .barra {
      margin-bottom: 1rem;
    }
    .dialogo-evaluacion {
      width: min(100% - 1rem, 720px);
      max-height: calc(100dvh - 2rem);
    }
    .reedicion {
      display: grid;
      gap: 0.4rem;
      margin-top: 1rem;
    }
    .reedicion textarea {
      width: 100%;
    }
    .pie-dialogo {
      margin-top: 1rem;
    }
    .barra {
      align-items: center;
    }
    .desmarcar {
      min-height: auto;
      margin-left: 0.4rem;
      padding: 0;
      border: 0;
      background: none;
      color: var(--acento);
      font: inherit;
      font-size: 0.85rem;
      text-decoration: underline;
      cursor: pointer;
    }
    @media (min-width: 1100px) {
      .filtros-evaluaciones {
        grid-template-columns: 1.6fr 1.5fr 1.5fr 1.3fr 1.2fr;
      }
    }
  `,
})
export class EvaluacionesListado {
  private readonly api = inject(EvaluacionesApi);
  private readonly adminApi = inject(AdminApi);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoRef');

  protected readonly clase = CLASE_ESTADO_EVALUACION;
  protected readonly buscar = signal('');
  protected readonly periodoId = signal('');
  protected readonly programaId = signal('');
  protected readonly estado = signal<EstadoEvaluacion | ''>('');
  protected readonly impresion = signal<'' | 'SI' | 'NO'>('');
  protected readonly numeroPagina = signal(1);
  protected readonly descargando = signal(false);
  protected readonly trabajando = signal(false);
  protected readonly mensaje = signal('');
  protected readonly error = signal('');
  protected readonly errorDialogo = signal('');
  protected readonly detalle = signal<DetalleEvaluacion | null>(null);
  protected readonly motivo = signal('');

  private readonly listaTurnos = rxResource({ stream: () => this.api.turnos() });
  protected readonly turnos = computed(() =>
    this.listaTurnos.hasValue() ? this.listaTurnos.value() : [],
  );
  private readonly listaProgramas = rxResource({
    stream: () => this.adminApi.programas({ activo: true }),
  });
  protected readonly programas = computed(() =>
    this.listaProgramas.hasValue() ? this.listaProgramas.value() : [],
  );

  private readonly filtros = computed(() => ({
    buscar: this.buscar().trim(),
    periodoId: this.periodoId(),
    programaId: this.programaId(),
    estado: this.estado(),
    impresion: this.impresion(),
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

  protected abrir(id: number): void {
    this.detalle.set(null);
    this.motivo.set('');
    this.errorDialogo.set('');
    this.dialogo().nativeElement.showModal();
    this.api.detalle(id).subscribe({
      next: (d) => this.detalle.set(d),
      error: (e) => this.errorDialogo.set(mensajeDeError(e)),
    });
  }

  protected cerrar(): void {
    this.dialogo().nativeElement.close();
  }

  protected reabrir(d: DetalleEvaluacion): void {
    if (this.motivo().trim().length < 5) {
      this.errorDialogo.set('Indicá el motivo (mínimo 5 caracteres).');
      return;
    }
    this.trabajando.set(true);
    this.api.reabrir(d.id, this.motivo().trim()).subscribe({
      next: (r) => {
        this.trabajando.set(false);
        this.detalle.set(r);
        this.mensaje.set(`Evaluación Nº ${r.numero}: el docente ya puede volver a editarla.`);
        this.pagina.reload();
      },
      error: (e) => {
        this.trabajando.set(false);
        this.errorDialogo.set(mensajeDeError(e));
      },
    });
  }

  protected desmarcar(id: number): void {
    this.trabajando.set(true);
    this.error.set('');
    this.api.desmarcarImpresion(id).subscribe({
      next: () => {
        this.trabajando.set(false);
        this.mensaje.set('Listo: la evaluación volvió a "sin imprimir".');
        this.pagina.reload();
      },
      error: (e) => {
        this.trabajando.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }

  protected pdf(id: number): void {
    this.descargar(this.api.pdf(id));
  }

  protected imprimir(): void {
    this.descargar(this.api.imprimir(this.filtros()));
  }

  private descargar(pedido: Observable<Archivo>): void {
    this.descargando.set(true);
    this.error.set('');
    pedido.subscribe({
      next: (a) => {
        this.descargando.set(false);
        guardarArchivo(a);
        // Las cerradas quedaron marcadas como impresas
        this.pagina.reload();
      },
      error: async (e: unknown) => {
        this.descargando.set(false);
        this.error.set(await mensajeDeErrorBlob(e));
      },
    });
  }
}
