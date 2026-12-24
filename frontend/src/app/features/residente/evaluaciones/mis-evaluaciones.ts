import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { mensajeDeError, mensajeDeErrorBlob } from '../../../core/api/errores';
import { EvaluacionesApi } from '../../../core/api/evaluaciones-api';
import { CLASE_ESTADO_EVALUACION } from '../../../core/api/evaluaciones-modelos';
import { guardarArchivo } from '../../../core/api/registros-api';
import { SesionService } from '../../../core/sesion/sesion.service';
import { FechaPipe } from '../../../shared/pipes/fecha.pipe';

/** Evaluaciones del residente (del programa elegido en el encabezado). */
@Component({
  selector: 'app-mis-evaluaciones',
  imports: [RouterLink, FechaPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h1>Evaluaciones de desempeño</h1>
    @if (datos.hasValue()) {
      @let d = datos.value();
      <p class="texto-suave">{{ d.inscripcion.etiqueta }}</p>
      @if (pendientes() > 0) {
        <p class="aviso">
          {{
            pendientes() === 1
              ? 'Tenés una evaluación para leer y dar tu conformidad.'
              : 'Tenés ' +
                pendientes() +
                ' evaluaciones para leer y dar tu conformidad. Se responden de la más vieja a la más nueva.'
          }}
        </p>
      }
      @if (d.evaluaciones.length === 0) {
        <p class="vacio panel">Todavía no tenés evaluaciones enviadas por tus docentes.</p>
      } @else {
        @if (errorPdf()) {
          <p class="mensaje-error" role="alert">{{ errorPdf() }}</p>
        }
        <table class="tabla-responsive">
          <thead>
            <tr>
              <th>Turno</th>
              <th>Año</th>
              <th>Puntaje</th>
              <th>Estado</th>
              <th><span class="solo-lectores">Acción</span></th>
            </tr>
          </thead>
          <tbody>
            @for (e of d.evaluaciones; track e.id) {
              <tr>
                <td data-etiqueta="Turno">
                  {{ e.turno.nombre }}
                  @if (e.fechaEnvio) {
                    <div class="ayuda-campo">Enviada el {{ e.fechaEnvio | fecha }}</div>
                  }
                </td>
                <td data-etiqueta="Año">{{ e.anio }}</td>
                <td data-etiqueta="Puntaje">{{ e.puntajeTotal }} / 40</td>
                <td data-etiqueta="Estado">
                  <span class="estado" [class]="clase[e.estado]">{{ e.etiquetaEstado }}</span>
                  @if (e.bloqueadaPor) {
                    <div class="ayuda-campo">
                      Primero da conformidad a la del {{ e.bloqueadaPor }}
                    </div>
                  }
                </td>
                <td data-etiqueta="Acción">
                  <div class="acciones">
                    <a
                      [class]="
                        e.pendienteConformidad && !e.bloqueadaPor ? 'boton' : 'boton-secundario'
                      "
                      [routerLink]="['/evaluaciones', e.id]"
                    >
                      {{
                        e.pendienteConformidad && !e.bloqueadaPor ? 'Leer y dar conformidad' : 'Ver'
                      }}
                    </a>
                    @if (e.estado === 'EVALUACION_CERRADA') {
                      <button
                        class="boton-secundario"
                        type="button"
                        [disabled]="descargando() === e.id"
                        (click)="descargar(e.id)"
                      >
                        {{ descargando() === e.id ? 'Generando…' : 'PDF' }}
                      </button>
                    }
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    } @else if (datos.error()) {
      <p class="mensaje-error">{{ error() }}</p>
    } @else {
      <p class="texto-suave">Cargando…</p>
    }
  `,
})
export class MisEvaluaciones {
  private readonly api = inject(EvaluacionesApi);
  private readonly sesion = inject(SesionService);

  protected readonly clase = CLASE_ESTADO_EVALUACION;
  protected readonly descargando = signal<number | null>(null);
  protected readonly errorPdf = signal('');

  protected descargar(id: number): void {
    this.descargando.set(id);
    this.errorPdf.set('');
    this.api.miEvaluacionPdf(id).subscribe({
      next: (a) => {
        guardarArchivo(a);
        this.descargando.set(null);
      },
      error: async (e: unknown) => {
        this.errorPdf.set(await mensajeDeErrorBlob(e));
        this.descargando.set(null);
      },
    });
  }
  protected readonly datos = rxResource({
    params: () => ({ inscripcionId: this.sesion.programaActual()?.inscripcionId }),
    stream: ({ params }) => this.api.misEvaluaciones(params.inscripcionId),
  });
  protected readonly error = computed(() => mensajeDeError(this.datos.error()));
  protected readonly pendientes = computed(() =>
    this.datos.hasValue()
      ? this.datos.value().evaluaciones.filter((e) => e.pendienteConformidad).length
      : 0,
  );
}
