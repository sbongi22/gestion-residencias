import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { mensajeDeError } from '../../core/api/errores';
import { AuthService } from '../../core/sesion/auth.service';

@Component({
  selector: 'app-recuperar',
  imports: [ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="acceso">
      <div class="panel">
        <img src="assets/logo.png" alt="Hospital Universitario Demo" class="acceso-logo" />
        <h1>Recuperar contraseña</h1>

        @if (enviado(); as resultado) {
          <p>
            @if (resultado.email) {
              Te enviamos un correo a <strong>{{ resultado.email }}</strong> con un enlace para
              elegir una nueva contraseña. El enlace vence en una hora.
            } @else {
              Si el documento está registrado, vas a recibir un correo con un enlace para elegir una
              nueva contraseña.
            }
          </p>
          <a routerLink="/login" class="boton ancho">Volver al ingreso</a>
        } @else {
          <form [formGroup]="form" (ngSubmit)="enviar()" novalidate>
            <p class="acceso-subtitulo">
              Ingresá tu número de documento y te enviamos un enlace por correo.
            </p>
            <div class="campo">
              <label for="documento">Número de documento</label>
              <input
                id="documento"
                formControlName="documento"
                inputmode="numeric"
                autocomplete="username"
              />
            </div>
            @if (error()) {
              <p class="mensaje-error" role="alert">{{ error() }}</p>
            }
            <button class="boton ancho" type="submit" [disabled]="enviando()">
              {{ enviando() ? 'Enviando…' : 'Enviar enlace' }}
            </button>
            <a routerLink="/login" class="acceso-enlace">Volver al ingreso</a>
          </form>
        }
      </div>
    </main>
  `,
})
export class Recuperar {
  private readonly auth = inject(AuthService);
  protected readonly form = inject(NonNullableFormBuilder).group({
    documento: ['', Validators.required],
  });
  protected readonly enviando = signal(false);
  protected readonly error = signal('');
  protected readonly enviado = signal<{ email: string | null } | null>(null);

  protected enviar(): void {
    if (this.form.invalid) {
      this.error.set('Ingresá tu número de documento.');
      return;
    }
    this.enviando.set(true);
    this.error.set('');
    this.auth.recuperar(this.form.getRawValue().documento).subscribe({
      next: (r) => this.enviado.set({ email: r.emailEnmascarado }),
      error: (e) => {
        this.error.set(mensajeDeError(e));
        this.enviando.set(false);
      },
    });
  }
}
