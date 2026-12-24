import { HttpClient, HttpParams, type HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';
import type {
  TurnoDisponible,
  DatosEvaluacion,
  TurnosDocente,
  DetalleEvaluacion,
  FilaEvaluacion,
  FilaTurnoDocente,
  FormularioEvaluacion,
  PaginaEvaluaciones,
  PlantillaEvaluacionResumen,
  Turno,
  Criterio,
} from './evaluaciones-modelos';
import type { Archivo } from './registros-api';

type Filtros = Record<string, string | number | boolean | null | undefined>;

function params(filtros: Filtros): HttpParams {
  let p = new HttpParams();
  for (const [clave, valor] of Object.entries(filtros)) {
    if (valor !== null && valor !== undefined && valor !== '') p = p.set(clave, String(valor));
  }
  return p;
}

/** Evaluaciones de desempeño: docente (/evaluar), residente (/mis-evaluaciones) y Docencia. */
@Injectable({ providedIn: 'root' })
export class EvaluacionesApi {
  private readonly http = inject(HttpClient);

  // Docente
  turnosDocente(): Observable<TurnosDocente> {
    return this.http.get<TurnosDocente>('/api/evaluar/turnos');
  }
  listadoTurno(periodoId: number) {
    return this.http.get<{ turno: Turno; pendientes: number; filas: FilaTurnoDocente[] }>(
      '/api/evaluar',
      {
        params: params({ periodoId }),
      },
    );
  }
  formulario(periodoId: number, inscripcionId: number): Observable<FormularioEvaluacion> {
    return this.http.get<FormularioEvaluacion>('/api/evaluar/formulario', {
      params: params({ periodoId, inscripcionId }),
    });
  }
  guardar(datos: DatosEvaluacion): Observable<DetalleEvaluacion> {
    return this.http.put<DetalleEvaluacion>('/api/evaluar', datos);
  }

  // Residente
  misEvaluaciones(inscripcionId?: number) {
    return this.http.get<{
      inscripcion: { id: number; etiqueta: string; soloLectura: boolean };
      evaluaciones: (FilaEvaluacion & {
        pendienteConformidad: boolean;
        bloqueadaPor: string | null;
      })[];
    }>('/api/mis-evaluaciones', { params: params({ inscripcionId }) });
  }
  miEvaluacion(id: number): Observable<DetalleEvaluacion> {
    return this.http.get<DetalleEvaluacion>(`/api/mis-evaluaciones/${id}`);
  }
  /** PDF de una evaluación propia (solo cerradas). */
  miEvaluacionPdf(id: number): Observable<Archivo> {
    return this.archivo(`/api/mis-evaluaciones/${id}/pdf`, {});
  }
  darConformidad(id: number, observacion: string): Observable<DetalleEvaluacion> {
    return this.http.post<DetalleEvaluacion>(`/api/mis-evaluaciones/${id}/conformidad`, {
      observacion,
    });
  }

  // Docencia: turnos
  turnos(): Observable<Turno[]> {
    return this.http.get<Turno[]>('/api/turnos');
  }
  /** Agrega los 6 turnos fijos del año (4 de residencias y 2 de fellowships). */
  turnosDisponibles(): Observable<TurnoDisponible[]> {
    return this.http.get<TurnoDisponible[]>('/api/turnos/disponibles');
  }

  abrirTurno(t: TurnoDisponible): Observable<Turno> {
    const { alcance, mes, anioAcademico } = t;
    return this.http.post<Turno>('/api/turnos', { alcance, mes, anioAcademico });
  }

  // Docencia: evaluaciones
  listado(filtros: Filtros): Observable<PaginaEvaluaciones> {
    return this.http.get<PaginaEvaluaciones>('/api/listados/evaluaciones', {
      params: params(filtros),
    });
  }
  detalle(id: number): Observable<DetalleEvaluacion> {
    return this.http.get<DetalleEvaluacion>(`/api/listados/evaluaciones/${id}`);
  }
  /** Vuelve a "sin imprimir" una evaluación cerrada. */
  desmarcarImpresion(id: number): Observable<unknown> {
    return this.http.delete(`/api/listados/evaluaciones/${id}/impresion`);
  }
  reabrir(id: number, motivo: string): Observable<DetalleEvaluacion> {
    return this.http.post<DetalleEvaluacion>(`/api/listados/evaluaciones/${id}/reapertura`, {
      motivo,
    });
  }
  plantillas(): Observable<PlantillaEvaluacionResumen[]> {
    return this.http.get<PlantillaEvaluacionResumen[]>('/api/listados/evaluaciones/plantillas');
  }
  plantilla(id: number) {
    return this.http.get<PlantillaEvaluacionResumen & { criterios: Criterio[] }>(
      `/api/listados/evaluaciones/plantillas/${id}`,
    );
  }
  pdf(id: number): Observable<Archivo> {
    return this.archivo(`/api/listados/evaluaciones/${id}/pdf`, {});
  }
  imprimir(filtros: Filtros): Observable<Archivo> {
    return this.archivo('/api/listados/evaluaciones/imprimir', filtros);
  }

  private archivo(url: string, filtros: Filtros): Observable<Archivo> {
    return this.http
      .get(url, { params: params(filtros), responseType: 'blob', observe: 'response' })
      .pipe(
        map((r: HttpResponse<Blob>) => ({
          contenido: r.body!,
          nombre:
            /filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') ?? '')?.[1] ??
            'evaluacion.pdf',
        })),
      );
  }
}
