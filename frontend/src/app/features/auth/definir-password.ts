import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  type OnInit,
  signal,
} from '@angular/core';
import {
  type AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  type ValidationErrors,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { mensajeDeError } from '../../core/api/errores';
import { AuthService } from '../../core/sesion/auth.service';

type Estado = 'validando' | 'invalido' | 'formulario' | 'listo';

/** Misma regla que el backend: 8 caracteres, al menos una letra y un número. */
export function passwordValida(control: AbstractControl): ValidationErrors | null {
  const v = String(control.value ?? '');
  return v.length >= 8 && /[A-Za-zÁÉÍÓÚáéíóúñÑ]/.test(v) && /\d/.test(v) ? null : { debil: true };
}

/** Activación de cuenta (/activar) y restablecimiento de contraseña (/restablecer). */
@Component({
  selector: 'app-definir-password',
  imports: [ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="acceso">
      <div class="panel">
        <img src="assets/logo.png" alt="Hospital Universitario Demo" class="acceso-logo" />
        @switch (estado()) {
          @case ('validando') {
            <p>Verificando el enlace…</p>
          }
          @case ('invalido') {
            <h1>Enlace no válido</h1>
            <p>{{ error() }}</p>
            <a routerLink="/recuperar" class="boton ancho">Pedir un enlace nuevo</a>
          }
          @case ('listo') {
            <h1>{{ esActivacion() ? 'Cuenta activada' : 'Contraseña actualizada' }}</h1>
            <p>Ya podés ingresar con tu número de documento y la contraseña que elegiste.</p>
            <a routerLink="/login" class="boton ancho">Ir al ingreso</a>
          }
          @default {
            <h1>{{ esActivacion() ? 'Activá tu cuenta' : 'Elegí una nueva contraseña' }}</h1>
            <p class="acceso-subtitulo">
              Hola, {{ nombre() }}. La contraseña tiene que tener al menos 8 caracteres, con una
              letra y un número.
            </p>
            <form [formGroup]="form" (ngSubmit)="guardar()" novalidate>
              <div class="campo">
                <label for="password">Contraseña</label>
                <input
                  id="password"
                  type="password"
                  formControlName="password"
                  autocomplete="new-password"
                />
              </div>
              <div class="campo">
                <label for="repetir">Repetir contraseña</label>
                <input
                  id="repetir"
                  type="password"
                  formControlName="repetir"
                  autocomplete="new-password"
                />
              </div>
              @if (error()) {
                <p class="mensaje-error" role="alert">{{ error() }}</p>
              }
              <button class="boton ancho" type="submit" [disabled]="enviando()">
                {{ enviando() ? 'Guardando…' : 'Guardar contraseña' }}
              </button>
            </form>
          }
        }
      </div>
    </main>
  `,
})
export class DefinirPassword implements OnInit {
  private readonly auth = inject(AuthService);

  /** ?token= del enlace del correo. */
  readonly token = input<string>('');

  protected readonly estado = signal<Estado>('validando');
  protected readonly esActivacion = signal(true);
  protected readonly nombre = signal('');
  protected readonly error = signal('');
  protected readonly enviando = signal(false);
  protected readonly form = inject(NonNullableFormBuilder).group({
    password: ['', [Validators.required, passwordValida]],
    repetir: ['', Validators.required],
  });

  ngOnInit(): void {
    if (!this.token()) {
      this.invalido('Falta el código del enlace. Abrí el enlace completo que llegó por correo.');
      return;
    }
    this.auth.consultarToken(this.token()).subscribe({
      next: (r) => {
        this.esActivacion.set(r.tipo === 'ACTIVACION');
        this.nombre.set(r.nombres);
        this.estado.set('formulario');
      },
      error: (e) => this.invalido(mensajeDeError(e)),
    });
  }

  protected guardar(): void {
    const { password, repetir } = this.form.getRawValue();
    if (this.form.controls.password.invalid) {
      this.error.set(
        'La contraseña tiene que tener al menos 8 caracteres, con una letra y un número.',
      );
      return;
    }
    if (password !== repetir) {
      this.error.set('Las contraseñas no coinciden.');
      return;
    }
    this.enviando.set(true);
    this.error.set('');
    this.auth.definirPassword(this.token(), password).subscribe({
      next: () => this.estado.set('listo'),
      error: (e) => {
        this.enviando.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }

  private invalido(mensaje: string): void {
    this.error.set(mensaje);
    this.estado.set('invalido');
  }
}
