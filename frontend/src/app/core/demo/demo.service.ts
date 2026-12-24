import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../sesion/auth.service';
import { SesionService } from '../sesion/sesion.service';

export interface UsuarioDemo {
  documento: string;
  nombre: string;
  perfil: string;
}

/**
 * Demo pública: lista de personas del seed para entrar sin contraseña.
 * Si el backend no tiene la demo habilitada, la lista queda vacía y no se muestra nada.
 */
@Injectable({ providedIn: 'root' })
export class DemoService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly sesion = inject(SesionService);

  readonly usuarios = signal<UsuarioDemo[]>([]);
  private cargada = false;

  cargar(): void {
    if (this.cargada) return;
    this.cargada = true;
    this.http.get<UsuarioDemo[]>('/api/demo/usuarios').subscribe({
      next: (lista) => this.usuarios.set(lista),
      error: () => this.usuarios.set([]),
    });
  }

  async ingresar(documento: string): Promise<void> {
    const { token } = await firstValueFrom(
      this.http.post<{ token: string }>('/api/demo/ingresar', { documento }),
    );
    this.sesion.cerrar();
    this.sesion.establecerToken(token);
    await this.auth.cargarPerfil();
  }
}
