import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { of } from 'rxjs';
import { ActividadesApi, type DatosActividad } from '../../../core/api/actividades-api';
import { mensajeDeError } from '../../../core/api/errores';
import { SesionService } from '../../../core/sesion/sesion.service';

/** Alta de actividad académica, también para corregir una cargada. */
@Component({
  selector: 'app-actividad-formulario',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/actividades" class="volver">← Actividades académicas</a>
    <h1>{{ id ? 'Editar actividad académica' : 'Complete una nueva actividad académica' }}</h1>

    @if (formulario.hasValue()) {
      @let f = formulario.value();
      <section class="panel datos-personales" aria-label="Datos personales">
        <div>
          <span class="etiqueta">Apellido y nombres</span>
          <span>{{ f.residente.apellidos }}, {{ f.residente.nombres }}</span>
        </div>
        <div>
          <span class="etiqueta">Documento</span>
          <span>{{ f.residente.tipoDocumento }} {{ f.residente.numeroDocumento }}</span>
        </div>
      </section>

      <form class="panel formulario" (ngSubmit)="confirmar()">
        <div class="campo">
          <label for="tipo">Tipo de actividad *</label>
          <select
            id="tipo"
            name="tipo"
            [ngModel]="datos().tipoActividadId"
            (ngModelChange)="cambiar('tipoActividadId', $event)"
            required
          >
            <option [ngValue]="null">Seleccione una opción</option>
            @for (t of f.tiposActividad; track t.id) {
              <option [ngValue]="t.id">{{ t.nombre }}</option>
            }
          </select>
        </div>
        <div class="campo">
          <label for="fecha">Fecha del evento *</label>
          <input
            id="fecha"
            name="fecha"
            type="date"
            [max]="hoy"
            [ngModel]="datos().fechaEvento"
            (ngModelChange)="cambiar('fechaEvento', $event)"
            required
          />
        </div>
        <div class="campo">
          <label for="titulo">Título del evento</label>
          <input
            id="titulo"
            name="titulo"
            maxlength="300"
            [ngModel]="datos().titulo"
            (ngModelChange)="cambiar('titulo', $event)"
          />
        </div>
        <div class="campo">
          <label for="lugar">Lugar</label>
          <input
            id="lugar"
            name="lugar"
            maxlength="200"
            [ngModel]="datos().lugar"
            (ngModelChange)="cambiar('lugar', $event)"
          />
        </div>
        <div class="campo">
          <label for="asistencia">Tipo de asistencia *</label>
          <select
            id="asistencia"
            name="asistencia"
            [ngModel]="datos().tipoAsistenciaId"
            (ngModelChange)="cambiar('tipoAsistenciaId', $event)"
            required
          >
            @for (t of f.tiposAsistencia; track t.id) {
              <option [ngValue]="t.id">{{ t.nombre }}</option>
            }
          </select>
        </div>
        <div class="campo">
          <label for="comentarios">Comentarios</label>
          <textarea
            id="comentarios"
            name="comentarios"
            rows="3"
            maxlength="2000"
            [ngModel]="datos().comentarios"
            (ngModelChange)="cambiar('comentarios', $event)"
          ></textarea>
        </div>

        @if (error()) {
          <p class="mensaje-error" role="alert">{{ error() }}</p>
        }
        <div class="acciones">
          <button class="boton" type="submit" [disabled]="guardando()">Confirmar</button>
          <a class="boton-secundario" routerLink="/actividades">Cancelar</a>
        </div>
      </form>
    } @else if (formulario.error()) {
      <p class="mensaje-error">{{ errorCarga() }}</p>
    } @else {
      <p class="texto-suave">Cargando…</p>
    }
  `,
  styles: `
    .datos-personales {
      display: grid;
      gap: 0.75rem;
      margin-bottom: 1rem;
      background: var(--fondo);
    }
    .datos-personales div {
      display: grid;
    }
    .etiqueta {
      font-size: 0.8rem;
      color: var(--texto-suave);
    }
    .formulario {
      display: grid;
      gap: 0.25rem;
      max-width: 40rem;
    }
    @media (min-width: 600px) {
      .datos-personales {
        grid-template-columns: 1fr 1fr;
      }
    }
  `,
})
export class ActividadFormulario {
  private readonly api = inject(ActividadesApi);
  private readonly sesion = inject(SesionService);
  private readonly router = inject(Router);

  protected readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id')) || null;
  protected readonly hoy = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
  }).format(new Date());

  protected readonly datos = signal<DatosActividad>({
    tipoActividadId: null,
    tipoAsistenciaId: null,
    fechaEvento: '',
    titulo: '',
    lugar: '',
    comentarios: '',
  });
  protected readonly guardando = signal(false);
  protected readonly error = signal('');

  protected readonly formulario = rxResource({
    params: () => ({ inscripcionId: this.sesion.programaActual()?.inscripcionId }),
    stream: ({ params }) => this.api.formulario(params.inscripcionId),
  });
  private readonly actual = rxResource({
    params: () => this.id ?? undefined,
    stream: ({ params }) => (params ? this.api.detalle(params) : of(null)),
  });
  protected readonly errorCarga = computed(() =>
    mensajeDeError(this.formulario.error() ?? this.actual.error()),
  );

  constructor() {
    // Valores iniciales: los de la actividad a corregir, o "No aplica" (por defecto) en una nueva
    effect(() => {
      if (!this.formulario.hasValue()) return;
      const a = this.actual.hasValue() ? this.actual.value() : null;
      if (a) {
        this.datos.set({
          tipoActividadId: a.tipoActividad.id,
          tipoAsistenciaId: a.tipoAsistencia.id,
          fechaEvento: a.fechaEvento.slice(0, 10),
          titulo: a.titulo ?? '',
          lugar: a.lugar ?? '',
          comentarios: a.comentarios ?? '',
        });
      } else if (!this.id && untracked(this.datos).tipoAsistenciaId === null) {
        const porDefecto = this.formulario.value().tiposAsistencia.find((t) => t.esPorDefecto);
        this.cambiar('tipoAsistenciaId', porDefecto?.id ?? null);
      }
    });
  }

  protected cambiar<K extends keyof DatosActividad>(campo: K, valor: DatosActividad[K]): void {
    this.datos.update((d) => ({ ...d, [campo]: valor }));
  }

  protected confirmar(): void {
    const d = this.datos();
    const faltan = [
      !d.tipoActividadId && 'el tipo de actividad',
      !d.fechaEvento && 'la fecha del evento',
      !d.tipoAsistenciaId && 'el tipo de asistencia',
    ].filter(Boolean);
    if (faltan.length > 0) {
      this.error.set(`Completá ${faltan.join(', ')}.`);
      return;
    }
    this.guardando.set(true);
    this.error.set('');
    const datos = { ...d, inscripcionId: this.formulario.value()?.inscripcion.id };
    const pedido = this.id ? this.api.actualizar(this.id, datos) : this.api.crear(datos);
    pedido.subscribe({
      next: () => {
        this.guardando.set(false);
        void this.router.navigate(['/actividades'], { queryParams: { guardada: 1 } });
      },
      error: (e) => {
        this.guardando.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }
}
