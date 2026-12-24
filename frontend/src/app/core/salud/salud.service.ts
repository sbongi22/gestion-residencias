import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, type Observable, of } from 'rxjs';

export type EstadoApi = 'ok' | 'degradado' | 'sin conexión';

/** Consulta GET /api/salud para mostrar si la API y la base están disponibles. */
@Injectable({ providedIn: 'root' })
export class SaludService {
  private readonly http = inject(HttpClient);

  consultar(): Observable<EstadoApi> {
    return this.http.get<{ estado: 'ok' | 'degradado' }>('/api/salud').pipe(
      map((r) => r.estado),
      catchError(() => of<EstadoApi>('sin conexión')),
    );
  }
}
