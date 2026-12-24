import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  type ElementRef,
  type OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminApi } from '../../../core/api/admin-api';
import { mensajeDeError } from '../../../core/api/errores';
import {
  ETIQUETA_ESTADO_CUENTA,
  ETIQUETA_ESTADO_INSCRIPCION,
  ETIQUETA_TIPO,
  type DatosInscripcion,
  type EstadoInscripcion,
  type Programa,
  type UsuarioDetalle as Detalle,
} from '../../../core/api/modelos';
import { ETIQUETA_ROL } from '../../../core/sesion/rol';
import { SesionService } from '../../../core/sesion/sesion.service';
import { BloqueInscripcion } from '../../../shared/inscripcion/bloque-inscripcion';
import { hoyIso } from '../../../shared/inscripcion/anios';
import { FechaHoraPipe, FechaPipe } from '../../../shared/pipes/fecha.pipe';

@Component({
  selector: 'app-usuario-detalle',
  imports: [RouterLink, FechaPipe, FechaHoraPipe, BloqueInscripcion],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/usuarios" class="volver">← Usuarios</a>

    @if (usuario(); as u) {
      <div class="encabezado-pagina">
        <h1>{{ u.tratamiento ? u.tratamiento + ' ' : '' }}{{ u.apellidos }}, {{ u.nombres }}</h1>
        <div class="acciones">
          <a [routerLink]="['/usuarios', u.id, 'editar']" class="boton-secundario">Editar</a>
          @if (esResidente(u)) {
            <a
              routerLink="/constancias"
              [queryParams]="{ dni: u.numeroDocumento }"
              class="boton-secundario"
              >Constancia</a
            >
          }
          @if (u.estadoCuenta === 'PENDIENTE_ACTIVACION') {
            <button class="boton-secundario" (click)="reenviar(u.id)" [disabled]="ocupado()">
              Reenviar activación
            </button>
          }
          @if (u.id !== sesion.usuario()?.id) {
            <button class="boton-secundario" (click)="confirmando.set(true)" [disabled]="ocupado()">
              {{ u.activo ? 'Desactivar' : 'Reactivar' }}
            </button>
          }
        </div>
      </div>

      @if (creado() && !aviso()) {
        <p class="exito">Usuario creado. Se envió el correo de activación a {{ u.email }}.</p>
      }
      @if (aviso()) {
        <p class="exito" role="status">{{ aviso() }}</p>
      }
      @if (error()) {
        <p class="mensaje-error" role="alert">{{ error() }}</p>
      }
      @if (confirmando()) {
        <div class="aviso" role="alertdialog" aria-label="Confirmar">
          <p style="margin-top: 0">
            @if (u.activo) {
              ¿Desactivar a {{ u.nombres }} {{ u.apellidos }}? No va a poder ingresar al sistema.
              Sus datos se conservan.
            } @else {
              ¿Reactivar a {{ u.nombres }} {{ u.apellidos }}?
            }
          </p>
          <div class="acciones">
            <button class="boton" (click)="cambiarActivo(u)">
              Sí, {{ u.activo ? 'desactivar' : 'reactivar' }}
            </button>
            <button class="boton-secundario" (click)="confirmando.set(false)">Cancelar</button>
          </div>
        </div>
      }

      <div class="panel">
        <dl class="datos">
          <div>
            <dt>Documento</dt>
            <dd>{{ u.tipoDocumento }} {{ u.numeroDocumento }}</dd>
          </div>
          <div>
            <dt>Matrícula (M.N.)</dt>
            <dd>{{ u.matriculaNacional ?? '—' }}</dd>
          </div>
          <div>
            <dt>Nº de profesional (PF)</dt>
            <dd>{{ u.numeroProfesional ?? '—' }}</dd>
          </div>
          <div>
            <dt>CUIL</dt>
            <dd>{{ u.cuil ?? '—' }}</dd>
          </div>
          <div>
            <dt>Fecha de nacimiento</dt>
            <dd>{{ u.fechaNacimiento | fecha }}</dd>
          </div>
          <div>
            <dt>Nacionalidad</dt>
            <dd>{{ u.nacionalidad }}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{{ u.email }}</dd>
          </div>
          <div>
            <dt>Teléfono</dt>
            <dd>{{ u.telefono ?? '—' }}</dd>
          </div>
          <div>
            <dt>Roles</dt>
            <dd>{{ roles(u) }}</dd>
          </div>
          <div>
            <dt>Cuenta</dt>
            <dd>
              <span class="estado" [class]="claseCuenta(u)">{{
                etiquetaCuenta[u.estadoCuenta]
              }}</span>
            </dd>
          </div>
          <div>
            <dt>Último ingreso</dt>
            <dd>{{ u.ultimoAcceso | fechaHora }}</dd>
          </div>
        </dl>
      </div>

      @if (esResidente(u)) {
        <section class="seccion">
          <div class="encabezado-pagina">
            <h2>Programas</h2>
            @if (!tieneActiva(u) && u.activo && !nuevoPrograma()) {
              <button class="boton-secundario" (click)="abrirNuevoPrograma()">
                Nuevo programa
              </button>
            }
          </div>

          @if (nuevoPrograma()) {
            <div class="panel formulario" style="margin-bottom: 1rem">
              <p class="ayuda-campo" style="margin-top: 0">
                Por ejemplo, una residencia postbásica o un fellowship después de egresar de la
                básica.
              </p>
              <app-bloque-inscripcion [programas]="programas()" [(valor)]="datosNuevoPrograma" />
              <div class="acciones">
                <button class="boton" (click)="guardarNuevoPrograma(u.id)" [disabled]="ocupado()">
                  Guardar
                </button>
                <button class="boton-secundario" (click)="nuevoPrograma.set(false)">
                  Cancelar
                </button>
              </div>
            </div>
          }

          @if (u.trayectoria.length === 0) {
            <p class="vacio panel">Todavía no tiene programas.</p>
          } @else {
            <table class="tabla-responsive">
              <thead>
                <tr>
                  <th>Programa</th>
                  <th>Tipo</th>
                  <th>Período</th>
                  <th>Estado</th>
                  <th><span class="solo-lectores">Acciones</span></th>
                </tr>
              </thead>
              <tbody>
                @for (t of u.trayectoria; track t.inscripcionId) {
                  <tr>
                    <td data-etiqueta="Programa">{{ t.etiqueta }}</td>
                    <td data-etiqueta="Tipo">{{ etiquetaTipo[t.tipo] }}</td>
                    <td data-etiqueta="Período">
                      {{ t.fechaInicio | fecha }} –
                      {{ t.fechaFinReal ?? t.fechaFinPrevista | fecha }}
                    </td>
                    <td data-etiqueta="Estado">
                      <span [class]="claseInscripcion(t.estado)">{{
                        etiquetaInscripcion[t.estado]
                      }}</span>
                      @if (t.motivoBaja) {
                        <div class="ayuda-campo">{{ t.motivoBaja }}</div>
                      }
                      @if (t.proximoJR) {
                        <span class="estado estado-pendiente">Próximo JR</span>
                      }
                    </td>
                    <td data-etiqueta="">
                      @if (t.estado === 'ACTIVA') {
                        <div class="acciones">
                          <button class="boton-secundario" (click)="abrirCierre(t, 'egreso')">
                            Egresar
                          </button>
                          <button class="boton-secundario" (click)="abrirCierre(t, 'baja')">
                            Dar de baja
                          </button>
                          @if (t.puedeSerProximoJR || t.proximoJR) {
                            <button
                              class="boton-secundario"
                              (click)="cambiarProximoJR(t.inscripcionId, !t.proximoJR)"
                              [disabled]="ocupado()"
                              [title]="
                                t.proximoJR
                                  ? ''
                                  : 'Al iniciar el próximo ciclo lectivo pasa a jefe de residentes'
                              "
                            >
                              {{ t.proximoJR ? 'Quitar próximo JR' : 'Marcar próximo JR' }}
                            </button>
                          }
                        </div>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          }
        </section>
      }

      @if (u.programasComoDocente.length > 0) {
        <section class="seccion">
          <h2>Docente en</h2>
          <ul>
            @for (p of u.programasComoDocente; track p.id) {
              <li>
                <a [routerLink]="['/programas', p.id]">{{ p.nombre }}</a>
                <span class="texto-suave">({{ etiquetaTipo[p.tipo] }})</span>
              </li>
            }
          </ul>
        </section>
      }

      <dialog #dialogo (close)="cierre.set(null)">
        @if (cierre(); as c) {
          <form (submit)="$event.preventDefault(); confirmarCierre()">
            <h2>{{ c.accion === 'egreso' ? 'Registrar egreso' : 'Dar de baja' }}</h2>
            <p class="texto-suave">{{ c.etiqueta }}</p>
            <div class="campo">
              <label for="fechaCierre">{{
                c.accion === 'egreso' ? 'Fecha de finalización' : 'Fecha de la baja'
              }}</label>
              <input
                id="fechaCierre"
                type="date"
                [max]="hoy"
                [value]="fechaCierre()"
                (change)="fechaCierre.set($any($event.target).value)"
                required
              />
            </div>
            @if (c.accion === 'baja') {
              <div class="campo">
                <label for="motivo">Motivo</label>
                <textarea
                  id="motivo"
                  [value]="motivo()"
                  (input)="motivo.set($any($event.target).value)"
                  required
                ></textarea>
              </div>
            }
            @if (errorDialogo()) {
              <p class="mensaje-error" role="alert">{{ errorDialogo() }}</p>
            }
            <div class="acciones">
              <button class="boton" type="submit" [disabled]="ocupado()">Confirmar</button>
              <button class="boton-secundario" type="button" (click)="cerrarDialogo()">
                Cancelar
              </button>
            </div>
          </form>
        }
      </dialog>
    } @else if (error()) {
      <p class="mensaje-error">{{ error() }}</p>
    } @else {
      <p class="texto-suave">Cargando…</p>
    }
  `,
})
export class UsuarioDetalle implements OnInit {
  private readonly api = inject(AdminApi);
  protected readonly sesion = inject(SesionService);

  readonly id = input.required<string>();
  /** ?creado=1 después del alta. */
  readonly creado = input<string>();

  protected readonly usuario = signal<Detalle | null>(null);
  protected readonly error = signal('');
  protected readonly aviso = signal('');
  protected readonly ocupado = signal(false);
  protected readonly confirmando = signal(false);
  private readonly dialogo = viewChild<ElementRef<HTMLDialogElement>>('dialogo');
  protected readonly hoy = hoyIso();
  protected readonly cierre = signal<{
    inscripcionId: number;
    etiqueta: string;
    accion: 'egreso' | 'baja';
  } | null>(null);
  protected readonly fechaCierre = signal('');
  protected readonly motivo = signal('');
  protected readonly errorDialogo = signal('');
  protected readonly nuevoPrograma = signal(false);
  protected readonly programas = signal<Programa[]>([]);
  protected readonly datosNuevoPrograma = signal<DatosInscripcion>({
    programaId: null,
    anioActual: '1',
    fechaInicio: '',
    fechaFinPrevista: '',
  });
  protected readonly etiquetaCuenta = ETIQUETA_ESTADO_CUENTA;
  protected readonly etiquetaTipo = ETIQUETA_TIPO;
  protected readonly etiquetaInscripcion = ETIQUETA_ESTADO_INSCRIPCION;

  ngOnInit(): void {
    this.cargar();
  }

  protected roles(u: Detalle): string {
    return u.roles
      .map((r) => ETIQUETA_ROL[r.rol] + (r.esPrincipal && u.roles.length > 1 ? ' (principal)' : ''))
      .join(', ');
  }

  protected esResidente(u: Detalle): boolean {
    return u.roles.some((r) => r.rol === 'RESIDENTE') || u.trayectoria.length > 0;
  }

  protected tieneActiva(u: Detalle): boolean {
    return u.trayectoria.some((t) => t.estado === 'ACTIVA');
  }

  protected claseCuenta(u: Detalle): string {
    return {
      ACTIVA: 'estado estado-ok',
      PENDIENTE_ACTIVACION: 'estado estado-pendiente',
      DESACTIVADA: 'estado estado-inactivo',
    }[u.estadoCuenta];
  }

  protected claseInscripcion(estado: EstadoInscripcion): string {
    return { ACTIVA: 'estado estado-ok', EGRESADO: 'estado', BAJA: 'estado estado-inactivo' }[
      estado
    ];
  }

  protected abrirCierre(t: Detalle['trayectoria'][number], accion: 'egreso' | 'baja'): void {
    const prevista = t.fechaFinPrevista.slice(0, 10);
    this.cierre.set({ inscripcionId: t.inscripcionId, etiqueta: t.etiqueta, accion });
    this.fechaCierre.set(accion === 'egreso' && prevista <= this.hoy ? prevista : this.hoy);
    this.motivo.set('');
    this.errorDialogo.set('');
    this.dialogo()?.nativeElement.showModal();
  }

  protected cerrarDialogo(): void {
    this.dialogo()?.nativeElement.close();
  }

  protected confirmarCierre(): void {
    const c = this.cierre();
    if (!c) return;
    const pedido =
      c.accion === 'egreso'
        ? this.api.egresar(c.inscripcionId, this.fechaCierre())
        : this.api.darDeBaja(c.inscripcionId, this.fechaCierre(), this.motivo());
    this.ocupado.set(true);
    this.errorDialogo.set('');
    pedido.subscribe({
      next: () => {
        this.ocupado.set(false);
        this.cerrarDialogo();
        this.aviso.set(c.accion === 'egreso' ? 'Egreso registrado.' : 'Baja registrada.');
        this.cargar();
      },
      error: (e) => {
        this.ocupado.set(false);
        this.errorDialogo.set(mensajeDeError(e));
      },
    });
  }

  /** "Próximo JR": no cambia nada hasta que se inicia el ciclo siguiente. */
  protected cambiarProximoJR(inscripcionId: number, valor: boolean): void {
    this.ocupado.set(true);
    this.error.set('');
    this.api.marcarProximoJR(inscripcionId, valor).subscribe({
      next: () => {
        this.ocupado.set(false);
        this.aviso.set(
          valor
            ? 'Marcado como próximo JR: pasa a jefe de residentes al iniciar el próximo ciclo lectivo.'
            : 'Se quitó la marca de próximo JR.',
        );
        this.cargar();
      },
      error: (e) => {
        this.ocupado.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }

  protected abrirNuevoPrograma(): void {
    this.nuevoPrograma.set(true);
    if (this.programas().length === 0)
      this.api.programas({ activo: true }).subscribe((p) => this.programas.set(p));
    this.api.ciclos().subscribe((ciclos) => {
      const activo = ciclos.find((c) => c.estado === 'ACTIVO');
      this.datosNuevoPrograma.set({
        programaId: null,
        anioActual: '1',
        fechaInicio: activo?.fechaInicio.slice(0, 10) ?? '',
        fechaFinPrevista: '',
      });
    });
  }

  protected guardarNuevoPrograma(usuarioId: number): void {
    if (!this.datosNuevoPrograma().programaId) {
      this.error.set('Elegí el programa.');
      return;
    }
    this.ocupado.set(true);
    this.error.set('');
    this.api.crearInscripcion(usuarioId, this.datosNuevoPrograma()).subscribe({
      next: () => {
        this.ocupado.set(false);
        this.nuevoPrograma.set(false);
        this.aviso.set('Programa agregado.');
        this.cargar();
      },
      error: (e) => {
        this.ocupado.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }

  protected reenviar(id: number): void {
    this.ejecutar(this.api.reenviarActivacion(id), 'Se reenvió el correo de activación.');
  }

  protected cambiarActivo(u: Detalle): void {
    this.confirmando.set(false);
    this.ejecutar(
      this.api.cambiarActivo(u.id, !u.activo),
      u.activo ? 'Usuario desactivado.' : 'Usuario reactivado.',
    );
  }

  private ejecutar(pedido: ReturnType<AdminApi['reenviarActivacion']>, exito: string): void {
    this.ocupado.set(true);
    this.error.set('');
    this.aviso.set('');
    pedido.subscribe({
      next: () => {
        this.aviso.set(exito);
        this.ocupado.set(false);
        this.cargar();
      },
      error: (e) => {
        this.error.set(mensajeDeError(e));
        this.ocupado.set(false);
      },
    });
  }

  private cargar(): void {
    this.api.usuario(Number(this.id())).subscribe({
      next: (u) => this.usuario.set(u),
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }
}
