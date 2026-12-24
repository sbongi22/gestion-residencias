import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  type OnInit,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { map, startWith } from 'rxjs';
import { AdminApi } from '../../../core/api/admin-api';
import { erroresPorCampo, mensajeDeError } from '../../../core/api/errores';
import type {
  Programa,
  ProgramaFormulario as DatosPrograma,
  TipoPrograma,
} from '../../../core/api/modelos';

/** Alta y edición de un programa. Los docentes se muestran, pero se asignan desde cada usuario. */
@Component({
  selector: 'app-programa-formulario',
  imports: [ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/programas" class="volver">← Programas</a>
    <h1>{{ id() ? (programa()?.nombre ?? 'Programa') : 'Nuevo programa' }}</h1>

    @if (aviso()) {
      <p class="exito" role="status">{{ aviso() }}</p>
    }

    <form class="formulario" [formGroup]="form" (ngSubmit)="guardar()" novalidate>
      <fieldset>
        <legend>Datos del programa</legend>
        <div class="columnas">
          <div class="campo">
            <label for="nombre">Nombre *</label>
            <input id="nombre" formControlName="nombre" />
            @if (error('nombre'); as e) {
              <span class="error-campo">{{ e }}</span>
            }
          </div>
          <div class="campo">
            <label for="tipo">Tipo *</label>
            <select id="tipo" formControlName="tipo">
              <option value="RESIDENCIA_BASICA">Residencia básica</option>
              <option value="RESIDENCIA_POSTBASICA">Residencia postbásica</option>
              <option value="FELLOWSHIP">Fellowship</option>
            </select>
          </div>
          <div class="campo">
            <label for="duracion">Duración (años) *</label>
            <input id="duracion" type="number" min="1" max="10" formControlName="duracionAnios" />
            @if (error('duracionAnios'); as e) {
              <span class="error-campo">{{ e }}</span>
            }
          </div>
          <div class="campo">
            <label for="servicio">Servicio</label>
            <input id="servicio" formControlName="servicio" />
            <span class="ayuda-campo">Se imprime en la matriz de privilegios.</span>
          </div>
        </div>
        @if (!esFellowship()) {
          <label class="casilla">
            <input type="checkbox" formControlName="tieneJefeResidentes" />
            Tiene jefe de residentes (un año más después del último)
          </label>
        }
        <label class="casilla">
          <input type="checkbox" formControlName="activo" />
          Programa activo
        </label>
        @if (error('tieneJefeResidentes'); as e) {
          <span class="error-campo">{{ e }}</span>
        }
      </fieldset>

      @if (!esFellowship()) {
        <fieldset>
          <legend>Primer año en otro programa</legend>
          <p class="ayuda-campo" style="margin-top: 0">
            Por ejemplo, Cardiología cursa R1 en Clínica Médica: durante ese año lo evalúan y le
            validan los registros los docentes de Clínica Médica.
          </p>
          <div class="columnas">
            <div class="campo">
              <label for="base">Programa base</label>
              <select id="base" formControlName="programaBaseId">
                <option [ngValue]="null">No (cursa todo en su programa)</option>
                @for (p of posiblesBases(); track p.id) {
                  <option [ngValue]="p.id">{{ p.nombre }}</option>
                }
              </select>
              @if (error('programaBaseId'); as e) {
                <span class="error-campo">{{ e }}</span>
              }
            </div>
            @if (form.controls.programaBaseId.value) {
              <div class="campo">
                <label for="aniosBase">Años en el programa base</label>
                <input id="aniosBase" type="number" min="1" formControlName="aniosEnProgramaBase" />
                @if (error('aniosEnProgramaBase'); as e) {
                  <span class="error-campo">{{ e }}</span>
                }
              </div>
            }
          </div>
        </fieldset>
      }

      <fieldset>
        <legend>Constancia</legend>
        <div class="campo">
          <label for="denominacion">Denominación en la constancia</label>
          <input
            id="denominacion"
            formControlName="denominacionConstancia"
            [placeholder]="denominacionSugerida()"
          />
          <span class="ayuda-campo">Si queda vacía se usa: "{{ denominacionSugerida() }}".</span>
        </div>
      </fieldset>

      @if (mensaje()) {
        <p class="mensaje-error" role="alert">{{ mensaje() }}</p>
      }
      <div class="acciones">
        <button class="boton" type="submit" [disabled]="guardando()">
          {{ guardando() ? 'Guardando…' : 'Guardar' }}
        </button>
      </div>
    </form>

    @if (programa(); as p) {
      <section class="seccion">
        <h2>Docentes del programa</h2>
        <p class="ayuda-campo">
          Validan los registros y evalúan a los residentes del programa. Se asignan desde cada
          usuario (alta o edición), en "Programas donde es docente".
        </p>
        <div class="panel">
          @if (p.docentes.length === 0) {
            <p class="texto-suave">Todavía no hay docentes asignados.</p>
          } @else {
            <ul class="lista-docentes">
              @for (d of p.docentes; track d.id) {
                <li>
                  <a [routerLink]="['/usuarios', d.id]">{{ d.apellidos }}, {{ d.nombres }}</a>
                </li>
              }
            </ul>
          }
        </div>
      </section>
    }
  `,
})
export class ProgramaFormulario implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly router = inject(Router);

  readonly id = input<string>();

  protected readonly programa = signal<Programa | null>(null);
  protected readonly todos = signal<Programa[]>([]);
  protected readonly guardando = signal(false);
  protected readonly mensaje = signal('');
  protected readonly aviso = signal('');
  private readonly errores = signal<Record<string, string>>({});

  protected readonly form = inject(NonNullableFormBuilder).group({
    nombre: ['', Validators.required],
    tipo: ['RESIDENCIA_BASICA' as TipoPrograma],
    duracionAnios: [4, [Validators.required, Validators.min(1)]],
    tieneJefeResidentes: [false],
    servicio: [''],
    programaBaseId: [null as number | null],
    aniosEnProgramaBase: [1],
    denominacionConstancia: [''],
    activo: [true],
  });

  private readonly valores = toSignal(
    this.form.valueChanges.pipe(
      startWith(null),
      map(() => this.form.getRawValue()),
    ),
    {
      requireSync: true,
    },
  );
  protected readonly esFellowship = computed(() => this.valores().tipo === 'FELLOWSHIP');
  /** Solo residencias básicas que no cursan en otro programa (sin cadenas), y no el propio. */
  protected readonly posiblesBases = computed(() =>
    this.todos().filter(
      (p) =>
        p.tipo === 'RESIDENCIA_BASICA' && p.programaBaseId === null && String(p.id) !== this.id(),
    ),
  );
  protected readonly denominacionSugerida = computed(() => {
    const { nombre, tipo } = this.valores();
    if (tipo === 'FELLOWSHIP') return `el Programa de Fellowship de ${nombre || '…'}`;
    return `el Programa de Residencias Médicas del Servicio de ${nombre || '…'}`;
  });

  ngOnInit(): void {
    this.api.programas().subscribe({
      next: (todos) => {
        this.todos.set(todos);
        const actual = todos.find((p) => String(p.id) === this.id());
        if (actual) this.cargar(actual);
      },
      error: (e) => this.mensaje.set(mensajeDeError(e)),
    });
  }

  protected error(campo: string): string | undefined {
    return this.errores()[campo];
  }

  protected guardar(): void {
    this.errores.set({});
    this.mensaje.set('');
    this.aviso.set('');
    if (this.form.invalid) {
      this.mensaje.set('Revisá los campos obligatorios (*).');
      return;
    }
    const v = this.form.getRawValue();
    const fellowship = v.tipo === 'FELLOWSHIP';
    const datos: DatosPrograma = {
      ...v,
      duracionAnios: Number(v.duracionAnios),
      aniosEnProgramaBase: Number(v.aniosEnProgramaBase),
      servicio: v.servicio || null,
      denominacionConstancia: v.denominacionConstancia || null,
      tieneJefeResidentes: fellowship ? false : v.tieneJefeResidentes,
      programaBaseId: fellowship ? null : v.programaBaseId,
    };
    const id = Number(this.id());
    this.guardando.set(true);
    (id ? this.api.actualizarPrograma(id, datos) : this.api.crearPrograma(datos)).subscribe({
      next: (p) => {
        this.guardando.set(false);
        if (id) {
          this.cargar(p);
          this.aviso.set('Cambios guardados.');
        } else {
          void this.router.navigate(['/programas', p.id]);
        }
      },
      error: (e) => {
        this.guardando.set(false);
        this.errores.set(erroresPorCampo(e));
        this.mensaje.set(mensajeDeError(e));
      },
    });
  }

  private cargar(p: Programa): void {
    this.programa.set(p);
    this.form.reset({
      nombre: p.nombre,
      tipo: p.tipo,
      duracionAnios: p.duracionAnios,
      tieneJefeResidentes: p.tieneJefeResidentes,
      servicio: p.servicio ?? '',
      programaBaseId: p.programaBaseId,
      aniosEnProgramaBase: p.aniosEnProgramaBase,
      denominacionConstancia: p.denominacionConstancia,
      activo: p.activo,
    });
  }
}
