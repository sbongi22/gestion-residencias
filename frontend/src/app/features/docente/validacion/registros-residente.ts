import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { mensajeDeError } from '../../../core/api/errores';
import { RegistrosApi } from '../../../core/api/registros-api';
import {
  CLASE_ESTADO,
  ETIQUETA_ESTADO,
  type DetalleRegistro,
  type EstadoRegistro,
} from '../../../core/api/registros-modelos';
import { DetalleRegistroVista } from '../../../shared/formulario-registro/detalle-registro';
import { FechaPipe } from '../../../shared/pipes/fecha.pipe';

const FILTROS: { valor: EstadoRegistro | ''; texto: string }[] = [
  { valor: 'PENDIENTE', texto: 'Falta validar' },
  { valor: 'VALIDADO', texto: 'Validados' },
  { valor: '', texto: 'Todos' },
];

/** Registros de un residente: validación múltiple o de a uno desde el detalle. */
@Component({
  selector: 'app-registros-residente',
  imports: [RouterLink, FechaPipe, DetalleRegistroVista],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/validacion" class="volver">← Validación de registros</a>
    @if (datos.hasValue()) {
      @let r = datos.value().residente;
      <h1>{{ r.apellidos }}, {{ r.nombres }}</h1>
      <p class="texto-suave">
        DNI {{ r.numeroDocumento }} ·
        {{
          r.faltaValidar === 1
            ? '1 registro falta validar'
            : r.faltaValidar + ' registros faltan validar'
        }}
      </p>
    } @else {
      <h1>Registros del residente</h1>
    }

    @if (mensaje()) {
      <p class="exito" role="status">{{ mensaje() }}</p>
    }
    @if (error()) {
      <p class="mensaje-error" role="alert">{{ error() }}</p>
    }

    <div class="chips" role="group" aria-label="Filtrar por estado">
      @for (f of filtros; track f.valor) {
        <button
          type="button"
          class="chip"
          [class.activo]="estado() === f.valor"
          [attr.aria-pressed]="estado() === f.valor"
          (click)="cambiarEstado(f.valor)"
        >
          {{ f.texto }}
        </button>
      }
    </div>

    @if (datos.hasValue()) {
      @let registros = datos.value().registros;
      @if (registros.length === 0) {
        <p class="vacio panel">No hay registros {{ estado() ? 'en este estado' : '' }}.</p>
      } @else {
        @if (pendientes().length > 0) {
          <div class="barra-validar">
            <label class="casilla">
              <input type="checkbox" [checked]="todosElegidos()" (change)="alternarTodos()" />
              Elegir todos los pendientes
            </label>
            <button
              class="boton"
              (click)="validarSeleccionados()"
              [disabled]="seleccion().size === 0 || trabajando()"
            >
              Validar seleccionados ({{ seleccion().size }})
            </button>
          </div>
        }
        <table class="tabla-responsive">
          <thead>
            <tr>
              <th><span class="solo-lectores">Elegir</span></th>
              <th>Nº</th>
              <th>Fecha</th>
              <th>Estado</th>
              <th><span class="solo-lectores">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            @for (reg of registros; track reg.id) {
              <tr>
                <td data-etiqueta="Elegir">
                  @if (reg.estado === 'PENDIENTE') {
                    <input
                      type="checkbox"
                      [attr.aria-label]="'Elegir registro Nº ' + reg.numero"
                      [checked]="seleccion().has(reg.id)"
                      (change)="alternar(reg.id)"
                    />
                  }
                </td>
                <td data-etiqueta="Nº">{{ reg.numero }}</td>
                <td data-etiqueta="Fecha">
                  {{ reg.fechaDesde | fecha }}
                  @if (reg.fechaHasta) {
                    <div class="ayuda-campo">al {{ reg.fechaHasta | fecha }}</div>
                  }
                </td>
                <td data-etiqueta="Estado">
                  <span class="estado" [class]="clase[reg.estado]">{{ etiqueta[reg.estado] }}</span>
                </td>
                <td data-etiqueta="Acciones">
                  <button class="boton-secundario" (click)="abrir(reg.id)">Ver</button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    } @else if (datos.error()) {
      <p class="mensaje-error">{{ errorCarga() }}</p>
    } @else {
      <p class="texto-suave">Cargando…</p>
    }

    <dialog #dialogoRef class="dialogo-registro" (close)="cerrado()">
      @if (detalle(); as d) {
        <h2>Registro Nº {{ d.numero }}</h2>
        <app-detalle-registro [registro]="d" />

        @if (errorDialogo()) {
          <p class="mensaje-error" role="alert">{{ errorDialogo() }}</p>
        }
        <div class="acciones">
          @if (d.estado === 'PENDIENTE') {
            <button class="boton" (click)="validarUno(d)" [disabled]="trabajando()">Validar</button>
          }
          <button class="boton-secundario" (click)="cerrar()">Cerrar</button>
        </div>
      } @else if (errorDialogo()) {
        <p class="mensaje-error">{{ errorDialogo() }}</p>
        <button class="boton-secundario" (click)="cerrar()">Cerrar</button>
      } @else {
        <p class="texto-suave">Cargando…</p>
      }
    </dialog>
  `,
  styles: `
    .barra-validar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      margin-bottom: 0.75rem;
    }
    .dialogo-registro {
      width: min(100% - 1rem, 640px);
      max-height: calc(100dvh - 2rem);
    }
    .acciones {
      margin-top: 1rem;
    }
  `,
})
export class RegistrosResidente {
  private readonly api = inject(RegistrosApi);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoRef');

  readonly residenteId = input.required<string>();

  protected readonly filtros = FILTROS;
  protected readonly etiqueta = ETIQUETA_ESTADO;
  protected readonly clase = CLASE_ESTADO;
  protected readonly estado = signal<EstadoRegistro | ''>('PENDIENTE');
  protected readonly seleccion = signal<Set<number>>(new Set());
  protected readonly trabajando = signal(false);
  protected readonly mensaje = signal('');
  protected readonly error = signal('');
  protected readonly detalle = signal<DetalleRegistro | null>(null);
  protected readonly errorDialogo = signal('');

  protected readonly datos = rxResource({
    params: () => ({ id: Number(this.residenteId()), estado: this.estado() }),
    stream: ({ params }) => this.api.registrosDeResidente(params.id, params.estado),
  });
  protected readonly errorCarga = computed(() => mensajeDeError(this.datos.error()));
  protected readonly pendientes = computed(() =>
    (this.datos.hasValue() ? this.datos.value().registros : []).filter(
      (r) => r.estado === 'PENDIENTE',
    ),
  );
  protected readonly todosElegidos = computed(
    () =>
      this.pendientes().length > 0 && this.pendientes().every((r) => this.seleccion().has(r.id)),
  );

  protected cambiarEstado(estado: EstadoRegistro | ''): void {
    this.estado.set(estado);
    this.seleccion.set(new Set());
  }

  protected alternar(id: number): void {
    this.seleccion.update((s) => {
      const nueva = new Set(s);
      if (nueva.has(id)) nueva.delete(id);
      else nueva.add(id);
      return nueva;
    });
  }

  protected alternarTodos(): void {
    this.seleccion.set(
      this.todosElegidos() ? new Set() : new Set(this.pendientes().map((r) => r.id)),
    );
  }

  protected validarSeleccionados(): void {
    this.validar([...this.seleccion()]);
  }

  protected abrir(id: number): void {
    this.detalle.set(null);
    this.errorDialogo.set('');
    this.dialogo().nativeElement.showModal();
    this.api.registroParaValidar(id).subscribe({
      next: (d) => this.detalle.set(d),
      error: (e) => this.errorDialogo.set(mensajeDeError(e)),
    });
  }

  protected cerrar(): void {
    this.dialogo().nativeElement.close();
  }

  protected cerrado(): void {
    this.detalle.set(null);
  }

  protected validarUno(d: DetalleRegistro): void {
    this.validar([d.id], () => this.cerrar());
  }

  private validar(ids: number[], luego?: () => void): void {
    this.trabajando.set(true);
    this.error.set('');
    this.mensaje.set('');
    this.api.validar(ids).subscribe({
      next: (r) => {
        this.trabajando.set(false);
        luego?.();
        this.mensaje.set(
          r.validados === 1 ? 'Se validó 1 registro.' : `Se validaron ${r.validados} registros.`,
        );
        this.recargar();
      },
      error: (e) => {
        this.trabajando.set(false);
        if (luego) this.errorDialogo.set(mensajeDeError(e));
        else this.error.set(mensajeDeError(e));
      },
    });
  }

  private recargar(): void {
    this.seleccion.set(new Set());
    this.datos.reload();
  }
}
