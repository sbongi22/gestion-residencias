import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import {
  CLASE_FICHA,
  ETIQUETA_FICHA,
  type Ficha,
  type TextosFicha,
} from '../../core/api/privilegios-api';
import { FechaHoraPipe, FechaPipe } from '../pipes/fecha.pipe';

/** Ficha personal de privilegios (solo lectura): encabezado, tablas por sección y escala. */
@Component({
  selector: 'app-vista-ficha',
  imports: [FechaPipe, FechaHoraPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let f = ficha();
    <dl class="encabezado-ficha">
      <div>
        <dt>Residencia en</dt>
        <dd>{{ f.programa }}</dd>
      </div>
      <div>
        <dt>Profesional en formación</dt>
        <dd>{{ f.residente.apellidos }}, {{ f.residente.nombres }}</dd>
      </div>
      <div>
        <dt>Año de cursada</dt>
        <dd>{{ f.anio }}</dd>
      </div>
      <div>
        <dt>Período</dt>
        <dd>{{ f.ciclo.fechaInicio | fecha }} hasta {{ f.ciclo.fechaFin | fecha }}</dd>
      </div>
      <div>
        <dt>Estado</dt>
        <dd>
          <span [class]="clase[f.estado]">{{ etiqueta[f.estado] }}</span>
        </dd>
      </div>
    </dl>
    @if (f.programaMatriz !== f.programa) {
      <p class="ayuda-campo">Este año los privilegios son los de {{ f.programaMatriz }}.</p>
    }
    @if (f.motivoCambio) {
      <p class="ayuda-campo">{{ f.motivoCambio }}.</p>
    }

    @if (textos(); as t) {
      <p class="intro">{{ t.introduccion }}</p>
    }
    @for (s of f.secciones; track s.titulo) {
      <table class="tabla-ficha">
        <thead>
          <tr>
            <th>{{ s.titulo }}</th>
            <th class="nivel">Nivel de autonomía</th>
          </tr>
        </thead>
        <tbody>
          @for (i of s.items; track $index; let k = $index) {
            @if (i.subgrupo && i.subgrupo !== s.items[k - 1]?.subgrupo) {
              <tr class="subgrupo">
                <td colspan="2">{{ i.subgrupo }}</td>
              </tr>
            }
            <tr [class.modificado]="i.modificado">
              <td>
                {{ i.texto }}
                @if (i.modificado) {
                  <span class="chip-cambio">Cambió</span>
                }
              </td>
              <td class="nivel">{{ i.nivel }}</td>
            </tr>
          }
        </tbody>
      </table>
    } @empty {
      <p class="vacio">La ficha no tiene privilegios para este año.</p>
    }

    @if (textos(); as t) {
      <section class="escala">
        <strong>{{ t.escala_titulo }}</strong>
        <ol>
          @for (n of niveles; track n) {
            <li>{{ t.escala[n] }}</li>
          }
        </ol>
      </section>
    }
    @if (f.validadaPor && f.fechaValidacion) {
      <p class="ayuda-campo">
        Matriz general de {{ f.programaMatriz }} validada por {{ f.validadaPor }} el
        {{ f.fechaValidacion | fecha }}.
      </p>
    }
    @if (f.fechaFirma) {
      <p class="ayuda-campo">
        Conformidad del residente: {{ f.fechaFirma | fechaHora }}
        @if (f.conservaFirmaAnterior) {
          (Docencia actualizó la ficha después: no hizo falta volver a firmar)
        }
        @if (f.comentarioResidente) {
          · Comentario: "{{ f.comentarioResidente }}"
        }
      </p>
    }
  `,
  styles: `
    .encabezado-ficha {
      display: grid;
      gap: 0.5rem 1.5rem;
      margin: 0 0 0.75rem;
    }
    .encabezado-ficha div {
      display: grid;
    }
    dt {
      font-size: 0.8rem;
      color: var(--texto-suave);
    }
    dd {
      margin: 0;
      font-weight: 600;
    }
    .intro {
      margin: 0.75rem 0;
    }
    .tabla-ficha {
      width: 100%;
      margin-bottom: 1rem;
      border-collapse: collapse;
      background: var(--superficie);
    }
    .tabla-ficha th,
    .tabla-ficha td {
      padding: 0.45rem 0.6rem;
      border: 1px solid var(--borde);
      text-align: left;
      vertical-align: top;
    }
    .tabla-ficha th {
      background: var(--acento-suave);
    }
    .tabla-ficha .nivel {
      width: 7.5rem;
      text-align: center;
    }
    .subgrupo td {
      font-weight: 600;
      background: var(--fondo);
    }
    .modificado td {
      background: #fff8e1;
    }
    .chip-cambio {
      margin-left: 0.35rem;
      padding: 0.05rem 0.4rem;
      border-radius: 999px;
      background: #f9a825;
      color: #3e2723;
      font-size: 0.75rem;
      font-weight: 600;
    }
    .escala ol {
      margin: 0.25rem 0 0.75rem;
      padding-left: 1.4rem;
    }
    @media (min-width: 768px) {
      .encabezado-ficha {
        grid-template-columns: repeat(3, 1fr);
      }
    }
    @media (max-width: 480px) {
      .tabla-ficha .nivel {
        width: 4.5rem;
      }
    }
  `,
})
export class VistaFicha {
  readonly ficha = input.required<Ficha>();
  readonly textos = input<TextosFicha | null>(null);
  protected readonly niveles = ['1', '2', '3', '4'];
  protected readonly etiqueta = ETIQUETA_FICHA;
  protected readonly clase = CLASE_FICHA;
}
