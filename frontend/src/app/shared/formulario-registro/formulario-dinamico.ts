import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import type { CampoFormulario, PlantillaFormulario } from '../../core/api/registros-modelos';
import { camposVisibles } from './visibilidad';

/**
 * Formulario dinámico de un registro: dibuja cada campo según su tipo, oculta los que no
 * cumplen su condición y muestra la ayuda ("?"). Lo usan el residente y la vista previa del editor.
 */
@Component({
  selector: 'app-formulario-dinamico',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (seccion of plantilla().secciones; track seccion.id) {
      @if (seccionVisible(seccion.campos)) {
        <fieldset class="seccion-registro">
          <legend>{{ seccion.titulo }}</legend>
          <div [class.grilla-cantidades]="deCantidades(seccion.campos)">
            @for (c of seccion.campos; track c.id) {
              @if (visibles().has(c.id)) {
                <div class="campo" [class.campo-largo]="c.tipo === 'TEXTO_LARGO'">
                  <span class="rotulo">
                    <label [for]="'campo-' + c.id">
                      {{ c.etiqueta }}{{ c.obligatorio ? ' *' : '' }}
                    </label>
                    @if (c.ayuda) {
                      <details class="ayuda">
                        <summary [attr.aria-label]="'Ayuda: ' + c.etiqueta">?</summary>
                        <span>{{ c.ayuda }}</span>
                      </details>
                    }
                  </span>
                  @switch (c.tipo) {
                    @case ('NUMERO') {
                      <input
                        [id]="'campo-' + c.id"
                        type="number"
                        inputmode="numeric"
                        min="0"
                        step="1"
                        [value]="valor(c)"
                        [disabled]="soloLectura()"
                        (input)="cambiar(c, $event)"
                      />
                    }
                    @case ('TEXTO_LARGO') {
                      <textarea
                        [id]="'campo-' + c.id"
                        rows="3"
                        maxlength="2000"
                        [value]="valor(c)"
                        [disabled]="soloLectura()"
                        (input)="cambiar(c, $event)"
                      ></textarea>
                    }
                    @case ('DESPLEGABLE') {
                      <select
                        [id]="'campo-' + c.id"
                        [value]="valor(c)"
                        [disabled]="soloLectura()"
                        (change)="cambiar(c, $event)"
                      >
                        <option value="">Elegí…</option>
                        @for (o of c.opciones; track o) {
                          <option [value]="o" [selected]="valor(c) === o">{{ o }}</option>
                        }
                      </select>
                    }
                    @case ('SI_NO') {
                      <select
                        [id]="'campo-' + c.id"
                        [value]="valor(c)"
                        [disabled]="soloLectura()"
                        (change)="cambiar(c, $event)"
                      >
                        <option value="">Elegí…</option>
                        <option value="SI" [selected]="valor(c) === 'SI'">Sí</option>
                        <option value="NO" [selected]="valor(c) === 'NO'">No</option>
                      </select>
                    }
                    @default {
                      <input
                        [id]="'campo-' + c.id"
                        maxlength="200"
                        [value]="valor(c)"
                        [disabled]="soloLectura()"
                        [attr.autocomplete]="c.sensible ? 'off' : null"
                        (input)="cambiar(c, $event)"
                      />
                    }
                  }
                  @if (errores()[c.id]; as e) {
                    <span class="error-campo">{{ e }}</span>
                  }
                </div>
              }
            }
          </div>
        </fieldset>
      }
    }
  `,
  styles: `
    .seccion-registro {
      margin: 0 0 1rem;
      padding: 1rem;
      border: 1px solid var(--borde);
      border-radius: var(--radio);
      background: var(--superficie);
    }
    legend {
      padding: 0 0.4rem;
      font-weight: 600;
    }
    .rotulo {
      display: flex;
      align-items: flex-start;
      gap: 0.4rem;
    }
    .ayuda summary {
      display: inline-grid;
      place-items: center;
      width: 1.3rem;
      height: 1.3rem;
      border-radius: 50%;
      background: var(--fondo);
      border: 1px solid var(--borde);
      font-size: 0.8rem;
      cursor: pointer;
      list-style: none;
    }
    .ayuda summary::-webkit-details-marker {
      display: none;
    }
    .ayuda span {
      display: block;
      margin-top: 0.3rem;
      font-size: 0.85rem;
      color: var(--texto-suave);
    }
    @media (min-width: 768px) {
      .grilla-cantidades {
        display: grid;
        grid-template-columns: 1fr 1fr;
        column-gap: 1rem;
      }
      .grilla-cantidades .campo-largo {
        grid-column: 1 / -1;
      }
    }
  `,
})
export class FormularioDinamico {
  readonly plantilla = input.required<PlantillaFormulario>();
  readonly valores = model<Record<string, string>>({});
  readonly errores = input<Record<number, string>>({});
  readonly soloLectura = input(false);

  private readonly campos = computed(() => this.plantilla().secciones.flatMap((s) => s.campos));
  protected readonly visibles = computed(() => camposVisibles(this.campos(), this.valores()));

  protected valor(c: CampoFormulario): string {
    return this.valores()[String(c.id)] ?? '';
  }

  protected seccionVisible(campos: CampoFormulario[]): boolean {
    return campos.some((c) => this.visibles().has(c.id));
  }

  /**
   * Una sección de cantidades (varios campos numéricos y, a lo sumo, textos largos como Observaciones)
   * se dibuja en grilla de dos columnas.
   */
  protected deCantidades(campos: CampoFormulario[]): boolean {
    return (
      campos.filter((c) => c.tipo === 'NUMERO').length >= 2 &&
      campos.every((c) => c.tipo === 'NUMERO' || c.tipo === 'TEXTO_LARGO')
    );
  }

  protected cambiar(c: CampoFormulario, evento: Event): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.valores.update((v) => ({ ...v, [String(c.id)]: valor }));
  }
}
