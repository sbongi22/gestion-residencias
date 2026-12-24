import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, debounceTime, map, of, startWith, switchMap } from 'rxjs';
import { AdminApi } from '../../../core/api/admin-api';
import { mensajeDeError } from '../../../core/api/errores';
import { ETIQUETA_ROL, type Rol } from '../../../core/sesion/rol';
import {
  ETIQUETA_ESTADO_CUENTA,
  type Pagina,
  type UsuarioListado,
} from '../../../core/api/modelos';

interface Filtros {
  q: string;
  programaId: string;
  rol: string;
  activo: string;
  pagina: number;
}

@Component({
  selector: 'app-usuarios-lista',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="encabezado-pagina">
      <h1>Usuarios</h1>
      <div class="acciones">
        <a routerLink="/usuarios/importar" class="boton-secundario">Importar CSV</a>
        <a routerLink="/usuarios/nuevo" class="boton">Nuevo usuario</a>
      </div>
    </div>

    <div class="filtros filtros-4">
      <input
        type="search"
        placeholder="Buscar por apellido, nombre o DNI"
        aria-label="Buscar"
        [ngModel]="filtros().q"
        (ngModelChange)="cambiar({ q: $event })"
      />
      <select
        aria-label="Especialidad"
        [ngModel]="filtros().programaId"
        (ngModelChange)="cambiar({ programaId: $event })"
      >
        <option value="">Todas las especialidades</option>
        @for (p of programas(); track p.id) {
          <option [value]="p.id">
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
      <select aria-label="Rol" [ngModel]="filtros().rol" (ngModelChange)="cambiar({ rol: $event })">
        <option value="">Todos los roles</option>
        <option value="RESIDENTE">Residentes y fellows</option>
        <option value="DOCENTE">Docentes</option>
        <option value="ADMIN">Admin</option>
      </select>
      <select
        aria-label="Cuenta"
        [ngModel]="filtros().activo"
        (ngModelChange)="cambiar({ activo: $event })"
      >
        <option value="">Activos e inactivos</option>
        <option value="true">Activos</option>
        <option value="false">Desactivados</option>
      </select>
    </div>

    @if (resultado(); as r) {
      @if (r.error) {
        <p class="mensaje-error">{{ r.error }}</p>
      } @else if (r.pagina.items.length === 0) {
        <p class="vacio panel">No hay usuarios con esos filtros.</p>
      } @else {
        <table class="tabla-responsive">
          <thead>
            <tr>
              <th>DNI</th>
              <th>Apellido y nombre</th>
              <th>Rol</th>
              <th>Especialidad</th>
              <th>Cuenta</th>
              <th><span class="solo-lectores">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            @for (u of r.pagina.items; track u.id) {
              <tr>
                <td data-etiqueta="DNI">{{ u.numeroDocumento }}</td>
                <td data-etiqueta="Nombre">{{ u.apellidos }}, {{ u.nombres }}</td>
                <td data-etiqueta="Rol">{{ roles(u) }}</td>
                <td data-etiqueta="Especialidad">{{ u.especialidad ?? '—' }}</td>
                <td data-etiqueta="Cuenta">
                  <span [class]="claseEstado(u)">{{ etiquetaEstado[u.estadoCuenta] }}</span>
                </td>
                <td data-etiqueta="">
                  <a [routerLink]="['/usuarios', u.id]" class="boton-secundario">Ver</a>
                </td>
              </tr>
            }
          </tbody>
        </table>
        <div class="paginacion">
          <span>{{ r.pagina.total }} {{ r.pagina.total === 1 ? 'usuario' : 'usuarios' }}</span>
          <div class="acciones">
            <button
              class="boton-secundario"
              [disabled]="filtros().pagina === 1"
              (click)="irAPagina(-1)"
            >
              Anterior
            </button>
            <button
              class="boton-secundario"
              [disabled]="filtros().pagina * r.pagina.porPagina >= r.pagina.total"
              (click)="irAPagina(1)"
            >
              Siguiente
            </button>
          </div>
        </div>
      }
    } @else {
      <p class="texto-suave">Cargando…</p>
    }
  `,
})
export class UsuariosLista {
  private readonly api = inject(AdminApi);
  protected readonly etiquetaEstado = ETIQUETA_ESTADO_CUENTA;

  /** "Residente", "Docente", "Admin" o varios ("Residente · Docente" para el jefe de residentes). */
  protected roles(u: UsuarioListado): string {
    const orden: Rol[] = ['RESIDENTE', 'DOCENTE', 'ADMIN'];
    return orden
      .filter((r) => u.roles.some((x) => x.rol === r))
      .map((r) => ETIQUETA_ROL[r])
      .join(' · ');
  }
  protected readonly programas = toSignal(this.api.programas(), { initialValue: [] });
  protected readonly filtros = signal<Filtros>({
    q: '',
    programaId: '',
    rol: '',
    activo: '',
    pagina: 1,
  });

  protected readonly resultado = toSignal(
    toObservable(this.filtros).pipe(
      debounceTime(250),
      switchMap((f) =>
        this.api.usuarios({ ...f, porPagina: 20 }).pipe(
          map((pagina) => ({ pagina, error: '' })),
          catchError((e) =>
            of({
              pagina: { items: [], total: 0 } as unknown as Pagina<UsuarioListado>,
              error: mensajeDeError(e),
            }),
          ),
          startWith(undefined),
        ),
      ),
    ),
  );

  protected cambiar(cambios: Partial<Filtros>): void {
    this.filtros.update((f) => ({ ...f, ...cambios, pagina: 1 }));
  }

  protected irAPagina(delta: number): void {
    this.filtros.update((f) => ({ ...f, pagina: f.pagina + delta }));
  }

  protected claseEstado(u: UsuarioListado): string {
    return {
      ACTIVA: 'estado estado-ok',
      PENDIENTE_ACTIVACION: 'estado estado-pendiente',
      DESACTIVADA: 'estado estado-inactivo',
    }[u.estadoCuenta];
  }
}
