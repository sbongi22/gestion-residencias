import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  type ElementRef,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { mensajeDeError } from '../../../core/api/errores';
import { EvaluacionesApi } from '../../../core/api/evaluaciones-api';
import type { Criterio, FormularioEvaluacion } from '../../../core/api/evaluaciones-modelos';
import { VistaEvaluacion } from '../../../shared/evaluacion/vista-evaluacion';

interface Respuesta {
  opcionId: number | null;
  realizado: boolean | null;
}

/**
 * Formulario del docente: datos del residente, un panel desplegable por
 * criterio con "Seleccione una respuesta", textos y el puntaje total en vivo. El puntaje que
 * queda guardado lo calcula el backend.
 */
@Component({
  selector: 'app-evaluacion-formulario',
  imports: [RouterLink, VistaEvaluacion],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './evaluacion-formulario.html',
  styleUrl: './evaluacion-formulario.css',
})
export class EvaluacionFormulario {
  private readonly api = inject(EvaluacionesApi);
  private readonly router = inject(Router);
  private readonly confirmacion = viewChild<ElementRef<HTMLDialogElement>>('confirmacion');

  readonly periodoId = input.required<string>();
  readonly inscripcionId = input.required<string>();

  protected readonly respuestas = signal<Record<number, Respuesta>>({});
  protected readonly fortalezas = signal('');
  protected readonly debilidades = signal('');
  protected readonly planMejoras = signal('');
  protected readonly guardando = signal(false);
  protected readonly mensaje = signal('');
  protected readonly error = signal('');
  protected readonly faltan = signal<string[]>([]);
  /** Al abrir: desplegados los criterios sin responder (después cada panel queda como lo deje el docente). */

  protected readonly datos = rxResource<FormularioEvaluacion, { p: number; i: number }>({
    params: () => ({ p: Number(this.periodoId()), i: Number(this.inscripcionId()) }),
    stream: ({ params }) => this.api.formulario(params.p, params.i),
  });
  protected readonly errorCarga = computed(() => mensajeDeError(this.datos.error()));

  protected readonly criterios = computed(() =>
    this.datos.hasValue() ? this.datos.value().criterios : [],
  );
  protected readonly puntajeMaximo = computed(() =>
    this.criterios()
      .filter((c) => c.tipo === 'ESCALA')
      .reduce((t, c) => t + Math.max(0, ...c.opciones.map((o) => o.puntos)), 0),
  );
  /** Suma en vivo (solo para mostrar). */
  protected readonly puntaje = computed(() =>
    this.criterios().reduce((total, c) => total + (this.opcionElegida(c)?.puntos ?? 0), 0),
  );
  protected readonly respondidos = computed(
    () =>
      this.criterios().filter((c) => {
        const r = this.respuestas()[c.id];
        return c.tipo === 'ESCALA'
          ? !!r?.opcionId
          : r?.realizado !== null && r?.realizado !== undefined;
      }).length,
  );

  constructor() {
    // Carga lo guardado en el borrador
    effect(() => {
      if (!this.datos.hasValue()) return;
      const { evaluacion: e } = this.datos.value();
      untracked(() => {
        const r: Record<number, Respuesta> = {};
        for (const c of e?.criterios ?? [])
          r[c.id] = { opcionId: c.opcionId, realizado: c.realizado };
        this.respuestas.set(r);
        this.fortalezas.set(e?.fortalezas ?? '');
        this.debilidades.set(e?.debilidades ?? '');
        this.planMejoras.set(e?.planMejoras ?? '');
      });
    });
  }

  protected opcionElegida(c: Criterio) {
    const id = this.respuestas()[c.id]?.opcionId;
    return id ? (c.opciones.find((o) => o.id === id) ?? null) : null;
  }

  protected respondido(c: Criterio): boolean {
    return c.tipo === 'ESCALA' ? !!this.opcionElegida(c) : this.realizado(c) !== '';
  }

  protected realizado(c: Criterio): string {
    const r = this.respuestas()[c.id]?.realizado;
    return r === true ? 'SI' : r === false ? 'NO' : '';
  }

  protected elegirOpcion(c: Criterio, valor: string): void {
    this.cambiar(c.id, { opcionId: valor ? Number(valor) : null, realizado: null });
  }

  protected elegirRealizado(c: Criterio, valor: string): void {
    this.cambiar(c.id, { opcionId: null, realizado: valor === '' ? null : valor === 'SI' });
  }

  private cambiar(id: number, r: Respuesta): void {
    this.respuestas.update((actual) => ({ ...actual, [id]: r }));
    this.mensaje.set('');
    this.faltan.set([]);
  }

  protected pedirEnvio(): void {
    this.error.set('');
    const faltan = [
      ...this.criterios()
        .filter((c) =>
          c.tipo === 'ESCALA' ? !this.respuestas()[c.id]?.opcionId : this.realizado(c) === '',
        )
        .map((c) => `${c.numero}. ${c.titulo}`),
      ...(this.fortalezas().trim() ? [] : ['Fortalezas']),
      ...(this.debilidades().trim() ? [] : ['Debilidades']),
      ...(this.planMejoras().trim() ? [] : ['Plan de mejoras']),
    ];
    if (faltan.length > 0) {
      this.faltan.set(faltan);
      return;
    }
    this.confirmacion()?.nativeElement.showModal();
  }

  protected cerrarConfirmacion(): void {
    this.confirmacion()?.nativeElement.close();
  }

  protected guardar(enviar: boolean): void {
    const d = this.datos.value();
    if (!d) return;
    this.cerrarConfirmacion();
    this.guardando.set(true);
    this.error.set('');
    this.mensaje.set('');
    this.api
      .guardar({
        periodoId: d.turno.id,
        inscripcionId: Number(this.inscripcionId()),
        respuestas: Object.entries(this.respuestas()).map(([criterioId, r]) => ({
          criterioId: Number(criterioId),
          ...r,
        })),
        fortalezas: this.fortalezas() || null,
        debilidades: this.debilidades() || null,
        planMejoras: this.planMejoras() || null,
        enviar,
      })
      .subscribe({
        next: () => {
          this.guardando.set(false);
          if (enviar) {
            void this.router.navigate(['/evaluaciones'], { queryParams: { turno: d.turno.id } });
          } else {
            this.mensaje.set('Borrador guardado. Podés seguir completándola cuando quieras.');
          }
        },
        error: (e: unknown) => {
          this.guardando.set(false);
          const faltan =
            e instanceof HttpErrorResponse
              ? (e.error as { error?: { detalles?: { faltan?: string[] } } })?.error?.detalles
                  ?.faltan
              : undefined;
          if (faltan?.length) this.faltan.set(faltan);
          this.error.set(mensajeDeError(e));
        },
      });
  }
}
