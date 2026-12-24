import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ConstanciasApi } from '../../../core/api/constancias-api';
import { mensajeDeError, mensajeDeErrorBlob } from '../../../core/api/errores';
import { guardarArchivo } from '../../../core/api/registros-api';
import { FechaPipe } from '../../../shared/pipes/fecha.pipe';

/** Constancias de residencia: se generan al instante, de cualquier programa (en curso o terminado). */
@Component({
  selector: 'app-mis-constancias',
  imports: [FechaPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Constancias</h1>

    @if (mensaje()) {
      <p class="exito" role="status">{{ mensaje() }}</p>
    }
    @if (error()) {
      <p class="mensaje-error" role="alert">{{ error() }}</p>
    }

    @if (datos.hasValue()) {
      @let d = datos.value();
      <section class="programas">
        @for (p of d.programas; track p.inscripcionId) {
          <div class="panel programa">
            <div>
              <strong>{{ p.etiqueta }}</strong>
              <div class="ayuda-campo">
                {{
                  p.estado === 'ACTIVA'
                    ? 'En curso'
                    : p.estado === 'EGRESADO'
                      ? 'Finalizado'
                      : 'Dado de baja: no se emiten constancias'
                }}
              </div>
            </div>
            @if (p.puedeEmitir) {
              <button class="boton" (click)="generar(p.inscripcionId)" [disabled]="trabajando()">
                Generar constancia de residencia
              </button>
            }
          </div>
        } @empty {
          <p class="vacio panel">No tenés programas cargados.</p>
        }
      </section>

      <h2>Constancias emitidas</h2>
      @if (d.constancias.length === 0) {
        <p class="vacio panel">Todavía no generaste constancias.</p>
      } @else {
        <table class="tabla-responsive">
          <thead>
            <tr>
              <th>Nº</th>
              <th>Fecha</th>
              <th>Programa</th>
              <th><span class="solo-lectores">Acción</span></th>
            </tr>
          </thead>
          <tbody>
            @for (c of d.constancias; track c.id) {
              <tr>
                <td data-etiqueta="Nº">{{ c.numero }}</td>
                <td data-etiqueta="Fecha">
                  {{ c.fechaEmision | fecha }}
                  @if (!c.emitidaPorElResidente) {
                    <div class="ayuda-campo">Emitida por Docencia</div>
                  }
                </td>
                <td data-etiqueta="Programa">{{ c.programa }}</td>
                <td data-etiqueta="Acción">
                  <button
                    class="boton-secundario"
                    (click)="descargar(c.id)"
                    [disabled]="trabajando()"
                  >
                    Descargar PDF
                  </button>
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
    .programas {
      display: grid;
      gap: 0.75rem;
      margin-bottom: 1.5rem;
    }
    .programa {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
    }
    h2 {
      font-size: 1.1rem;
    }
  `,
})
export class MisConstancias {
  private readonly api = inject(ConstanciasApi);

  protected readonly datos = rxResource({ stream: () => this.api.mias() });
  protected readonly errorCarga = computed(() => mensajeDeError(this.datos.error()));
  protected readonly trabajando = signal(false);
  protected readonly mensaje = signal('');
  protected readonly error = signal('');

  /** Emite la constancia y la descarga en el mismo paso. */
  protected generar(inscripcionId: number): void {
    this.trabajando.set(true);
    this.error.set('');
    this.mensaje.set('');
    this.api.generar(inscripcionId).subscribe({
      next: (c) => {
        this.mensaje.set(`Constancia Nº ${c.numero} generada.`);
        this.datos.reload();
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
    this.api.pdf(id).subscribe({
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
