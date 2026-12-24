import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Matriz } from '../../core/api/privilegios-api';

/** Matriz de privilegios generales en solo lectura: una fila por privilegio, una columna por año. */
@Component({
  selector: 'app-tabla-matriz',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let m = matriz();
    <section class="panel referencia" aria-label="Referencia de autonomía">
      <strong>Referencia de autonomía</strong>
      <p>{{ m.escala.introduccion }}</p>
      @for (g of grupos(); track g.nombre) {
        <p class="grupo">{{ g.nombre }}</p>
        <ul>
          @for (n of g.niveles; track n) {
            <li>
              <strong>{{ n }}</strong> = {{ m.escala.niveles[n] }}
            </li>
          }
        </ul>
      }
    </section>
    <div class="desplazable">
      @for (s of m.secciones; track $index) {
        <table class="tabla-matriz">
          <thead>
            <tr>
              <th>{{ s.titulo }}</th>
              @for (a of m.etiquetasAnios; track a) {
                <th class="anio">{{ a }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (p of s.privilegios; track $index; let k = $index) {
              @if (p.subgrupo && p.subgrupo !== s.privilegios[k - 1]?.subgrupo) {
                <tr class="subgrupo">
                  <td [attr.colspan]="m.anios.length + 1">{{ p.subgrupo }}</td>
                </tr>
              }
              <tr>
                <td>{{ p.texto }}</td>
                @for (a of m.anios; track a) {
                  <td class="anio">{{ p.niveles[a] || '-' }}</td>
                }
              </tr>
            }
          </tbody>
        </table>
      } @empty {
        <p class="vacio panel">La matriz todavía no tiene privilegios cargados.</p>
      }
    </div>
  `,
  styles: `
    .referencia {
      margin-bottom: 1rem;
      font-size: 0.9rem;
    }
    .referencia p {
      margin: 0.35rem 0;
    }
    .referencia .grupo {
      font-weight: 600;
    }
    .referencia ul {
      margin: 0 0 0.5rem;
      padding-left: 1.1rem;
    }
    .desplazable {
      overflow-x: auto;
    }
    /* En celular entran todas las columnas de años: letra y celdas más chicas */
    .tabla-matriz {
      width: 100%;
      margin-bottom: 1rem;
      border-collapse: collapse;
      background: var(--superficie);
      font-size: 0.85rem;
    }
    th,
    td {
      padding: 0.35rem 0.4rem;
      border: 1px solid var(--borde);
      text-align: left;
      vertical-align: top;
      overflow-wrap: anywhere;
    }
    th {
      background: var(--acento-suave);
    }
    .anio {
      width: 2.4rem;
      text-align: center;
      overflow-wrap: normal;
    }
    @media (min-width: 768px) {
      .tabla-matriz {
        font-size: 1rem;
      }
      th,
      td {
        padding: 0.45rem 0.6rem;
      }
      .anio {
        width: 3.2rem;
      }
    }
    .subgrupo td {
      font-weight: 600;
      background: var(--fondo);
    }
  `,
})
export class TablaMatriz {
  readonly matriz = input.required<Matriz>();
  protected readonly grupos = computed(() =>
    Object.entries(this.matriz().escala.grupos).map(([nombre, niveles]) => ({
      nombre,
      niveles: niveles.map(String),
    })),
  );
}
