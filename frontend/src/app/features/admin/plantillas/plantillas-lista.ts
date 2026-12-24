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
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { mensajeDeError } from '../../../core/api/errores';
import { RegistrosApi } from '../../../core/api/registros-api';
import { type ResumenPlantilla } from '../../../core/api/registros-modelos';

/** Plantillas de registro: alta, duplicado y acceso al editor. */
@Component({
  selector: 'app-plantillas-lista',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="encabezado-pagina">
      <h1>Plantillas de registro</h1>
      <button class="boton" (click)="abrirNueva()">+ Nueva plantilla</button>
    </div>
    <p class="texto-suave">
      Cada programa usa su plantilla; los que no tienen una propia usan la General. Para armar una
      nueva conviene duplicar una existente y ajustarla.
    </p>

    @if (plantillas.hasValue()) {
      <table class="tabla-responsive">
        <thead>
          <tr>
            <th>Plantilla</th>
            <th>Campos</th>
            <th>Registros</th>
            <th>Programas</th>
            <th><span class="solo-lectores">Acciones</span></th>
          </tr>
        </thead>
        <tbody>
          @for (p of plantillas.value(); track p.id) {
            <tr>
              <td data-etiqueta="Plantilla">
                <a [routerLink]="['/plantillas', p.id]">{{ p.nombre }}</a>
                @if (p.esGeneral) {
                  <span class="estado estado-ok">General</span>
                }
              </td>
              <td data-etiqueta="Campos">{{ p.cantidadCampos }}</td>
              <td data-etiqueta="Registros">{{ p.cantidadRegistros }}</td>
              <td data-etiqueta="Programas" class="programas">{{ textoProgramas(p) }}</td>
              <td data-etiqueta="Acciones">
                <div class="acciones">
                  <a class="boton-secundario" [routerLink]="['/plantillas', p.id]">Editar</a>
                  <button class="boton-secundario" (click)="abrirDuplicar(p)">Duplicar</button>
                </div>
              </td>
            </tr>
          }
        </tbody>
      </table>
    } @else if (plantillas.error()) {
      <p class="mensaje-error">{{ errorCarga() }}</p>
    } @else {
      <p class="texto-suave">Cargando…</p>
    }

    <dialog #dialogoRef>
      <form (ngSubmit)="confirmar()">
        <h2>{{ origen() ? 'Duplicar "' + origen()!.nombre + '"' : 'Nueva plantilla' }}</h2>
        <div class="campo">
          <label for="nombre-plantilla">Nombre *</label>
          <input
            id="nombre-plantilla"
            name="nombre"
            [(ngModel)]="nombre"
            required
            maxlength="100"
          />
          <span class="ayuda-campo">Por ejemplo, el nombre de la especialidad.</span>
        </div>
        @if (error()) {
          <p class="mensaje-error" role="alert">{{ error() }}</p>
        }
        <div class="acciones">
          <button class="boton" type="submit" [disabled]="trabajando()">
            {{ origen() ? 'Duplicar' : 'Crear' }}
          </button>
          <button class="boton-secundario" type="button" (click)="cerrarDialogo()">Cancelar</button>
        </div>
      </form>
    </dialog>
  `,
  styles: `
    .programas {
      max-width: 22rem;
    }
    .estado {
      margin-left: 0.4rem;
    }
  `,
})
export class PlantillasLista {
  private readonly api = inject(RegistrosApi);
  private readonly router = inject(Router);
  protected readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoRef');

  protected cerrarDialogo(): void {
    this.dialogo().nativeElement.close();
  }
  protected readonly plantillas = rxResource({ stream: () => this.api.plantillas() });
  protected readonly errorCarga = computed(() => mensajeDeError(this.plantillas.error()));

  protected readonly origen = signal<ResumenPlantilla | null>(null);
  protected readonly nombre = signal('');
  protected readonly trabajando = signal(false);
  protected readonly error = signal('');

  protected textoProgramas(p: ResumenPlantilla): string {
    if (p.programas.length === 0) return '—';
    const nombres = p.programas.map((x) => x.nombre);
    return nombres.length > 4
      ? `${nombres.slice(0, 4).join(', ')} y ${nombres.length - 4} más`
      : nombres.join(', ');
  }

  protected abrirNueva(): void {
    this.abrir(null, '');
  }

  protected abrirDuplicar(p: ResumenPlantilla): void {
    this.abrir(p, '');
  }

  private abrir(origen: ResumenPlantilla | null, nombre: string): void {
    this.origen.set(origen);
    this.nombre.set(nombre);
    this.error.set('');
    this.dialogo().nativeElement.showModal();
  }

  protected confirmar(): void {
    const nombre = this.nombre().trim();
    if (nombre.length < 2) {
      this.error.set('Escribí un nombre.');
      return;
    }
    const origen = this.origen();
    this.trabajando.set(true);
    const pedido = origen
      ? this.api.duplicarPlantilla(origen.id, nombre)
      : this.api.crearPlantilla(nombre);
    pedido.subscribe({
      next: (p) => {
        this.trabajando.set(false);
        this.dialogo().nativeElement.close();
        void this.router.navigate(['/plantillas', p.id]);
      },
      error: (e) => {
        this.trabajando.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }
}
