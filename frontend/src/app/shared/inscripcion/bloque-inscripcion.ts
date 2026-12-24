import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import type { DatosInscripcion, Programa } from '../../core/api/modelos';
import { finPrevista, opcionesDeAnio } from './anios';

/**
 * Programa que va a cursar: programa, año de ingreso y fechas.
 * La finalización prevista se calcula sola y se puede corregir a mano.
 */
@Component({
  selector: 'app-bloque-inscripcion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="columnas">
      <div class="campo">
        <label for="programa">Programa *</label>
        <select id="programa" (change)="elegirPrograma($any($event.target).value)">
          <option value="" [selected]="!valor().programaId">Elegí…</option>
          @for (p of programas(); track p.id) {
            <option [value]="p.id" [selected]="p.id === valor().programaId">
              {{ p.nombre
              }}{{
                p.tipo === 'FELLOWSHIP'
                  ? ' (fellowship)'
                  : p.tipo === 'RESIDENCIA_POSTBASICA'
                    ? ' (postbásica)'
                    : ''
              }}
            </option>
          }
        </select>
        @if (programa()?.programaBase; as base) {
          <span class="ayuda-campo">
            Cursa
            {{
              programa()!.aniosEnProgramaBase === 1
                ? 'el primer año'
                : 'los primeros ' + programa()!.aniosEnProgramaBase + ' años'
            }}
            en {{ base.nombre }}.
          </span>
        }
        @if (errores()['programaId']; as e) {
          <span class="error-campo">{{ e }}</span>
        }
      </div>
      <div class="campo">
        <label for="anio">Año de ingreso *</label>
        <select
          id="anio"
          [disabled]="!programa()"
          (change)="cambiar({ anioActual: $any($event.target).value }, true)"
        >
          @for (o of anios(); track o.valor) {
            <option [value]="o.valor" [selected]="o.valor === valor().anioActual">
              {{ o.etiqueta }}
            </option>
          }
        </select>
        @if (errores()['anioActual']; as e) {
          <span class="error-campo">{{ e }}</span>
        }
      </div>
      <div class="campo">
        <label for="inicio">Fecha de inicio *</label>
        <input
          id="inicio"
          type="date"
          [value]="valor().fechaInicio"
          (change)="cambiar({ fechaInicio: $any($event.target).value }, true)"
        />
        @if (errores()['fechaInicio']; as e) {
          <span class="error-campo">{{ e }}</span>
        }
      </div>
      <div class="campo">
        <label for="fin">Finalización prevista *</label>
        <input
          id="fin"
          type="date"
          [value]="valor().fechaFinPrevista"
          (change)="cambiar({ fechaFinPrevista: $any($event.target).value })"
        />
        <span class="ayuda-campo"
          >Se usa en la constancia mientras la residencia está en curso.</span
        >
        @if (errores()['fechaFinPrevista']; as e) {
          <span class="error-campo">{{ e }}</span>
        }
      </div>
    </div>
  `,
})
export class BloqueInscripcion {
  readonly programas = input.required<Programa[]>();
  readonly valor = model.required<DatosInscripcion>();
  /** Errores de validación del backend, por campo. */
  readonly errores = input<Record<string, string>>({});

  protected readonly programa = computed(
    () => this.programas().find((p) => p.id === this.valor().programaId) ?? null,
  );
  protected readonly anios = computed(() =>
    this.programa() ? opcionesDeAnio(this.programa()!) : [],
  );

  protected elegirPrograma(id: string): void {
    this.cambiar({ programaId: id ? Number(id) : null, anioActual: '1' }, true);
  }

  protected cambiar(cambios: Partial<DatosInscripcion>, recalcularFin = false): void {
    const nuevo = { ...this.valor(), ...cambios };
    const p = this.programas().find((x) => x.id === nuevo.programaId);
    if (recalcularFin && p && nuevo.fechaInicio) {
      nuevo.fechaFinPrevista = finPrevista(nuevo.fechaInicio, nuevo.anioActual, p.duracionAnios);
    }
    this.valor.set(nuevo);
  }
}
