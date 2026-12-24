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
import { RouterLink } from '@angular/router';
import { CicloApi } from '../../../core/api/ciclo-api';
import { mensajeDeError } from '../../../core/api/errores';
import { FechaPipe } from '../../../shared/pipes/fecha.pipe';

/** Egreso de varios residentes juntos, con la misma fecha (el egreso nunca es automático). */
@Component({
  selector: 'app-egresos',
  imports: [RouterLink, FechaPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/ciclo-lectivo" class="volver">← Ciclo lectivo</a>
    <h1>Egresar residentes</h1>

    @if (mensaje()) {
      <p class="exito" role="status">{{ mensaje() }}</p>
    }
    @if (error()) {
      <p class="mensaje-error" role="alert">{{ error() }}</p>
    }

    @if (lista.hasValue()) {
      <div class="barra panel">
        <label class="casilla">
          <input
            type="checkbox"
            [checked]="soloUltimo()"
            (change)="soloUltimo.set($any($event.target).checked)"
          />
          Solo último año y JR
        </label>
        <input
          type="search"
          placeholder="Buscar residente o programa"
          aria-label="Buscar"
          [value]="busqueda()"
          (input)="busqueda.set($any($event.target).value)"
        />
        <div class="campo-fecha">
          <label for="fecha">Fecha de egreso</label>
          <input
            id="fecha"
            type="date"
            [max]="hoy"
            [value]="fecha()"
            (input)="fecha.set($any($event.target).value)"
          />
        </div>
        <button
          class="boton"
          (click)="dialogo().nativeElement.showModal()"
          [disabled]="elegidas().size === 0 || !fecha() || trabajando()"
        >
          Egresar {{ elegidas().size }}
        </button>
      </div>

      <table class="tabla-responsive">
        <thead>
          <tr>
            <th>
              <input
                type="checkbox"
                aria-label="Elegir todos"
                [checked]="todasElegidas()"
                (change)="elegirTodas($any($event.target).checked)"
              />
            </th>
            <th>Residente</th>
            <th>Programa</th>
            <th>Fin previsto</th>
          </tr>
        </thead>
        <tbody>
          @for (i of filas(); track i.id) {
            <tr>
              <td data-etiqueta="Egresar">
                <input
                  type="checkbox"
                  [attr.aria-label]="'Egresar a ' + i.residente.apellidos"
                  [checked]="elegidas().has(i.id)"
                  (change)="elegir(i.id, $any($event.target).checked)"
                />
              </td>
              <td data-etiqueta="Residente">
                <div>
                  {{ i.residente.apellidos }}, {{ i.residente.nombres }}
                  <div class="ayuda-campo">DNI {{ i.residente.numeroDocumento }}</div>
                </div>
              </td>
              <td data-etiqueta="Programa">{{ i.etiqueta }}</td>
              <td data-etiqueta="Fin previsto">{{ i.fechaFinPrevista | fecha }}</td>
            </tr>
          } @empty {
            <tr>
              <td colspan="4" class="vacio">No hay residentes con este filtro.</td>
            </tr>
          }
        </tbody>
      </table>
    } @else if (lista.error()) {
      <p class="mensaje-error">{{ errorCarga() }}</p>
    } @else {
      <p class="texto-suave">Cargando…</p>
    }

    <dialog #dialogoRef>
      <h2>
        ¿Egresar a {{ elegidas().size }} {{ elegidas().size === 1 ? 'residente' : 'residentes' }}?
      </h2>
      <p>
        Quedan egresados con fecha {{ fecha() | fecha }}. Siguen pudiendo descargar su constancia y
        consultar su historial.
      </p>
      <div class="acciones">
        <button class="boton" (click)="egresar()" [disabled]="trabajando()">Egresar</button>
        <button class="boton-secundario" (click)="dialogo().nativeElement.close()">Volver</button>
      </div>
    </dialog>
  `,
  styles: `
    .barra {
      display: flex;
      flex-wrap: wrap;
      align-items: end;
      gap: 0.75rem;
      margin-bottom: 1rem;
    }
    .barra input[type='search'] {
      flex: 1 1 14rem;
    }
    .campo-fecha {
      display: grid;
      gap: 0.2rem;
      font-size: 0.85rem;
    }
  `,
})
export class Egresos {
  private readonly api = inject(CicloApi);
  protected readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoRef');
  protected readonly hoy = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
  }).format(new Date());

  protected readonly soloUltimo = signal(true);
  protected readonly busqueda = signal('');
  protected readonly fecha = signal(this.hoy);
  protected readonly elegidas = signal<Set<number>>(new Set());
  protected readonly trabajando = signal(false);
  protected readonly mensaje = signal('');
  protected readonly error = signal('');

  protected readonly lista = rxResource({ stream: () => this.api.candidatasAEgreso() });
  protected readonly errorCarga = computed(() => mensajeDeError(this.lista.error()));
  protected readonly filas = computed(() => {
    const texto = this.busqueda().trim().toLowerCase();
    return (this.lista.value() ?? [])
      .filter((i) => !this.soloUltimo() || i.ultimoAnio || i.anioActual === 'JR')
      .filter(
        (i) =>
          !texto ||
          `${i.residente.apellidos} ${i.residente.nombres} ${i.residente.numeroDocumento} ${i.etiqueta}`
            .toLowerCase()
            .includes(texto),
      );
  });
  protected readonly todasElegidas = computed(
    () => this.filas().length > 0 && this.filas().every((i) => this.elegidas().has(i.id)),
  );

  protected elegir(id: number, si: boolean): void {
    const s = new Set(this.elegidas());
    if (si) s.add(id);
    else s.delete(id);
    this.elegidas.set(s);
  }

  protected elegirTodas(si: boolean): void {
    const s = new Set(this.elegidas());
    for (const i of this.filas()) {
      if (si) s.add(i.id);
      else s.delete(i.id);
    }
    this.elegidas.set(s);
  }

  protected egresar(): void {
    this.trabajando.set(true);
    this.error.set('');
    this.api.egresar([...this.elegidas()], this.fecha()).subscribe({
      next: (r) => {
        this.trabajando.set(false);
        this.dialogo().nativeElement.close();
        this.mensaje.set(
          r.egresados === 1 ? 'Se registró 1 egreso.' : `Se registraron ${r.egresados} egresos.`,
        );
        this.elegidas.set(new Set());
        this.lista.reload();
      },
      error: (e) => {
        this.trabajando.set(false);
        this.dialogo().nativeElement.close();
        this.error.set(mensajeDeError(e));
      },
    });
  }
}
