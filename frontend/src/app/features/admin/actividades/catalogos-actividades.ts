import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  ActividadesApi,
  type Catalogo,
  type TipoCatalogo,
} from '../../../core/api/actividades-api';
import { mensajeDeError } from '../../../core/api/errores';

/** Tipos de actividad y de asistencia del formulario de actividades académicas. */
@Component({
  selector: 'app-catalogos-actividades',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/listado-actividades" class="volver">← Actividades académicas</a>
    <h1>Tipos de actividad y asistencia</h1>

    <section class="panel seccion">
      @if (errorCatalogo()) {
        <p class="mensaje-error" role="alert">{{ errorCatalogo() }}</p>
      }
      @if (catalogos.hasValue()) {
        @let cat = catalogos.value();
        <div class="catalogos">
          @for (bloque of bloques; track bloque.catalogo) {
            @let tipos = bloque.catalogo === 'actividad' ? cat.tiposActividad : cat.tiposAsistencia;
            <div>
              <h2>{{ bloque.titulo }}</h2>
              <ul class="tipos">
                @for (t of tipos; track t.id) {
                  <li [class.inactivo]="!t.activo">
                    <input
                      [attr.aria-label]="'Nombre de ' + t.nombre"
                      [value]="t.nombre"
                      maxlength="80"
                      (change)="renombrar(bloque.catalogo, t, $any($event.target).value)"
                    />
                    <label class="casilla">
                      <input
                        type="checkbox"
                        [checked]="t.activo"
                        (change)="
                          cambiar(bloque.catalogo, t, { activo: $any($event.target).checked })
                        "
                      />
                      Activo
                    </label>
                    @if (bloque.catalogo === 'asistencia') {
                      <label class="casilla">
                        <input
                          type="radio"
                          name="por-defecto"
                          [checked]="t.esPorDefecto"
                          (change)="cambiar(bloque.catalogo, t, { esPorDefecto: true })"
                        />
                        Por defecto
                      </label>
                    }
                    <span class="ayuda-campo"
                      >{{ t.cantidad }} {{ t.cantidad === 1 ? 'uso' : 'usos' }}</span
                    >
                  </li>
                }
              </ul>
              <form class="fila" (ngSubmit)="agregar(bloque.catalogo)">
                <input
                  [name]="'nuevo-' + bloque.catalogo"
                  [attr.aria-label]="'Nuevo ' + bloque.titulo.toLowerCase()"
                  placeholder="Nuevo tipo"
                  maxlength="80"
                  [(ngModel)]="nuevo[bloque.catalogo]"
                />
                <button class="boton-secundario" type="submit">Agregar</button>
              </form>
            </div>
          }
        </div>
        <p class="ayuda-campo">
          Un tipo desactivado deja de aparecer en el formulario del residente; las actividades que
          ya lo usan lo conservan.
        </p>
      }
    </section>
  `,
  styles: `
    .seccion {
      margin-bottom: 1.5rem;
    }
    h2 {
      margin-top: 0;
      font-size: 1.1rem;
    }
    .catalogos {
      display: grid;
      gap: 1rem;
    }
    .catalogos > div {
      min-width: 0;
    }
    .tipos {
      margin: 0 0 0.75rem;
      padding: 0;
      list-style: none;
    }
    .tipos li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      padding: 0.35rem 0;
      border-bottom: 1px solid var(--borde);
    }
    .tipos li input:not([type]) {
      flex: 1 1 10rem;
      min-width: 0;
    }
    .tipos li.inactivo input:not([type]) {
      color: var(--texto-suave);
      text-decoration: line-through;
    }
    .fila {
      display: flex;
      gap: 0.5rem;
    }
    .fila input {
      flex: 1;
      min-width: 0;
    }
    @media (min-width: 1100px) {
      .catalogos {
        grid-template-columns: 1fr 1fr;
      }
    }
  `,
})
export class CatalogosActividades {
  private readonly actividadesApi = inject(ActividadesApi);

  protected readonly bloques: { catalogo: Catalogo; titulo: string }[] = [
    { catalogo: 'actividad', titulo: 'Tipos de actividad' },
    { catalogo: 'asistencia', titulo: 'Tipos de asistencia' },
  ];
  protected readonly nuevo: Record<Catalogo, string> = { actividad: '', asistencia: '' };
  protected readonly errorCatalogo = signal('');
  protected readonly catalogos = rxResource({ stream: () => this.actividadesApi.catalogos() });

  protected renombrar(catalogo: Catalogo, t: TipoCatalogo, nombre: string): void {
    if (nombre.trim() && nombre.trim() !== t.nombre)
      this.cambiar(catalogo, t, { nombre: nombre.trim() });
  }

  protected cambiar(
    catalogo: Catalogo,
    t: TipoCatalogo,
    cambio: { nombre?: string; activo?: boolean; esPorDefecto?: boolean },
  ): void {
    this.errorCatalogo.set('');
    this.actividadesApi
      .actualizarTipo(catalogo, t.id, { nombre: t.nombre, activo: t.activo, ...cambio })
      .subscribe({
        next: () => this.catalogos.reload(),
        error: (e) => {
          this.errorCatalogo.set(mensajeDeError(e));
          this.catalogos.reload();
        },
      });
  }

  protected agregar(catalogo: Catalogo): void {
    const nombre = this.nuevo[catalogo].trim();
    if (!nombre) return;
    this.errorCatalogo.set('');
    this.actividadesApi.crearTipo(catalogo, nombre).subscribe({
      next: () => {
        this.nuevo[catalogo] = '';
        this.catalogos.reload();
      },
      error: (e) => this.errorCatalogo.set(mensajeDeError(e)),
    });
  }
}
