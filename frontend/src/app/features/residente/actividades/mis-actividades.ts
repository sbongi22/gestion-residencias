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
import { type Actividad, ActividadesApi } from '../../../core/api/actividades-api';
import { mensajeDeError } from '../../../core/api/errores';
import { SesionService } from '../../../core/sesion/sesion.service';
import { FechaPipe } from '../../../shared/pipes/fecha.pipe';

/** Actividades académicas del residente (congresos, ateneos, cursos…): solo se registran. */
@Component({
  selector: 'app-mis-actividades',
  imports: [RouterLink, FechaPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="encabezado-pagina">
      <h1>Actividades académicas</h1>
      @if (datos.hasValue() && !datos.value().inscripcion.soloLectura) {
        <a class="boton" routerLink="/actividades/nueva">+ Nueva actividad</a>
      }
    </div>

    @if (datos.hasValue()) {
      @let d = datos.value();
      <p class="texto-suave">{{ d.inscripcion.etiqueta }}</p>
      @if (d.inscripcion.soloLectura) {
        <p class="aviso">
          Es un programa finalizado: podés consultar sus actividades, no cargar nuevas.
        </p>
      }
    }
    @if (mensaje()) {
      <p class="exito" role="status">{{ mensaje() }}</p>
    }
    @if (error()) {
      <p class="mensaje-error" role="alert">{{ error() }}</p>
    }

    @if (datos.hasValue()) {
      @let d = datos.value();
      @if (d.actividades.length === 0) {
        <p class="vacio panel">Todavía no cargaste actividades en este programa.</p>
      } @else {
        <table class="tabla-responsive">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Actividad</th>
              <th>Lugar</th>
              <th>Asistencia</th>
              @if (!d.inscripcion.soloLectura) {
                <th><span class="solo-lectores">Acciones</span></th>
              }
            </tr>
          </thead>
          <tbody>
            @for (a of d.actividades; track a.id) {
              <tr>
                <td data-etiqueta="Fecha">{{ a.fechaEvento | fecha }}</td>
                <td data-etiqueta="Actividad">
                  <div>
                    <strong>{{ a.tipoActividad.nombre }}</strong>
                    @if (a.titulo) {
                      <div>{{ a.titulo }}</div>
                    }
                    @if (a.comentarios) {
                      <div class="ayuda-campo">{{ a.comentarios }}</div>
                    }
                  </div>
                </td>
                <td data-etiqueta="Lugar">{{ a.lugar || '—' }}</td>
                <td data-etiqueta="Asistencia">{{ a.tipoAsistencia.nombre }}</td>
                @if (!d.inscripcion.soloLectura) {
                  <td data-etiqueta="Acciones">
                    <div class="acciones">
                      <a class="boton-secundario" [routerLink]="['/actividades', a.id, 'editar']"
                        >Editar</a
                      >
                      <button class="boton-secundario" (click)="pedirBorrado(a)">Borrar</button>
                    </div>
                  </td>
                }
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

    <dialog #dialogoRef>
      @if (aBorrar(); as a) {
        <h2>¿Borrar la actividad?</h2>
        <p>
          {{ a.tipoActividad.nombre }} del {{ a.fechaEvento | fecha
          }}{{ a.titulo ? ': ' + a.titulo : '' }}.
        </p>
        <div class="acciones">
          <button class="boton" (click)="borrar(a.id)" [disabled]="borrando()">Borrar</button>
          <button class="boton-secundario" (click)="cerrar()">Volver</button>
        </div>
      }
    </dialog>
  `,
})
export class MisActividades {
  private readonly api = inject(ActividadesApi);
  private readonly sesion = inject(SesionService);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoRef');

  private readonly guardada = inject(ActivatedRoute).snapshot.queryParamMap.get('guardada');
  protected readonly mensaje = signal(this.guardada ? 'Actividad guardada.' : '');
  protected readonly error = signal('');
  protected readonly aBorrar = signal<Actividad | null>(null);
  protected readonly borrando = signal(false);

  protected readonly datos = rxResource({
    params: () => ({ inscripcionId: this.sesion.programaActual()?.inscripcionId }),
    stream: ({ params }) => this.api.mias(params.inscripcionId),
  });
  protected readonly errorCarga = computed(() => mensajeDeError(this.datos.error()));

  protected pedirBorrado(a: Actividad): void {
    this.aBorrar.set(a);
    this.dialogo().nativeElement.showModal();
  }

  protected cerrar(): void {
    this.dialogo().nativeElement.close();
  }

  protected borrar(id: number): void {
    this.borrando.set(true);
    this.error.set('');
    this.api.borrar(id).subscribe({
      next: () => {
        this.borrando.set(false);
        this.cerrar();
        this.mensaje.set('Actividad borrada.');
        this.datos.reload();
      },
      error: (e) => {
        this.borrando.set(false);
        this.cerrar();
        this.error.set(mensajeDeError(e));
      },
    });
  }
}
