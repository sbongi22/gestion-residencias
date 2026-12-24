import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { mensajeDeError, mensajeDeErrorBlob } from '../../../core/api/errores';
import { guardarArchivo, RegistrosApi } from '../../../core/api/registros-api';
import { DetalleRegistroVista } from '../../../shared/formulario-registro/detalle-registro';

/** Detalle de un registro propio (solo lectura). */
@Component({
  selector: 'app-registro-detalle',
  imports: [RouterLink, DetalleRegistroVista],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/registros" class="volver">← Mis registros</a>
    @if (registro.hasValue()) {
      @let r = registro.value();
      <div class="encabezado-pagina">
        <h1>Registro Nº {{ r.numero }}</h1>
        <div class="acciones">
          @if (r.editable) {
            <a class="boton" [routerLink]="['/registros', r.id, 'editar']">Editar</a>
          }
          <button
            class="boton-secundario"
            type="button"
            [disabled]="descargando()"
            (click)="descargar(r.id)"
          >
            {{ descargando() ? 'Generando…' : 'Descargar PDF' }}
          </button>
        </div>
      </div>
      @if (errorPdf()) {
        <p class="mensaje-error" role="alert">{{ errorPdf() }}</p>
      }
      <div class="panel">
        <app-detalle-registro [registro]="r" [mostrarResidente]="false" />
      </div>
    } @else if (registro.error()) {
      <p class="mensaje-error">{{ error() }}</p>
    } @else {
      <p class="texto-suave">Cargando…</p>
    }
  `,
})
export class RegistroDetalle {
  private readonly api = inject(RegistrosApi);
  readonly id = input.required<string>();

  protected readonly registro = rxResource({
    params: () => Number(this.id()),
    stream: ({ params }) => this.api.miRegistro(params),
  });
  protected readonly error = computed(() => mensajeDeError(this.registro.error()));

  protected readonly descargando = signal(false);
  protected readonly errorPdf = signal('');

  protected descargar(id: number): void {
    this.descargando.set(true);
    this.errorPdf.set('');
    this.api.pdfPropio(id).subscribe({
      next: (a) => {
        guardarArchivo(a);
        this.descargando.set(false);
      },
      error: async (e: unknown) => {
        this.errorPdf.set(await mensajeDeErrorBlob(e));
        this.descargando.set(false);
      },
    });
  }
}
