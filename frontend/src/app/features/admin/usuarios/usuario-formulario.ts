import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  type OnInit,
  computed,
  signal,
  effect,
  untracked,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AdminApi } from '../../../core/api/admin-api';
import { erroresPorCampo, mensajeDeError } from '../../../core/api/errores';
import type {
  DatosInscripcion,
  Programa,
  UsuarioFormulario as DatosUsuario,
} from '../../../core/api/modelos';
import { BloqueInscripcion } from '../../../shared/inscripcion/bloque-inscripcion';
import { ETIQUETA_ROL, type Rol } from '../../../core/sesion/rol';

const ROLES: Rol[] = ['RESIDENTE', 'DOCENTE', 'ADMIN'];
const TRATAMIENTOS = ['Dr.', 'Dra.', 'Lic.', 'Bq.'];

/** Igual que el backend: Bioquímica → Bq.; Enfermería → Lic.; médicos → Dr./Dra. según el género. */
function tratamientoSugerido(
  programa: string | undefined,
  genero: 'FEMENINO' | 'MASCULINO',
): string {
  const p = (programa ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (p.startsWith('bioquimica')) return 'Bq.';
  if (p.startsWith('enfermeria')) return 'Lic.';
  return genero === 'FEMENINO' ? 'Dra.' : 'Dr.';
}

/** Alta y edición de personas (datos personales y roles). */
@Component({
  selector: 'app-usuario-formulario',
  imports: [ReactiveFormsModule, RouterLink, BloqueInscripcion],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a [routerLink]="id() ? ['/usuarios', id()] : ['/usuarios']" class="volver">← Volver</a>
    <h1>{{ id() ? 'Editar usuario' : 'Nuevo usuario' }}</h1>

    <form class="formulario" [formGroup]="form" (ngSubmit)="guardar()" novalidate>
      <fieldset>
        <legend>Datos principales</legend>
        <div class="columnas">
          <div class="campo">
            <label for="apellidos">Apellidos *</label>
            <input id="apellidos" formControlName="apellidos" autocomplete="off" />
            @if (error('apellidos'); as e) {
              <span class="error-campo">{{ e }}</span>
            }
          </div>
          <div class="campo">
            <label for="nombres">Nombres *</label>
            <input id="nombres" formControlName="nombres" autocomplete="off" />
            @if (error('nombres'); as e) {
              <span class="error-campo">{{ e }}</span>
            }
          </div>
          <div class="campo">
            <label for="genero">Género *</label>
            <select id="genero" formControlName="genero" (change)="sugerirTratamiento()">
              <option value="FEMENINO">Femenino</option>
              <option value="MASCULINO">Masculino</option>
            </select>
          </div>
          @if (llevaTratamiento()) {
            <div class="campo">
              <label for="tratamiento">Tratamiento *</label>
              <select id="tratamiento" formControlName="tratamiento">
                @for (t of tratamientos; track t) {
                  <option [value]="t">{{ t }}</option>
                }
              </select>
              <span class="ayuda-campo"
                >Sale en la constancia ("la Dra.", "el Lic.", "la Bq."). Bioquímica → Bq.;
                Enfermería → Lic.</span
              >
            </div>
          }
          <div class="campo">
            <label for="matricula">Matrícula profesional (M.N.)</label>
            <input id="matricula" formControlName="matriculaNacional" inputmode="numeric" />
            @if (error('matriculaNacional'); as e) {
              <span class="error-campo">{{ e }}</span>
            }
          </div>
          <div class="campo">
            <label for="pf">Nº de profesional (PF)</label>
            <input id="pf" formControlName="numeroProfesional" inputmode="numeric" />
            @if (error('numeroProfesional'); as e) {
              <span class="error-campo">{{ e }}</span>
            }
          </div>
          <div class="campo">
            <label for="cuil">CUIL</label>
            <input
              id="cuil"
              formControlName="cuil"
              inputmode="numeric"
              placeholder="27-12345678-9"
            />
            @if (error('cuil'); as e) {
              <span class="error-campo">{{ e }}</span>
            }
          </div>
          <div class="campo">
            <label for="nacimiento">Fecha de nacimiento *</label>
            <input id="nacimiento" type="date" formControlName="fechaNacimiento" />
            @if (error('fechaNacimiento'); as e) {
              <span class="error-campo">{{ e }}</span>
            }
          </div>
          <div class="campo">
            <label for="nacionalidad">Nacionalidad *</label>
            <input id="nacionalidad" formControlName="nacionalidad" />
          </div>
        </div>
      </fieldset>

      <fieldset>
        <legend>Documento</legend>
        <div class="columnas">
          <div class="campo">
            <label for="tipoDocumento">Tipo *</label>
            <select id="tipoDocumento" formControlName="tipoDocumento">
              <option value="DNI">DNI</option>
              <option value="PASAPORTE">Pasaporte</option>
              <option value="OTRO">Otro</option>
            </select>
          </div>
          <div class="campo">
            <label for="numeroDocumento">Número *</label>
            <input id="numeroDocumento" formControlName="numeroDocumento" inputmode="numeric" />
            <span class="ayuda-campo">Es el usuario para ingresar al sistema.</span>
            @if (error('numeroDocumento'); as e) {
              <span class="error-campo">{{ e }}</span>
            }
          </div>
        </div>
      </fieldset>

      <fieldset>
        <legend>Contacto</legend>
        <div class="columnas">
          <div class="campo">
            <label for="email">Email *</label>
            <input id="email" type="email" formControlName="email" autocomplete="off" />
            <span class="ayuda-campo">A esta dirección llega el enlace de activación.</span>
            @if (error('email'); as e) {
              <span class="error-campo">{{ e }}</span>
            }
          </div>
          <div class="campo">
            <label for="telefono">Teléfono</label>
            <input id="telefono" type="tel" formControlName="telefono" />
          </div>
        </div>
      </fieldset>

      <fieldset>
        <legend>Roles *</legend>
        <div class="casillas">
          @for (rol of roles; track rol) {
            <label class="casilla">
              <input
                type="checkbox"
                [checked]="rolesElegidos().includes(rol)"
                (change)="alternarRol(rol)"
              />
              {{ etiquetaRol[rol] }}
            </label>
          }
        </div>
        @if (rolesElegidos().length > 1) {
          <div class="campo" style="margin-top: 0.75rem">
            <label for="principal">Rol principal (con el que entra al sistema)</label>
            <select id="principal" formControlName="rolPrincipal">
              @for (rol of rolesElegidos(); track rol) {
                <option [value]="rol">{{ etiquetaRol[rol] }}</option>
              }
            </select>
          </div>
        }
        @if (error('roles'); as e) {
          <span class="error-campo">{{ e }}</span>
        }
      </fieldset>

      @if (esDocente()) {
        <fieldset>
          <legend>Programas donde es docente</legend>
          <p class="ayuda-campo" style="margin-top: 0">
            Valida los registros y evalúa a los residentes de estos programas.
          </p>
          <input
            type="search"
            placeholder="Buscar programa"
            aria-label="Buscar programa"
            [value]="filtroDocente()"
            (input)="filtroDocente.set($any($event.target).value)"
          />
          @if (programasDocenteElegidos().length > 0) {
            <p class="elegidos"><strong>Elegidos:</strong> {{ nombresElegidos() }}</p>
          }
          <ul class="lista-programas-docente">
            @for (p of programasParaDocente(); track p.id) {
              <li>
                <label class="casilla">
                  <input
                    type="checkbox"
                    [checked]="programasDocenteElegidos().includes(p.id)"
                    (change)="alternarProgramaDocente(p.id)"
                  />
                  {{ etiquetaPrograma(p) }}
                </label>
              </li>
            } @empty {
              <li class="texto-suave">No hay programas con ese nombre.</li>
            }
          </ul>
        </fieldset>
      }

      @if (esResidente()) {
        <fieldset>
          <legend>Programa que va a cursar</legend>
          @if (id()) {
            <p class="ayuda-campo" style="margin: 0">
              El programa se gestiona desde el detalle del usuario (egreso, baja o un programa
              nuevo).
            </p>
          } @else {
            <app-bloque-inscripcion
              [programas]="programas()"
              [(valor)]="inscripcion"
              [errores]="erroresInscripcion()"
            />
          }
        </fieldset>
      }

      @if (mensaje()) {
        <p class="mensaje-error" role="alert">{{ mensaje() }}</p>
      }

      <div class="acciones">
        <button class="boton" type="submit" [disabled]="guardando()">
          {{ guardando() ? 'Guardando…' : id() ? 'Guardar cambios' : 'Crear y enviar activación' }}
        </button>
        <a [routerLink]="id() ? ['/usuarios', id()] : ['/usuarios']" class="boton-secundario"
          >Cancelar</a
        >
      </div>
    </form>
  `,
  styles: `
    .lista-programas-docente {
      max-height: 16rem;
      overflow: auto;
      margin: 0.5rem 0 0;
      padding: 0.25rem 0.5rem;
      list-style: none;
      border: 1px solid var(--borde);
      border-radius: var(--radio);
    }
    .elegidos {
      margin: 0.5rem 0 0;
      font-size: 0.9rem;
    }
  `,
})
export class UsuarioFormulario implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly router = inject(Router);

  /** :id de la ruta (vacío en el alta). */
  readonly id = input<string>();

  protected readonly roles = ROLES;
  protected readonly tratamientos = TRATAMIENTOS;
  protected readonly etiquetaRol = ETIQUETA_ROL;
  protected readonly rolesElegidos = signal<Rol[]>(['RESIDENTE']);
  protected readonly esResidente = computed(() => this.rolesElegidos().includes('RESIDENTE'));
  protected readonly esDocente = computed(() => this.rolesElegidos().includes('DOCENTE'));
  /** El personal administrativo (solo Admin) no lleva tratamiento: se muestra solo el nombre. */
  protected readonly llevaTratamiento = computed(() => this.esResidente() || this.esDocente());
  protected readonly programasDocenteElegidos = signal<number[]>([]);
  protected readonly filtroDocente = signal('');
  protected readonly programasParaDocente = computed(() => {
    const texto = this.filtroDocente().trim().toLowerCase();
    return this.programas().filter((p) => !texto || p.nombre.toLowerCase().includes(texto));
  });
  protected readonly nombresElegidos = computed(() =>
    this.programas()
      .filter((p) => this.programasDocenteElegidos().includes(p.id))
      .map((p) => this.etiquetaPrograma(p))
      .join(', '),
  );
  protected readonly programas = signal<Programa[]>([]);
  protected readonly inscripcion = signal<DatosInscripcion>({
    programaId: null,
    anioActual: '1',
    fechaInicio: '',
    fechaFinPrevista: '',
  });
  /** Errores del backend para "inscripcion.programaId", etc. */
  protected readonly erroresInscripcion = computed(() => {
    const resultado: Record<string, string> = {};
    for (const [campo, mensaje] of Object.entries(this.errores())) {
      if (campo.startsWith('inscripcion.')) resultado[campo.slice('inscripcion.'.length)] = mensaje;
    }
    return resultado;
  });
  protected readonly guardando = signal(false);
  protected readonly mensaje = signal('');
  private readonly errores = signal<Record<string, string>>({});
  private tratamientoTocado = false;

  protected readonly form = inject(NonNullableFormBuilder).group({
    apellidos: ['', Validators.required],
    nombres: ['', Validators.required],
    genero: ['FEMENINO' as 'FEMENINO' | 'MASCULINO'],
    tratamiento: ['Dra.'],
    matriculaNacional: [''],
    numeroProfesional: [''],
    cuil: [''],
    fechaNacimiento: ['', Validators.required],
    nacionalidad: ['Argentina', Validators.required],
    tipoDocumento: ['DNI' as 'DNI' | 'PASAPORTE' | 'OTRO'],
    numeroDocumento: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    telefono: [''],
    rolPrincipal: ['RESIDENTE' as Rol],
  });

  constructor() {
    // Al elegir el programa (ej. Bioquímica) se ajusta el tratamiento sugerido
    effect(() => {
      void this.inscripcion().programaId;
      void this.programas();
      untracked(() => this.sugerirTratamiento());
    });
  }

  ngOnInit(): void {
    this.form.controls.tratamiento.valueChanges.subscribe(() => (this.tratamientoTocado = true));
    const id = Number(this.id());
    if (!id) {
      this.cargarProgramas();
      return;
    }
    this.api.usuario(id).subscribe({
      next: (u) => {
        this.form.patchValue(
          {
            ...u,
            matriculaNacional: u.matriculaNacional ?? '',
            numeroProfesional: u.numeroProfesional ?? '',
            cuil: u.cuil ?? '',
            telefono: u.telefono ?? '',
            fechaNacimiento: u.fechaNacimiento.slice(0, 10),
          },
          { emitEvent: false },
        );
        this.rolesElegidos.set(u.roles.map((r) => r.rol));
        this.form.controls.rolPrincipal.setValue(
          u.roles.find((r) => r.esPrincipal)?.rol ?? u.roles[0].rol,
        );
        this.programasDocenteElegidos.set(u.programasComoDocente.map((p) => p.id));
        this.tratamientoTocado = true;
      },
      error: (e) => this.mensaje.set(mensajeDeError(e)),
    });
    this.api.programas({ activo: true }).subscribe((p) => this.programas.set(p));
  }

  protected etiquetaPrograma(p: Programa): string {
    const tipo =
      p.tipo === 'FELLOWSHIP'
        ? ' (fellowship)'
        : p.tipo === 'RESIDENCIA_POSTBASICA'
          ? ' (postbásica)'
          : '';
    return p.nombre + tipo;
  }

  protected alternarProgramaDocente(id: number): void {
    this.programasDocenteElegidos.update((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
    );
  }

  protected error(campo: string): string | undefined {
    return this.errores()[campo];
  }

  /** Sugiere el tratamiento según el género y el programa mientras no lo hayan cambiado a mano. */
  protected sugerirTratamiento(): void {
    if (this.tratamientoTocado) return;
    const programa = this.programas().find((p) => p.id === this.inscripcion().programaId);
    this.form.controls.tratamiento.setValue(
      tratamientoSugerido(programa?.nombre, this.form.controls.genero.value),
      { emitEvent: false },
    );
  }

  protected alternarRol(rol: Rol): void {
    this.rolesElegidos.update((r) =>
      r.includes(rol)
        ? r.filter((x) => x !== rol)
        : ROLES.filter((x) => r.includes(x) || x === rol),
    );
    const elegidos = this.rolesElegidos();
    if (!elegidos.includes(this.form.controls.rolPrincipal.value) && elegidos.length > 0) {
      this.form.controls.rolPrincipal.setValue(elegidos[0]);
    }
    // Un administrativo que pasa a ser docente o residente necesita tratamiento
    if (this.llevaTratamiento() && !this.form.controls.tratamiento.value) {
      this.form.controls.tratamiento.setValue(
        tratamientoSugerido(undefined, this.form.controls.genero.value),
        { emitEvent: false },
      );
    }
  }

  /** Programas activos y fecha de inicio del ciclo activo como valor por defecto. */
  private cargarProgramas(): void {
    this.api.programas({ activo: true }).subscribe((p) => this.programas.set(p));
    this.api.ciclos().subscribe((ciclos) => {
      const activo = ciclos.find((c) => c.estado === 'ACTIVO');
      if (activo && !this.inscripcion().fechaInicio) {
        this.inscripcion.update((i) => ({ ...i, fechaInicio: activo.fechaInicio.slice(0, 10) }));
      }
    });
  }

  protected guardar(): void {
    this.errores.set({});
    this.mensaje.set('');
    if (this.form.invalid || this.rolesElegidos().length === 0) {
      this.form.markAllAsTouched();
      this.mensaje.set('Revisá los campos obligatorios (*) y elegí al menos un rol.');
      return;
    }
    const v = this.form.getRawValue();
    const id = Number(this.id());
    if (!id && this.esResidente() && !this.inscripcion().programaId) {
      this.mensaje.set('Elegí el programa que va a cursar.');
      return;
    }
    const datos: DatosUsuario = {
      ...v,
      matriculaNacional: v.matriculaNacional || null,
      numeroProfesional: v.numeroProfesional || null,
      cuil: v.cuil || null,
      telefono: v.telefono || null,
      tratamiento: this.llevaTratamiento() ? v.tratamiento : '',
      roles: this.rolesElegidos(),
      programasDocente: this.esDocente() ? this.programasDocenteElegidos() : [],
      ...(!id ? { inscripcion: this.esResidente() ? this.inscripcion() : null } : {}),
    };
    this.guardando.set(true);
    const pedido = id ? this.api.actualizarUsuario(id, datos) : this.api.crearUsuario(datos);
    pedido.subscribe({
      next: (u) =>
        void this.router.navigate(['/usuarios', u.id], { queryParams: id ? {} : { creado: 1 } }),
      error: (e) => {
        this.guardando.set(false);
        this.errores.set(erroresPorCampo(e));
        this.mensaje.set(mensajeDeError(e));
      },
    });
  }
}
