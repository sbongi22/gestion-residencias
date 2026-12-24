import { HttpClient, HttpParams, type HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';
import type { Archivo } from './registros-api';

export interface TipoOpcion {
  id: number;
  nombre: string;
}

export interface InscripcionActividades {
  id: number;
  etiqueta: string;
  soloLectura: boolean;
  fechaInicio: string;
}

export interface FormularioActividad {
  inscripcion: InscripcionActividades;
  residente: { apellidos: string; nombres: string; tipoDocumento: string; numeroDocumento: string };
  tiposActividad: TipoOpcion[];
  tiposAsistencia: (TipoOpcion & { esPorDefecto: boolean })[];
}

export interface Actividad {
  id: number;
  fechaEvento: string;
  tipoActividad: TipoOpcion;
  tipoAsistencia: TipoOpcion;
  titulo: string | null;
  lugar: string | null;
  comentarios: string | null;
  editable?: boolean;
}

export interface DatosActividad {
  inscripcionId?: number;
  tipoActividadId: number | null;
  tipoAsistenciaId: number | null;
  fechaEvento: string;
  titulo: string;
  lugar: string;
  comentarios: string;
}

export interface FilaActividad {
  id: number;
  fechaEvento: string;
  residente: { apellidos: string; nombres: string; numeroDocumento: string };
  programa: string;
  tipoActividad: string;
  tipoAsistencia: string;
  titulo: string | null;
  lugar: string | null;
  comentarios: string | null;
}

export interface PaginaActividades {
  total: number;
  pagina: number;
  porPagina: number;
  filas: FilaActividad[];
}

export interface TipoCatalogo {
  id: number;
  nombre: string;
  orden: number;
  activo: boolean;
  esPorDefecto?: boolean;
  cantidad: number;
}

export type Catalogo = 'actividad' | 'asistencia';

type Filtros = Record<string, string | number | null | undefined>;

function params(filtros: Filtros): HttpParams {
  let p = new HttpParams();
  for (const [clave, valor] of Object.entries(filtros)) {
    if (valor !== null && valor !== undefined && valor !== '') p = p.set(clave, String(valor));
  }
  return p;
}

/** Nombre del archivo que manda el backend en Content-Disposition. */
export function nombreDeArchivo(r: HttpResponse<Blob>, porDefecto: string): string {
  return /filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') ?? '')?.[1] ?? porDefecto;
}

/** Actividades académicas: residente (carga) y Docencia (listado y catálogos). */
@Injectable({ providedIn: 'root' })
export class ActividadesApi {
  private readonly http = inject(HttpClient);

  formulario(inscripcionId?: number): Observable<FormularioActividad> {
    return this.http.get<FormularioActividad>('/api/actividades/formulario', {
      params: params({ inscripcionId }),
    });
  }
  mias(inscripcionId?: number) {
    return this.http.get<{ inscripcion: InscripcionActividades; actividades: Actividad[] }>(
      '/api/actividades',
      { params: params({ inscripcionId }) },
    );
  }
  detalle(id: number): Observable<Actividad> {
    return this.http.get<Actividad>(`/api/actividades/${id}`);
  }
  crear(datos: DatosActividad): Observable<Actividad> {
    return this.http.post<Actividad>('/api/actividades', datos);
  }
  actualizar(id: number, datos: DatosActividad): Observable<Actividad> {
    return this.http.put<Actividad>(`/api/actividades/${id}`, datos);
  }
  borrar(id: number): Observable<void> {
    return this.http.delete<void>(`/api/actividades/${id}`);
  }

  // Docencia
  listado(filtros: Filtros): Observable<PaginaActividades> {
    return this.http.get<PaginaActividades>('/api/listados/actividades', {
      params: params(filtros),
    });
  }
  exportar(filtros: Filtros): Observable<Archivo> {
    return this.http
      .get('/api/listados/actividades/exportar', {
        params: params(filtros),
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((r) => ({
          contenido: r.body!,
          nombre: nombreDeArchivo(r, 'actividades-academicas.csv'),
        })),
      );
  }
  catalogos() {
    return this.http.get<{ tiposActividad: TipoCatalogo[]; tiposAsistencia: TipoCatalogo[] }>(
      '/api/catalogos-actividades',
    );
  }
  crearTipo(catalogo: Catalogo, nombre: string): Observable<TipoCatalogo> {
    return this.http.post<TipoCatalogo>(`/api/catalogos-actividades/${catalogo}`, { nombre });
  }
  actualizarTipo(
    catalogo: Catalogo,
    id: number,
    datos: { nombre: string; activo?: boolean; esPorDefecto?: boolean },
  ): Observable<TipoCatalogo> {
    return this.http.put<TipoCatalogo>(`/api/catalogos-actividades/${catalogo}/${id}`, datos);
  }
}
