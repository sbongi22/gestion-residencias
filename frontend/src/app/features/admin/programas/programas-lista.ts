import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AdminApi } from '../../../core/api/admin-api';
import { mensajeDeError } from '../../../core/api/errores';
import { ETIQUETA_TIPO, type Programa } from '../../../core/api/modelos';

@Component({
  selector: 'app-programas-lista',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="encabezado-pagina">
      <h1>Programas</h1>
      <a routerLink="/programas/nuevo" class="boton">Nuevo programa</a>
    </div>

    <div class="filtros">
      <input
        type="search"
        placeholder="Buscar por nombre"
        aria-label="Buscar"
        [(ngModel)]="texto"
      />
      <select aria-label="Tipo" [(ngModel)]="tipo">
        <option value="">Todos los tipos</option>
        <option value="RESIDENCIA_BASICA">Residencias básicas</option>
        <option value="RESIDENCIA_POSTBASICA">Residencias postbásicas</option>
        <option value="FELLOWSHIP">Fellowships</option>
      </select>
      <select aria-label="Docentes" [(ngModel)]="docentes">
        <option value="">Con y sin docentes</option>
        <option value="sin">Sin docentes asignados</option>
      </select>
    </div>

    @if (datos(); as d) {
      @if (d.error) {
        <p class="mensaje-error">{{ d.error }}</p>
      } @else {
        <table class="tabla-responsive">
          <thead>
            <tr>
              <th>Programa</th>
              <th>Tipo</th>
              <th>Duración</th>
              <th>Primer año en</th>
              <th>Docentes</th>
              <th>Activos</th>
              <th><span class="solo-lectores">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            @for (p of filtrados(); track p.id) {
              <tr [class.inactivo]="!p.activo">
                <td data-etiqueta="Programa">
                  {{ p.nombre }}
                  @if (!p.activo) {
                    <span class="estado estado-inactivo">Inactivo</span>
                  }
                </td>
                <td data-etiqueta="Tipo">{{ etiquetaTipo[p.tipo] }}</td>
                <td data-etiqueta="Duración">
                  {{ p.duracionAnios }} {{ p.duracionAnios === 1 ? 'año' : 'años'
                  }}{{ p.tieneJefeResidentes ? ' + JR' : '' }}
                </td>
                <td data-etiqueta="Primer año en">{{ p.programaBase?.nombre ?? '—' }}</td>
                <td data-etiqueta="Docentes">{{ p.docentes.length || '—' }}</td>
                <td data-etiqueta="Inscripciones activas">{{ p.inscripcionesActivas }}</td>
                <td data-etiqueta="">
                  <a [routerLink]="['/programas', p.id]" class="boton-secundario">Ver</a>
                </td>
              </tr>
            } @empty {
              <tr>
                <td class="vacio" colspan="7">No hay programas con esos filtros.</td>
              </tr>
            }
          </tbody>
        </table>
        <p class="paginacion">{{ filtrados().length }} programas</p>
      }
    } @else {
      <p class="texto-suave">Cargando…</p>
    }
  `,
  styles: '.inactivo { opacity: 0.65; }',
})
export class ProgramasLista {
  protected readonly etiquetaTipo = ETIQUETA_TIPO;
  protected readonly texto = signal('');
  protected readonly tipo = signal('');
  protected readonly docentes = signal('');

  protected readonly datos = toSignal(
    inject(AdminApi)
      .programas()
      .pipe(
        map((programas) => ({ programas, error: '' })),
        catchError((e) => of({ programas: [] as Programa[], error: mensajeDeError(e) })),
      ),
  );

  /** Son pocas decenas de programas: se filtran en el navegador. */
  protected readonly filtrados = computed(() => {
    const q = this.texto().trim().toLowerCase();
    return (this.datos()?.programas ?? []).filter(
      (p) =>
        (!q || p.nombre.toLowerCase().includes(q)) &&
        (!this.tipo() || p.tipo === this.tipo()) &&
        (this.docentes() !== 'sin' || p.docentes.length === 0),
    );
  });
}
