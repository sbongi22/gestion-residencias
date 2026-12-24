import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { mensajeDeError } from '../../../core/api/errores';
import { RegistrosApi } from '../../../core/api/registros-api';
import type {
  ErrorCampoRegistro,
  InscripcionRegistros,
  PlantillaFormulario,
} from '../../../core/api/registros-modelos';
import { SesionService } from '../../../core/sesion/sesion.service';
import { FormularioDinamico } from '../../../shared/formulario-registro/formulario-dinamico';
import { valoresVisibles } from '../../../shared/formulario-registro/visibilidad';
import { FechaPipe } from '../../../shared/pipes/fecha.pipe';

/** Hoy en formato aaaa-mm-dd según el reloj local (el backend valida igual con la hora de Buenos Aires). */
function hoyIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface Contexto {
  plantilla: PlantillaFormulario;
  inscripcion?: InscripcionRegistros;
  numero?: number;
  estado?: string;
  fechaDesde?: string;
  fechaHasta?: string | null;
  valores?: Record<string, string>;
}

/** Alta de un registro (por día o por período) y edición mientras no lo validó el docente. */
@Component({
  selector: 'app-registro-formulario',
  imports: [FormsModule, RouterLink, FormularioDinamico, FechaPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/registros" class="volver">← Mis registros</a>
    <h1>
      @if (id()) {
        Editar registro Nº {{ contexto.value()?.numero }}
      } @else {
        Nuevo registro
      }
    </h1>

    @if (contexto.hasValue()) {
      @let c = contexto.value();

      <form class="formulario" (ngSubmit)="guardar()" novalidate>
        <fieldset>
          <legend>Fecha</legend>
          <div class="columnas">
            <div class="campo">
              <label for="fechaDesde">Fecha de registro *</label>
              <input
                id="fechaDesde"
                name="fechaDesde"
                type="date"
                [max]="hoy"
                [min]="c.inscripcion?.fechaInicio?.slice(0, 10) ?? null"
                [(ngModel)]="fechaDesde"
                required
              />
            </div>
            @if (periodo()) {
              <div class="campo">
                <label for="fechaHasta">Hasta *</label>
                <input
                  id="fechaHasta"
                  name="fechaHasta"
                  type="date"
                  [max]="hoy"
                  [min]="fechaDesde()"
                  [(ngModel)]="fechaHasta"
                />
              </div>
            }
          </div>
          <label class="casilla">
            <input
              type="checkbox"
              name="periodo"
              [ngModel]="periodo()"
              (ngModelChange)="cambiarPeriodo($event)"
            />
            Cargar un período (por ejemplo, una semana)
          </label>
          @if (c.inscripcion) {
            <p class="ayuda-campo">
              Período de la inscripción: {{ c.inscripcion.fechaInicio | fecha }} al
              {{ c.inscripcion.fechaFin | fecha }}.
            </p>
          }
          @if (erroresFecha()) {
            <p class="error-campo">{{ erroresFecha() }}</p>
          }
        </fieldset>

        <app-formulario-dinamico
          [plantilla]="c.plantilla"
          [(valores)]="valores"
          [errores]="erroresPorCampo()"
        />

        @if (error()) {
          <p class="mensaje-error" role="alert">{{ error() }}</p>
        }
        <div class="acciones">
          <button class="boton" type="submit" [disabled]="guardando()">
            {{ guardando() ? 'Guardando…' : 'Guardar registro' }}
          </button>
          <a class="boton-secundario" routerLink="/registros">Cancelar</a>
        </div>
      </form>
    } @else if (contexto.error()) {
      <p class="mensaje-error">{{ mensajeCarga() }}</p>
    } @else {
      <p class="texto-suave">Cargando formulario…</p>
    }
  `,
})
export class RegistroFormulario {
  private readonly api = inject(RegistrosApi);
  private readonly sesion = inject(SesionService);
  private readonly router = inject(Router);

  /** Id del registro (ruta registros/:id/editar); vacío en el alta. */
  readonly id = input<string>();

  protected readonly hoy = hoyIso();
  protected readonly fechaDesde = signal(this.hoy);
  protected readonly fechaHasta = signal<string>('');
  protected readonly periodo = signal(false);
  protected readonly valores = signal<Record<string, string>>({});
  protected readonly guardando = signal(false);
  protected readonly error = signal('');
  private readonly errores = signal<ErrorCampoRegistro[]>([]);
  /** Valores al momento del último intento: un error deja de verse cuando se corrige ese campo. */
  private readonly valoresEnviados = signal<Record<string, string>>({});

  protected readonly contexto = rxResource<
    Contexto,
    { id?: number; inscripcionId?: number } | undefined
  >({
    // Sin registro ni programa todavía (la sesión carga) no se pide nada
    params: () => {
      const id = this.id() ? Number(this.id()) : undefined;
      const inscripcionId = this.sesion.programaActual()?.inscripcionId;
      return id || inscripcionId !== undefined ? { id, inscripcionId } : undefined;
    },
    stream: ({ params }) =>
      params.id
        ? this.api.miRegistro(params.id).pipe(
            map((r) => ({
              plantilla: r.plantillaFormulario,
              numero: r.numero,
              estado: r.estado,
              fechaDesde: r.fechaDesde.slice(0, 10),
              fechaHasta: r.fechaHasta?.slice(0, 10) ?? null,
              valores: r.valores,
            })),
          )
        : this.api.formulario(params.inscripcionId),
  });

  protected readonly mensajeCarga = computed(() => mensajeDeError(this.contexto.error()));
  protected readonly erroresPorCampo = computed(() =>
    Object.fromEntries(
      this.errores()
        .filter(
          (e) =>
            e.campoId !== null &&
            (this.valores()[String(e.campoId)] ?? '') ===
              (this.valoresEnviados()[String(e.campoId)] ?? ''),
        )
        .map((e) => [e.campoId!, e.mensaje.replace(/^[^:]+: /, '')]),
    ),
  );
  protected readonly erroresFecha = computed(() =>
    this.errores()
      .filter((e) => e.campoId === null)
      .map((e) => e.mensaje)
      .join(' '),
  );

  constructor() {
    // Al editar, carga las fechas y los valores guardados
    effect(() => {
      const c = this.contexto.hasValue() ? this.contexto.value() : null;
      if (!c?.fechaDesde) return;
      untracked(() => {
        this.fechaDesde.set(c.fechaDesde!);
        this.fechaHasta.set(c.fechaHasta ?? '');
        this.periodo.set(!!c.fechaHasta);
        this.valores.set({ ...c.valores });
      });
    });
  }

  protected cambiarPeriodo(activo: boolean): void {
    this.periodo.set(activo);
    if (!activo) this.fechaHasta.set('');
  }

  protected guardar(): void {
    const c = this.contexto.value();
    if (!c) return;
    const campos = c.plantilla.secciones.flatMap((s) => s.campos);
    const datos = {
      inscripcionId: this.id() ? undefined : c.inscripcion?.id,
      fechaDesde: this.fechaDesde(),
      fechaHasta: this.periodo() && this.fechaHasta() ? this.fechaHasta() : null,
      valores: valoresVisibles(campos, this.valores()),
    };
    this.guardando.set(true);
    this.error.set('');
    this.errores.set([]);
    this.valoresEnviados.set({ ...this.valores() });
    const pedido = this.id()
      ? this.api.actualizarRegistro(Number(this.id()), datos)
      : this.api.crearRegistro(datos);
    pedido.subscribe({
      next: (r) => {
        this.guardando.set(false);
        void this.router.navigate(['/registros'], { queryParams: { guardado: r.numero } });
      },
      error: (e: unknown) => {
        this.guardando.set(false);
        const detalles =
          e instanceof HttpErrorResponse
            ? (e.error as { error?: { detalles?: { errores?: ErrorCampoRegistro[] } } })?.error
                ?.detalles?.errores
            : undefined;
        if (detalles?.length) {
          this.errores.set(detalles);
          this.error.set('Revisá los datos marcados.');
        } else {
          this.error.set(mensajeDeError(e));
        }
      },
    });
  }
}
