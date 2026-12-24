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
import { mensajeDeError, mensajeDeErrorBlob } from '../../../core/api/errores';
import {
  CLASE_FICHA,
  ETIQUETA_FICHA,
  type Ficha,
  PrivilegiosApi,
} from '../../../core/api/privilegios-api';
import { guardarArchivo } from '../../../core/api/registros-api';
import { SesionService } from '../../../core/sesion/sesion.service';
import { FechaHoraPipe, FechaPipe } from '../../../shared/pipes/fecha.pipe';
import { VistaFicha } from '../../../shared/privilegios/vista-ficha';

/** Mis privilegios: ficha vigente del año, firma de conformidad e fichas anteriores. */
@Component({
  selector: 'app-mis-privilegios',
  imports: [VistaFicha, FechaPipe, FechaHoraPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="encabezado-pagina">
      <h1>Mis privilegios</h1>
      @if (datos.value()?.vigente?.fechaFirma && datos.value()?.vigente; as f) {
        <button class="boton-secundario" (click)="pdf(f.id)" [disabled]="trabajando()">
          Descargar PDF
        </button>
      }
    </div>

    @if (mensaje()) {
      <p class="exito" role="status">{{ mensaje() }}</p>
    }
    @if (error()) {
      <p class="mensaje-error" role="alert">{{ error() }}</p>
    }

    @if (datos.hasValue()) {
      @let d = datos.value();
      <p class="texto-suave">{{ d.inscripcion.etiqueta }}</p>
      @if (d.vigente; as f) {
        <section class="panel">
          <app-vista-ficha [ficha]="f" [textos]="d.escala" />
          <p class="nota">{{ d.escala.nota }}</p>
        </section>

        @if (f.puedeFirmar) {
          <section class="panel firma">
            <h2>Firma de conformidad</h2>
            <label class="casilla">
              <input
                type="checkbox"
                [checked]="acepto()"
                (change)="acepto.set($any($event.target).checked)"
              />
              Leí y acepto los privilegios asignados para mi año
            </label>
            <button class="boton" (click)="firmar(f)" [disabled]="!acepto() || trabajando()">
              Firmar conformidad
            </button>
          </section>
        } @else if (f.estado === 'FIRMADA') {
          <p class="exito">Firmaste tu conformidad: {{ f.fechaFirma | fechaHora }}</p>
        }
      } @else {
        <p class="vacio panel">
          Todavía no tenés ficha de privilegios en este programa. Se genera cuando los docentes
          validan la matriz del ciclo lectivo.
        </p>
      }

      @if (d.historial.length > 0) {
        <h2>Fichas anteriores</h2>
        <table class="tabla-responsive">
          <thead>
            <tr>
              <th>Ciclo</th>
              <th>Fecha</th>
              <th>Estado</th>
              <th>Motivo</th>
              <th><span class="solo-lectores">Acción</span></th>
            </tr>
          </thead>
          <tbody>
            @for (h of d.historial; track h.id) {
              <tr>
                <td data-etiqueta="Ciclo">{{ h.ciclo }} · {{ h.anio }}</td>
                <td data-etiqueta="Fecha">{{ h.creadoEn | fecha }}</td>
                <td data-etiqueta="Estado">
                  <span [class]="clase[h.estado]">{{ etiqueta[h.estado] }}</span>
                </td>
                <td data-etiqueta="Motivo">{{ h.motivoCambio || '—' }}</td>
                <td data-etiqueta="Acción">
                  <button class="boton-secundario" (click)="ver(h.id)">Ver</button>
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

    <dialog #dialogoRef class="dialogo-ficha">
      @if (anterior(); as f) {
        <h2>Ficha {{ f.ciclo.nombre }} · {{ f.anio }}</h2>
        <app-vista-ficha [ficha]="f" />
        <div class="acciones">
          @if (f.fechaFirma) {
            <button class="boton-secundario" (click)="pdf(f.id)" [disabled]="trabajando()">
              PDF
            </button>
          }
          <button class="boton-secundario" (click)="cerrar()">Cerrar</button>
        </div>
      }
    </dialog>
  `,
  styles: `
    .nota {
      font-size: 0.85rem;
      font-weight: 600;
    }
    .firma {
      display: grid;
      gap: 0.5rem;
      margin: 1rem 0;
    }
    .firma h2,
    h2 {
      margin: 0.5rem 0;
      font-size: 1.1rem;
    }
    .firma .boton {
      justify-self: start;
    }
    .dialogo-ficha {
      width: min(100% - 1rem, 760px);
      max-height: calc(100dvh - 2rem);
    }
  `,
})
export class MisPrivilegios {
  private readonly api = inject(PrivilegiosApi);
  private readonly sesion = inject(SesionService);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoRef');

  protected readonly etiqueta = ETIQUETA_FICHA;
  protected readonly clase = CLASE_FICHA;
  protected readonly acepto = signal(false);
  protected readonly trabajando = signal(false);
  protected readonly mensaje = signal('');
  protected readonly error = signal('');
  protected readonly anterior = signal<Ficha | null>(null);

  protected readonly datos = rxResource({
    params: () => ({ inscripcionId: this.sesion.programaActual()?.inscripcionId }),
    stream: ({ params }) => this.api.mios(params.inscripcionId),
  });
  protected readonly errorCarga = computed(() => mensajeDeError(this.datos.error()));

  protected firmar(f: Ficha): void {
    this.trabajando.set(true);
    this.error.set('');
    this.api.firmar(f.id).subscribe({
      next: () => {
        this.trabajando.set(false);
        this.mensaje.set('Listo: firmaste tu conformidad con los privilegios del año.');
        this.datos.reload();
      },
      error: (e) => {
        this.trabajando.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }

  protected ver(id: number): void {
    this.api.miFicha(id).subscribe({
      next: (f) => {
        this.anterior.set(f);
        this.dialogo().nativeElement.showModal();
      },
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }

  protected cerrar(): void {
    this.dialogo().nativeElement.close();
  }

  protected pdf(id: number): void {
    this.trabajando.set(true);
    this.api.pdfMiFicha(id).subscribe({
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
