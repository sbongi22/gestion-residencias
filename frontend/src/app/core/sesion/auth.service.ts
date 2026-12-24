import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, type Observable } from 'rxjs';
import type { Perfil } from '../api/modelos';
import type { Rol } from './rol';
import { SesionService } from './sesion.service';

/** Login, restauración de la sesión y enlaces de activación/recuperación. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly sesion = inject(SesionService);

  async login(documento: string, password: string): Promise<void> {
    const { token } = await firstValueFrom(
      this.http.post<{ token: string }>('/api/auth/login', { documento, password }),
    );
    this.sesion.establecerToken(token);
    await this.cargarPerfil();
  }

  /** Al abrir la app: si hay un token guardado, recupera el usuario; si venció, limpia la sesión. */
  async restaurar(): Promise<void> {
    if (!this.sesion.token()) return;
    try {
      await this.cargarPerfil();
    } catch {
      this.sesion.cerrar();
    }
  }

  async cargarPerfil(): Promise<void> {
    const perfil = await firstValueFrom(this.http.get<Perfil>('/api/me'));
    this.sesion.iniciar(perfil);
  }

  /** Guarda el perfil elegido para que el próximo ingreso arranque con ese (en cualquier dispositivo). */
  recordarRol(rol: Rol): void {
    this.http.put<void>('/api/me/rol-activo', { rol }).subscribe({ error: () => undefined });
  }

  recuperar(documento: string): Observable<{ emailEnmascarado: string | null }> {
    return this.http.post<{ emailEnmascarado: string | null }>('/api/auth/recuperar', {
      documento,
    });
  }

  consultarToken(
    token: string,
  ): Observable<{ tipo: 'ACTIVACION' | 'RECUPERACION'; nombres: string }> {
    return this.http.get<{ tipo: 'ACTIVACION' | 'RECUPERACION'; nombres: string }>(
      `/api/auth/token/${encodeURIComponent(token)}`,
    );
  }

  definirPassword(token: string, password: string): Observable<void> {
    return this.http.post<void>('/api/auth/definir-password', { token, password });
  }
}
