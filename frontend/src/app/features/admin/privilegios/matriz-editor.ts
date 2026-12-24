import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { mensajeDeError, mensajeDeErrorBlob } from '../../../core/api/errores';
import { nivelValido, PrivilegiosApi, type SeccionMatriz } from '../../../core/api/privilegios-api';
import { guardarArchivo } from '../../../core/api/registros-api';
import { FechaPipe } from '../../../shared/pipes/fecha.pipe';
import { TablaMatriz } from '../../../shared/privilegios/tabla-matriz';

/**
 * Editor de la matriz de privilegios generales (Docencia), tipo planilla: filas = privilegios,
 * columnas = años. La matriz validada no se edita: se crea una versión nueva que vuelve a validarse.
 */
@Component({
  selector: 'app-matriz-editor',
  imports: [RouterLink, TablaMatriz, FechaPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/privilegios" class="volver">← Privilegios</a>

    @if (matriz.hasValue()) {
      @let m = matriz.value();
      <div class="encabezado-pagina">
        <h1>{{ m.programa.nombre }}</h1>
        <div class="acciones">
          @if (m.estado === 'VALIDADA' && m.esUltimaVersion) {
            <button class="boton" (click)="nuevaVersion(m.id)" [disabled]="trabajando()">
              Corregir (versión nueva)
            </button>
          }
          <button
            class="boton-secundario"
            (click)="pdf(m.id)"
            [disabled]="trabajando() || hayCambios()"
          >
            PDF
          </button>
        </div>
      </div>
      <p class="texto-suave">
        Privilegios generales · versión {{ m.version }}
        @if (m.programa.servicio) {
          · Servicio: {{ m.programa.servicio }}
        }
        @if (m.duracionTexto) {
          · Duración: {{ m.duracionTexto }}
        }
      </p>

      @if (m.estado === 'VALIDADA') {
        <p class="exito">Validada por {{ m.validadaPor }} el {{ m.fechaValidacion | fecha }}.</p>
      } @else if (m.editable) {
        <p class="aviso">
          En borrador: cuando termines de cargarla, un docente del programa la tiene que validar. Al
          validarla se generan (o actualizan) las fichas de los residentes.
        </p>
      } @else if (!m.esUltimaVersion) {
        <p class="aviso">Hay una versión más nueva de esta matriz.</p>
      }
      @if (mensaje()) {
        <p class="exito" role="status">{{ mensaje() }}</p>
      }
      @if (error()) {
        <p class="mensaje-error" role="alert">{{ error() }}</p>
      }

      @if (m.editable) {
        <label class="casilla">
          <input
            type="checkbox"
            [checked]="subgrupos()"
            (change)="usarSubgrupos.set($any($event.target).checked)"
          />
          Usar subgrupos (ej. Cirugía General: "Cirugías de baja complejidad")
        </label>
        <p class="ayuda-campo">
          Niveles: 1 a 4, un rango ("2-3", "3 y 4", "1, 2 y 3") o "-" si no aplica en ese año.
        </p>
        @for (s of secciones(); track $index; let i = $index) {
          <section class="panel seccion">
            <div class="cabecera-seccion">
              <input
                class="titulo-seccion"
                [attr.aria-label]="'Título de la sección ' + (i + 1)"
                [value]="s.titulo"
                placeholder="Título de la sección"
                (input)="cambiarSeccion(i, $any($event.target).value)"
              />
              <div class="acciones">
                <button
                  type="button"
                  class="boton-secundario chico"
                  (click)="moverSeccion(i, -1)"
                  [disabled]="i === 0"
                  aria-label="Subir sección"
                >
                  ↑
                </button>
                <button
                  type="button"
                  class="boton-secundario chico"
                  (click)="moverSeccion(i, 1)"
                  [disabled]="i === secciones().length - 1"
                  aria-label="Bajar sección"
                >
                  ↓
                </button>
                <button type="button" class="boton-secundario chico" (click)="quitarSeccion(i)">
                  Quitar sección
                </button>
              </div>
            </div>
            <div class="desplazable">
              <table class="planilla">
                <thead>
                  <tr>
                    @if (subgrupos()) {
                      <th class="col-subgrupo">Subgrupo</th>
                    }
                    <th>Privilegio</th>
                    @for (a of m.etiquetasAnios; track a) {
                      <th class="col-anio">{{ a }}</th>
                    }
                    <th class="col-acciones"><span class="solo-lectores">Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  @for (p of s.privilegios; track $index; let j = $index) {
                    <tr>
                      @if (subgrupos()) {
                        <td>
                          <input
                            [attr.aria-label]="'Subgrupo de la fila ' + (j + 1)"
                            [value]="p.subgrupo ?? ''"
                            (input)="
                              cambiarPrivilegio(i, j, {
                                subgrupo: $any($event.target).value || null,
                              })
                            "
                          />
                        </td>
                      }
                      <td>
                        <textarea
                          rows="2"
                          [attr.aria-label]="'Texto de la fila ' + (j + 1)"
                          [value]="p.texto"
                          (input)="cambiarPrivilegio(i, j, { texto: $any($event.target).value })"
                        ></textarea>
                      </td>
                      @for (a of m.anios; track a; let k = $index) {
                        <td class="col-anio">
                          <input
                            class="nivel"
                            [class.invalido]="!valido(p.niveles[a] ?? '')"
                            [attr.aria-label]="m.etiquetasAnios[k] + ', fila ' + (j + 1)"
                            [value]="p.niveles[a] ?? ''"
                            (input)="cambiarNivel(i, j, a, $any($event.target).value)"
                          />
                        </td>
                      }
                      <td class="col-acciones">
                        <div class="botones-fila">
                          <button
                            type="button"
                            class="boton-secundario chico"
                            (click)="moverPrivilegio(i, j, -1)"
                            [disabled]="j === 0"
                            aria-label="Subir fila"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            class="boton-secundario chico"
                            (click)="moverPrivilegio(i, j, 1)"
                            [disabled]="j === s.privilegios.length - 1"
                            aria-label="Bajar fila"
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            class="boton-secundario chico"
                            (click)="quitarPrivilegio(i, j)"
                            aria-label="Quitar fila"
                          >
                            ✕
                          </button>
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <button type="button" class="boton-secundario" (click)="agregarPrivilegio(i)">
              + Agregar privilegio
            </button>
          </section>
        }
        <button type="button" class="boton-secundario" (click)="agregarSeccion()">
          + Agregar sección
        </button>

        <div class="barra-guardar">
          <span class="ayuda-campo">
            {{
              invalidos() > 0
                ? invalidos() + ' nivel(es) inválido(s)'
                : hayCambios()
                  ? 'Hay cambios sin guardar'
                  : 'Sin cambios'
            }}
          </span>
          <button
            class="boton"
            (click)="guardar(m.id)"
            [disabled]="trabajando() || !hayCambios() || invalidos() > 0"
          >
            Guardar cambios
          </button>
        </div>
      } @else {
        <app-tabla-matriz [matriz]="m" />
      }
    } @else if (matriz.error()) {
      <p class="mensaje-error">{{ errorCarga() }}</p>
    } @else {
      <p class="texto-suave">Cargando…</p>
    }
  `,
  styles: `
    .seccion {
      margin: 1rem 0;
    }
    .cabecera-seccion {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      align-items: center;
      margin-bottom: 0.5rem;
    }
    .titulo-seccion {
      flex: 1 1 16rem;
      font-weight: 600;
    }
    .desplazable {
      overflow-x: auto;
      margin-bottom: 0.5rem;
    }
    .planilla {
      width: 100%;
      min-width: 44rem;
      border-collapse: collapse;
    }
    .planilla th,
    .planilla td {
      padding: 0.25rem;
      border: 1px solid var(--borde);
      vertical-align: top;
    }
    .planilla th {
      background: var(--acento-suave);
      text-align: left;
    }
    .planilla input,
    .planilla textarea {
      width: 100%;
      min-height: 2.2rem;
      font: inherit;
    }
    .col-subgrupo {
      width: 9rem;
    }
    .col-anio {
      width: 4rem;
      text-align: center;
    }
    .nivel {
      text-align: center;
    }
    .nivel.invalido {
      border-color: var(--peligro);
      background: #fdecea;
    }
    .col-acciones {
      width: 7.5rem;
    }
    .botones-fila {
      display: flex;
      gap: 0.25rem;
    }
    .chico {
      min-height: 2rem;
      padding: 0.15rem 0.5rem;
    }
    .barra-guardar {
      position: sticky;
      bottom: 0;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      margin: 1rem -0.5rem 0;
      padding: 0.75rem 0.5rem;
      border-top: 1px solid var(--borde);
      background: var(--fondo);
    }
  `,
})
export class MatrizEditor {
  private readonly api = inject(PrivilegiosApi);
  private readonly router = inject(Router);
  private readonly id = inject(ActivatedRoute).paramMap.pipe(map((p) => Number(p.get('id'))));

  private readonly idActual = signal(Number(inject(ActivatedRoute).snapshot.paramMap.get('id')));
  protected readonly matriz = rxResource({
    params: () => this.idActual(),
    stream: ({ params }) => this.api.matriz(params),
  });
  protected readonly errorCarga = computed(() => mensajeDeError(this.matriz.error()));
  protected readonly secciones = signal<SeccionMatriz[]>([]);
  private readonly original = signal('');
  protected readonly hayCambios = computed(
    () => JSON.stringify(this.secciones()) !== this.original(),
  );
  protected readonly invalidos = computed(
    () =>
      this.secciones()
        .flatMap((s) => s.privilegios)
        .flatMap((p) => Object.values(p.niveles))
        .filter((v) => !nivelValido(v)).length,
  );
  /** Los subgrupos son opcionales: la columna aparece si la matriz ya los tiene. */
  protected readonly usarSubgrupos = signal<boolean | null>(null);
  protected readonly subgrupos = computed(
    () =>
      this.usarSubgrupos() ?? this.secciones().some((s) => s.privilegios.some((p) => p.subgrupo)),
  );
  protected readonly trabajando = signal(false);
  protected readonly mensaje = signal('');
  protected readonly error = signal('');

  constructor() {
    this.id.pipe(takeUntilDestroyed()).subscribe((id) => this.idActual.set(id));
    effect(() => {
      if (!this.matriz.hasValue()) return;
      const m = this.matriz.value();
      const s = structuredClone(m.secciones);
      this.original.set(JSON.stringify(s));
      // Matriz nueva (programa sin documento): arranca con una sección y una fila para cargar
      this.secciones.set(
        m.editable && s.length === 0
          ? [
              {
                titulo: 'Privilegios Generales',
                privilegios: [{ texto: '', subgrupo: null, niveles: {} }],
              },
            ]
          : s,
      );
    });
  }

  protected valido(v: string): boolean {
    return nivelValido(v);
  }

  protected cambiarSeccion(i: number, titulo: string): void {
    this.editar((s) => (s[i].titulo = titulo));
  }
  protected moverSeccion(i: number, d: number): void {
    this.editar((s) => mover(s, i, d));
  }
  protected quitarSeccion(i: number): void {
    this.editar((x) => x.splice(i, 1));
  }
  protected agregarSeccion(): void {
    this.editar((s) =>
      s.push({ titulo: '', privilegios: [{ texto: '', subgrupo: null, niveles: {} }] }),
    );
  }
  protected cambiarPrivilegio(
    i: number,
    j: number,
    cambio: { texto?: string; subgrupo?: string | null },
  ): void {
    this.editar((s) => Object.assign(s[i].privilegios[j], cambio));
  }
  protected cambiarNivel(i: number, j: number, anio: string, valor: string): void {
    this.editar((s) => {
      const niveles = s[i].privilegios[j].niveles;
      if (valor.trim() === '') delete niveles[anio];
      else niveles[anio] = valor;
    });
  }
  protected moverPrivilegio(i: number, j: number, d: number): void {
    this.editar((s) => mover(s[i].privilegios, j, d));
  }
  protected quitarPrivilegio(i: number, j: number): void {
    this.editar((s) => s[i].privilegios.splice(j, 1));
  }
  protected agregarPrivilegio(i: number): void {
    const anterior = this.secciones()[i].privilegios.at(-1);
    this.editar((s) =>
      s[i].privilegios.push({ texto: '', subgrupo: anterior?.subgrupo ?? null, niveles: {} }),
    );
  }

  protected guardar(id: number): void {
    this.iniciar();
    this.api.guardarMatriz(id, this.secciones()).subscribe({
      next: () => {
        this.trabajando.set(false);
        this.mensaje.set('Matriz guardada.');
        this.matriz.reload();
      },
      error: (e) => this.fallo(mensajeDeError(e)),
    });
  }

  protected nuevaVersion(id: number): void {
    this.iniciar();
    this.api.nuevaVersion(id).subscribe({
      next: (n) => {
        this.trabajando.set(false);
        this.mensaje.set('Se creó una versión nueva en borrador: corregila y pedí que la validen.');
        void this.router.navigate(['/privilegios/matrices', n.id], { replaceUrl: true });
      },
      error: (e) => this.fallo(mensajeDeError(e)),
    });
  }

  protected pdf(id: number): void {
    this.iniciar();
    this.api.pdfMatriz(id).subscribe({
      next: (a) => {
        this.trabajando.set(false);
        guardarArchivo(a);
      },
      error: async (e: unknown) => this.fallo(await mensajeDeErrorBlob(e)),
    });
  }

  private editar(cambio: (s: SeccionMatriz[]) => unknown): void {
    const copia = structuredClone(this.secciones());
    cambio(copia);
    this.secciones.set(copia);
    this.mensaje.set('');
  }

  private iniciar(): void {
    this.trabajando.set(true);
    this.error.set('');
  }

  private fallo(mensaje: string): void {
    this.trabajando.set(false);
    this.error.set(mensaje);
  }
}

function mover<T>(lista: T[], i: number, d: number): void {
  const j = i + d;
  if (j < 0 || j >= lista.length) return;
  [lista[i], lista[j]] = [lista[j], lista[i]];
}
