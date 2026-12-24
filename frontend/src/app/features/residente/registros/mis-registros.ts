import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { mensajeDeError, mensajeDeErrorBlob } from '../../../core/api/errores';
import { guardarArchivo, RegistrosApi } from '../../../core/api/registros-api';
import {
  CLASE_ESTADO,
  ETIQUETA_ESTADO,
  type EstadoRegistro,
} from '../../../core/api/registros-modelos';
import { SesionService } from '../../../core/sesion/sesion.service';
import { FechaPipe } from '../../../shared/pipes/fecha.pipe';

const FILTROS: { valor: EstadoRegistro | ''; texto: string }[] = [
  { valor: '', texto: 'Todos' },
  { valor: 'PENDIENTE', texto: 'A validar' },
  { valor: 'VALIDADO', texto: 'Validados' },
];

/** Registro de procedimientos del residente: listado con estado y acceso a cargar o corregir. */
@Component({
  selector: 'app-mis-registros',
  imports: [RouterLink, FechaPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="encabezado-pagina">
      <h1>Registro de procedimientos</h1>
      @if (datos.hasValue() && !datos.value().inscripcion.soloLectura) {
        <a class="boton" routerLink="/registros/nuevo">+ Nuevo registro</a>
      }
    </div>

    @if (datos.hasValue()) {
      @let d = datos.value();
      <p class="texto-suave">{{ d.inscripcion.etiqueta }}</p>
      @if (d.inscripcion.soloLectura) {
        <p class="aviso">
          Es un programa finalizado: podés consultar sus registros, no cargar nuevos.
        </p>
      }
    }
    @if (mensaje()) {
      <p class="exito" role="status">{{ mensaje() }}</p>
    }

    <div class="chips" role="group" aria-label="Filtrar por estado">
      @for (f of filtros; track f.valor) {
        <button
          type="button"
          class="chip"
          [class.activo]="estado() === f.valor"
          [attr.aria-pressed]="estado() === f.valor"
          (click)="estado.set(f.valor)"
        >
          {{ f.texto }}
        </button>
      }
    </div>

    @if (datos.hasValue()) {
      @let registros = datos.value().registros;
      @if (registros.length === 0) {
        <p class="vacio panel">
          {{ estado() ? 'No hay registros en este estado.' : 'Todavía no cargaste registros.' }}
        </p>
      } @else {
        @if (errorPdf()) {
          <p class="mensaje-error" role="alert">{{ errorPdf() }}</p>
        }
        <table class="tabla-responsive">
          <thead>
            <tr>
              <th>Nº</th>
              <th>Fecha</th>
              <th>Estado</th>
              <th><span class="solo-lectores">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            @for (r of registros; track r.id) {
              <tr>
                <td data-etiqueta="Nº">{{ r.numero }}</td>
                <td data-etiqueta="Fecha">
                  {{ r.fechaDesde | fecha }}
                  @if (r.fechaHasta) {
                    <div class="ayuda-campo">al {{ r.fechaHasta | fecha }}</div>
                  }
                </td>
                <td data-etiqueta="Estado">
                  <span class="estado" [class]="clase[r.estado]">{{ etiqueta[r.estado] }}</span>
                </td>
                <td data-etiqueta="Acciones">
                  <div class="acciones">
                    <a class="boton-secundario" [routerLink]="['/registros', r.id]">Ver</a>
                    <button
                      class="boton-secundario"
                      type="button"
                      [disabled]="descargando() === r.id"
                      (click)="descargar(r.id)"
                    >
                      {{ descargando() === r.id ? 'Generando…' : 'PDF' }}
                    </button>
                    @if (r.editable) {
                      <a class="boton-secundario" [routerLink]="['/registros', r.id, 'editar']"
                        >Editar</a
                      >
                    }
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    } @else if (datos.error()) {
      <p class="mensaje-error">{{ error() }}</p>
    } @else {
      <p class="texto-suave">Cargando…</p>
    }
  `,
  styles: ``,
})
export class MisRegistros {
  private readonly api = inject(RegistrosApi);
  private readonly sesion = inject(SesionService);

  protected readonly filtros = FILTROS;
  protected readonly etiqueta = ETIQUETA_ESTADO;
  protected readonly clase = CLASE_ESTADO;
  protected readonly estado = signal<EstadoRegistro | ''>('');
  /** Mensaje que deja el formulario al volver ("Registro Nº 12 guardado"). */
  private readonly guardado = inject(ActivatedRoute).snapshot.queryParamMap.get('guardado');
  protected readonly mensaje = signal(
    this.guardado ? `Registro Nº ${this.guardado} guardado. Queda a validar por el docente.` : '',
  );

  protected readonly descargando = signal<number | null>(null);
  protected readonly errorPdf = signal('');

  protected descargar(id: number): void {
    this.descargando.set(id);
    this.errorPdf.set('');
    this.api.pdfPropio(id).subscribe({
      next: (a) => {
        guardarArchivo(a);
        this.descargando.set(null);
      },
      error: async (e: unknown) => {
        this.errorPdf.set(await mensajeDeErrorBlob(e));
        this.descargando.set(null);
      },
    });
  }

  protected readonly datos = rxResource({
    params: () => ({
      inscripcionId: this.sesion.programaActual()?.inscripcionId,
      estado: this.estado(),
    }),
    stream: ({ params }) => this.api.misRegistros(params.inscripcionId, params.estado),
  });
  protected readonly error = computed(() => mensajeDeError(this.datos.error()));
}
