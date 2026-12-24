import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { mensajeDeError, mensajeDeErrorBlob } from '../../../core/api/errores';
import { EvaluacionesApi } from '../../../core/api/evaluaciones-api';
import { guardarArchivo } from '../../../core/api/registros-api';
import { VistaEvaluacion } from '../../../shared/evaluacion/vista-evaluacion';

/** Lectura de la evaluación y, si está esperando, observación obligatoria y conformidad. */
@Component({
  selector: 'app-mi-evaluacion',
  imports: [RouterLink, VistaEvaluacion],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/evaluaciones" class="volver">← Mis evaluaciones</a>
    @if (evaluacion.hasValue()) {
      @let e = evaluacion.value();
      <div class="encabezado-pagina">
        <h1>{{ e.turno.nombre }}</h1>
        @if (e.estado === 'EVALUACION_CERRADA') {
          <button
            class="boton-secundario"
            type="button"
            [disabled]="descargando()"
            (click)="descargar(e.id)"
          >
            {{ descargando() ? 'Generando…' : 'Descargar PDF' }}
          </button>
        }
      </div>
      @if (errorPdf()) {
        <p class="mensaje-error" role="alert">{{ errorPdf() }}</p>
      }
      @if (mensaje()) {
        <p class="exito" role="status">{{ mensaje() }}</p>
      }
      <div class="panel">
        <app-vista-evaluacion [evaluacion]="e" />
      </div>

      @if (e.estado === 'DOCENTE_CARGO_EVALUACION') {
        <section class="panel conformidad">
          <h2>Observaciones del residente *</h2>
          <p class="aviso">
            Al completar y guardar el siguiente formulario, usted está declarando su conformidad con
            lo expresado.
          </p>
          <label class="solo-lectores" for="observacion">Observaciones del residente</label>
          <textarea
            id="observacion"
            rows="4"
            maxlength="4000"
            [value]="observacion()"
            (input)="observacion.set($any($event.target).value)"
          ></textarea>
          @if (error()) {
            <p class="mensaje-error" role="alert">{{ error() }}</p>
          }
          <div class="acciones">
            <button class="boton" (click)="confirmar(e.id)" [disabled]="guardando()">
              {{ guardando() ? 'Guardando…' : 'Guardar y dar conformidad' }}
            </button>
          </div>
        </section>
      }
    } @else if (evaluacion.error()) {
      <p class="mensaje-error">{{ errorCarga() }}</p>
    } @else {
      <p class="texto-suave">Cargando…</p>
    }
  `,
  styles: `
    .conformidad {
      margin-top: 1rem;
    }
    .conformidad h2 {
      margin-top: 0;
      font-size: 1.05rem;
    }
    textarea {
      width: 100%;
    }
  `,
})
export class MiEvaluacion {
  private readonly api = inject(EvaluacionesApi);
  readonly id = input.required<string>();

  protected readonly observacion = signal('');
  protected readonly guardando = signal(false);
  protected readonly error = signal('');
  protected readonly mensaje = signal('');

  protected readonly evaluacion = rxResource({
    params: () => Number(this.id()),
    stream: ({ params }) => this.api.miEvaluacion(params),
  });
  protected readonly errorCarga = computed(() => mensajeDeError(this.evaluacion.error()));

  protected readonly descargando = signal(false);
  protected readonly errorPdf = signal('');

  protected descargar(id: number): void {
    this.descargando.set(true);
    this.errorPdf.set('');
    this.api.miEvaluacionPdf(id).subscribe({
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

  protected confirmar(id: number): void {
    if (!this.observacion().trim()) {
      this.error.set('Escribí tu observación: es obligatoria para dar conformidad.');
      return;
    }
    this.guardando.set(true);
    this.error.set('');
    this.api.darConformidad(id, this.observacion().trim()).subscribe({
      next: (e) => {
        this.guardando.set(false);
        this.evaluacion.set(e);
        this.mensaje.set('Listo: diste tu conformidad y la evaluación quedó cerrada.');
      },
      error: (err) => {
        this.guardando.set(false);
        this.error.set(mensajeDeError(err));
      },
    });
  }
}
