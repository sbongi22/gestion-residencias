import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { mensajeDeError } from '../../core/api/errores';
import { DemoService } from '../../core/demo/demo.service';
import { AuthService } from '../../core/sesion/auth.service';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="acceso">
      <form class="panel" [formGroup]="form" (ngSubmit)="ingresar()" novalidate>
        <img src="assets/logo.png" alt="Hospital Universitario Demo" class="acceso-logo" />
        <h1>Residencias y Fellowships</h1>
        <p class="acceso-subtitulo">Departamento de Docencia</p>

        @if (vencida()) {
          <p class="aviso">Tu sesión venció. Volvé a ingresar.</p>
        }

        <div class="campo">
          <label for="documento">Número de documento</label>
          <input
            id="documento"
            formControlName="documento"
            inputmode="numeric"
            autocomplete="username"
          />
        </div>
        <div class="campo">
          <label for="password">Contraseña</label>
          <input
            id="password"
            type="password"
            formControlName="password"
            autocomplete="current-password"
          />
        </div>

        @if (error()) {
          <p class="mensaje-error" role="alert">{{ error() }}</p>
        }

        <button class="boton ancho" type="submit" [disabled]="enviando()">
          {{ enviando() ? 'Ingresando…' : 'Ingresar' }}
        </button>
        <a routerLink="/recuperar" class="acceso-enlace">Olvidé mi contraseña</a>

        @if (demo.usuarios().length) {
          <section class="demo-ingreso" aria-labelledby="titulo-demo">
            <h2 id="titulo-demo">Probar la demo</h2>
            <p>Datos ficticios. Elegí con quién entrar, sin contraseña:</p>
            <ul>
              @for (u of demo.usuarios(); track u.documento) {
                <li>
                  <button
                    type="button"
                    class="boton-secundario ancho"
                    [disabled]="enviando()"
                    (click)="entrarComo(u.documento)"
                  >
                    <strong>{{ u.nombre }}</strong>
                    <small>{{ u.perfil }}</small>
                  </button>
                </li>
              }
            </ul>
          </section>
        }
      </form>
    </main>
  `,
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly demo = inject(DemoService);

  constructor() {
    this.demo.cargar();
  }

  /** Query params (?vencida=1, ?volver=/ruta). */
  readonly vencida = input<string>();
  readonly volver = input<string>();

  protected readonly form = inject(NonNullableFormBuilder).group({
    documento: ['', Validators.required],
    password: ['', Validators.required],
  });
  protected readonly enviando = signal(false);
  protected readonly error = signal('');

  protected async entrarComo(documento: string): Promise<void> {
    this.enviando.set(true);
    this.error.set('');
    try {
      await this.demo.ingresar(documento);
      await this.router.navigateByUrl('/inicio');
    } catch (e) {
      this.error.set(mensajeDeError(e));
    } finally {
      this.enviando.set(false);
    }
  }

  protected async ingresar(): Promise<void> {
    if (this.form.invalid) {
      this.error.set('Completá el documento y la contraseña.');
      return;
    }
    this.enviando.set(true);
    this.error.set('');
    try {
      const { documento, password } = this.form.getRawValue();
      await this.auth.login(documento, password);
      const destino = this.volver()?.startsWith('/') ? this.volver()! : '/inicio';
      await this.router.navigateByUrl(destino);
    } catch (e) {
      this.error.set(mensajeDeError(e));
    } finally {
      this.enviando.set(false);
    }
  }
}
