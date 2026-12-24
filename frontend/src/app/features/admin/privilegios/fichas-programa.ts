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
import { ActivatedRoute, RouterLink } from '@angular/router';
import { mensajeDeError, mensajeDeErrorBlob } from '../../../core/api/errores';
import {
  CLASE_FICHA,
  ETIQUETA_FICHA,
  type EstadoFicha,
  type Ficha,
  PrivilegiosApi,
} from '../../../core/api/privilegios-api';
import { guardarArchivo } from '../../../core/api/registros-api';
import { FechaHoraPipe } from '../../../shared/pipes/fecha.pipe';
import { VistaFicha } from '../../../shared/privilegios/vista-ficha';

/** Docencia: fichas de privilegios de los residentes de un programa en un ciclo, con impresión. */
@Component({
  selector: 'app-fichas-programa',
  imports: [RouterLink, VistaFicha, FechaHoraPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/privilegios" class="volver">← Privilegios</a>
    <h1>Fichas de privilegios</h1>
    @if (error()) {
      <p class="mensaje-error" role="alert">{{ error() }}</p>
    }
    @if (datos.hasValue()) {
      @let d = datos.value();
      @if (d.ciclo) {
        <p class="texto-suave">Ciclo lectivo {{ d.ciclo.nombre }}</p>
      }
      <div class="barra-fichas">
        <div class="chips" role="group" aria-label="Filtrar por estado">
          @for (e of estados; track e.valor) {
            <button
              type="button"
              class="chip"
              [class.activo]="estado() === e.valor"
              [attr.aria-pressed]="estado() === e.valor"
              (click)="estado.set(e.valor)"
            >
              {{ e.texto }}
            </button>
          }
        </div>
        <button
          class="boton"
          (click)="pdfTodas(d.ciclo?.id)"
          [disabled]="trabajando() || d.fichas.length === 0"
        >
          {{
            d.fichas.length === 1
              ? 'Descargar en PDF'
              : 'Descargar las ' + d.fichas.length + ' en un PDF'
          }}
        </button>
      </div>
      <table class="tabla-responsive">
        <thead>
          <tr>
            <th>Residente</th>
            <th>Año</th>
            <th>Estado</th>
            <th><span class="solo-lectores">Acciones</span></th>
          </tr>
        </thead>
        <tbody>
          @for (f of d.fichas; track f.id) {
            <tr>
              <td data-etiqueta="Residente">
                <div>
                  {{ f.residente.apellidos }}, {{ f.residente.nombres }}
                  <div class="ayuda-campo">
                    DNI {{ f.residente.numeroDocumento }} · {{ f.programa }}
                  </div>
                </div>
              </td>
              <td data-etiqueta="Año">{{ f.anio }}</td>
              <td data-etiqueta="Estado">
                <div>
                  <span [class]="clase[f.estado]">{{ etiqueta[f.estado] }}</span>
                  @if (f.fechaFirma) {
                    <div class="ayuda-campo">{{ f.fechaFirma | fechaHora }}</div>
                  }
                </div>
              </td>
              <td data-etiqueta="Acciones">
                <div class="acciones">
                  <button class="boton-secundario" (click)="ver(f.id)">Ver</button>
                  <button class="boton-secundario" (click)="pdf(f.id)" [disabled]="trabajando()">
                    PDF
                  </button>
                </div>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="4" class="vacio">No hay fichas en este ciclo.</td>
            </tr>
          }
        </tbody>
      </table>
    } @else if (datos.error()) {
      <p class="mensaje-error">{{ errorCarga() }}</p>
    } @else {
      <p class="texto-suave">Cargando…</p>
    }

    <dialog #dialogoRef class="dialogo-ficha">
      @if (ficha(); as f) {
        <app-vista-ficha [ficha]="f" />
        <div class="acciones">
          <button class="boton" (click)="pdf(f.id)" [disabled]="trabajando()">Descargar PDF</button>
          <button class="boton-secundario" (click)="dialogo().nativeElement.close()">Cerrar</button>
        </div>
      }
    </dialog>
  `,
  styles: `
    .barra-fichas {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      margin-bottom: 0.75rem;
    }
    .barra-fichas .chips {
      margin: 0;
    }
    .dialogo-ficha {
      width: min(100% - 1rem, 760px);
      max-height: calc(100dvh - 2rem);
    }
  `,
})
export class FichasPrograma {
  private readonly api = inject(PrivilegiosApi);
  private readonly ruta = inject(ActivatedRoute).snapshot;
  protected readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoRef');

  protected readonly etiqueta = ETIQUETA_FICHA;
  protected readonly clase = CLASE_FICHA;
  protected readonly trabajando = signal(false);
  protected readonly error = signal('');
  protected readonly ficha = signal<Ficha | null>(null);
  private readonly programaId = Number(this.ruta.paramMap.get('id'));
  private readonly cicloId = Number(this.ruta.queryParamMap.get('ciclo')) || undefined;
  protected readonly estados: { valor: EstadoFicha | ''; texto: string }[] = [
    { valor: '', texto: 'Todas' },
    { valor: 'FIRMADA', texto: 'Firmadas' },
    { valor: 'PENDIENTE_FIRMA', texto: 'Sin firmar' },
  ];
  protected readonly estado = signal<EstadoFicha | ''>('');
  protected readonly datos = rxResource({
    params: () => ({ estado: this.estado() }),
    stream: ({ params }) =>
      this.api.fichasDelPrograma(this.programaId, this.cicloId, params.estado),
  });
  protected readonly errorCarga = computed(() => mensajeDeError(this.datos.error()));

  protected ver(id: number): void {
    this.api.ficha(id).subscribe({
      next: (f) => {
        this.ficha.set(f);
        this.dialogo().nativeElement.showModal();
      },
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }

  /** Todas las fichas del filtro en un solo PDF (ej. las firmadas de la residencia). */
  protected pdfTodas(cicloId?: number): void {
    this.descargar(this.api.pdfFichas(this.programaId, cicloId, this.estado()));
  }

  protected pdf(id: number): void {
    this.descargar(this.api.pdfFicha(id));
  }

  private descargar(pedido: ReturnType<PrivilegiosApi['pdfFicha']>): void {
    this.trabajando.set(true);
    this.error.set('');
    pedido.subscribe({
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
