import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';

export interface TurnoTablero {
  id: number;
  nombre: string;
  alcance: 'RESIDENCIAS' | 'FELLOWSHIPS';
}

export interface ProgramaTablero {
  id: number;
  nombre: string;
  docentes: string[];
  evaluaEnTurno: boolean;
  sinCargar: number;
  sinConformidad: number;
  conformadas: number;
  registrosPendientes: number;
  fichasSinFirmar: number;
  matriz: 'VALIDADA' | 'BORRADOR' | null;
}

export interface DocenteTablero {
  id: number;
  nombre: string;
  esJefeDeResidentes: boolean;
  programas: string[];
  sinCargar: number;
  registrosPendientes: number;
  matricesSinValidar: number;
}

export interface Tablero {
  turnos: TurnoTablero[];
  turno: TurnoTablero | null;
  totales: {
    sinCargar: number;
    sinConformidad: number;
    conformadas: number;
    registrosPendientes: number;
    fichasSinFirmar: number;
    matricesSinValidar: number;
    programasSinMatriz: number;
  };
  programas: ProgramaTablero[];
  docentes: DocenteTablero[];
}

/** Tablero de seguimiento (admin). */
@Injectable({ providedIn: 'root' })
export class SeguimientoApi {
  private readonly http = inject(HttpClient);

  tablero(turnoId: number | null): Observable<Tablero> {
    const params = turnoId ? new HttpParams().set('turnoId', turnoId) : undefined;
    return this.http.get<Tablero>('/api/tablero', { params });
  }
}
