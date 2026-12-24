import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { Ciclo } from './privilegios-api';

export interface CiclosLectivos {
  activo: Ciclo | null;
  proximo: Ciclo | null;
  sugerencia: { nombre: string; fechaInicio: string; fechaFin: string } | null;
  historial: (Ciclo & { cerradoEn: string | null })[];
  resumen: { inscripcionesActivas: number; proximosJR: number };
}

export interface CandidataEgreso {
  id: number;
  etiqueta: string;
  anioActual: string;
  ultimoAnio: boolean;
  proximoJR: boolean;
  fechaInicio: string;
  fechaFinPrevista: string;
  residente: { id: number; numeroDocumento: string; apellidos: string; nombres: string };
  programa: { id: number; nombre: string; tipo: string };
}

/** Ciclo lectivo (fechas del próximo; el cambio de año es automático) y egresos de varios residentes. */
@Injectable({ providedIn: 'root' })
export class CicloApi {
  private readonly http = inject(HttpClient);

  ciclos(): Observable<CiclosLectivos> {
    return this.http.get<CiclosLectivos>('/api/ciclos');
  }
  guardarProximo(datos: {
    nombre: string;
    fechaInicio: string;
    fechaFin: string;
  }): Observable<CiclosLectivos> {
    return this.http.put<CiclosLectivos>('/api/ciclos/proximo', datos);
  }
  candidatasAEgreso(): Observable<CandidataEgreso[]> {
    return this.http.get<CandidataEgreso[]>('/api/inscripciones/egresos');
  }
  egresar(inscripcionIds: number[], fechaFinReal: string): Observable<{ egresados: number }> {
    return this.http.post<{ egresados: number }>('/api/inscripciones/egresos', {
      inscripcionIds,
      fechaFinReal,
    });
  }
}
