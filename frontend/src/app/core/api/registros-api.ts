import { HttpClient, HttpParams, type HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';
import type {
  DatosRegistroNuevo,
  DetallePropio,
  DetalleRegistro,
  EstadoRegistro,
  FilaBandeja,
  FilaRegistro,
  InscripcionRegistros,
  PaginaRegistros,
  PlantillaEditor,
  PlantillaFormulario,
  ResumenPlantilla,
  SeccionEditor,
} from './registros-modelos';

type Filtros = Record<string, string | number | boolean | null | undefined>;

function params(filtros: Filtros): HttpParams {
  let p = new HttpParams();
  for (const [clave, valor] of Object.entries(filtros)) {
    if (valor !== null && valor !== undefined && valor !== '') p = p.set(clave, String(valor));
  }
  return p;
}

export interface Archivo {
  contenido: Blob;
  nombre: string;
}

/** Endpoints del registro de procedimientos: residente, docente y admin. */
@Injectable({ providedIn: 'root' })
export class RegistrosApi {
  private readonly http = inject(HttpClient);

  // Residente
  formulario(inscripcionId?: number) {
    return this.http.get<{ inscripcion: InscripcionRegistros; plantilla: PlantillaFormulario }>(
      '/api/registros/formulario',
      { params: params({ inscripcionId }) },
    );
  }
  misRegistros(inscripcionId?: number, estado?: EstadoRegistro | '') {
    return this.http.get<{ inscripcion: InscripcionRegistros; registros: FilaRegistro[] }>(
      '/api/registros',
      { params: params({ inscripcionId, estado }) },
    );
  }
  miRegistro(id: number): Observable<DetallePropio> {
    return this.http.get<DetallePropio>(`/api/registros/${id}`);
  }
  crearRegistro(datos: DatosRegistroNuevo): Observable<DetallePropio> {
    return this.http.post<DetallePropio>('/api/registros', datos);
  }
  actualizarRegistro(id: number, datos: DatosRegistroNuevo): Observable<DetallePropio> {
    return this.http.put<DetallePropio>(`/api/registros/${id}`, datos);
  }

  // Docente
  bandeja(): Observable<FilaBandeja[]> {
    return this.http.get<FilaBandeja[]>('/api/validacion/residentes');
  }
  registrosDeResidente(residenteId: number, estado?: EstadoRegistro | '') {
    return this.http.get<{ residente: FilaBandeja; registros: FilaRegistro[] }>(
      `/api/validacion/residentes/${residenteId}/registros`,
      { params: params({ estado }) },
    );
  }
  registroParaValidar(id: number): Observable<DetalleRegistro> {
    return this.http.get<DetalleRegistro>(`/api/validacion/registros/${id}`);
  }
  validar(ids: number[]): Observable<{ validados: number }> {
    return this.http.post<{ validados: number }>('/api/validacion/registros/validar', { ids });
  }

  // Admin: plantillas
  plantillas(): Observable<ResumenPlantilla[]> {
    return this.http.get<ResumenPlantilla[]>('/api/plantillas-registro');
  }
  plantilla(id: number): Observable<PlantillaEditor> {
    return this.http.get<PlantillaEditor>(`/api/plantillas-registro/${id}`);
  }
  crearPlantilla(nombre: string): Observable<PlantillaEditor> {
    return this.http.post<PlantillaEditor>('/api/plantillas-registro', { nombre });
  }
  duplicarPlantilla(id: number, nombre: string): Observable<PlantillaEditor> {
    return this.http.post<PlantillaEditor>(`/api/plantillas-registro/${id}/duplicar`, { nombre });
  }
  guardarPlantilla(
    id: number,
    datos: {
      nombre: string;
      descripcion: string | null;
      secciones: SeccionEditor[];
    },
  ): Observable<PlantillaEditor> {
    return this.http.put<PlantillaEditor>(`/api/plantillas-registro/${id}`, datos);
  }
  asignarProgramas(id: number, programaIds: number[]): Observable<PlantillaEditor> {
    return this.http.put<PlantillaEditor>(`/api/plantillas-registro/${id}/programas`, {
      programaIds,
    });
  }

  // Admin: listados e impresión
  listado(filtros: Filtros): Observable<PaginaRegistros> {
    return this.http.get<PaginaRegistros>('/api/listados/registros', { params: params(filtros) });
  }
  detalleAdmin(id: number): Observable<DetalleRegistro> {
    return this.http.get<DetalleRegistro>(`/api/listados/registros/${id}`);
  }
  pdf(id: number): Observable<Archivo> {
    return this.archivo(`/api/listados/registros/${id}/pdf`, {});
  }
  exportar(filtros: Filtros): Observable<Archivo> {
    return this.archivo('/api/listados/registros/exportar', filtros);
  }

  /** PDF de un registro propio (residente). */
  pdfPropio(id: number): Observable<Archivo> {
    return this.archivo(`/api/registros/${id}/pdf`, {});
  }

  private archivo(url: string, filtros: Filtros): Observable<Archivo> {
    return this.http
      .get(url, { params: params(filtros), responseType: 'blob', observe: 'response' })
      .pipe(map((r: HttpResponse<Blob>) => ({ contenido: r.body!, nombre: nombreDeArchivo(r) })));
  }
}

function nombreDeArchivo(r: HttpResponse<Blob>): string {
  const disposicion = r.headers.get('Content-Disposition') ?? '';
  return /filename="([^"]+)"/.exec(disposicion)?.[1] ?? 'registros.pdf';
}

/** Descarga un archivo en el navegador (funciona también desde el celular). */
export function guardarArchivo({ contenido, nombre }: Archivo): void {
  const url = URL.createObjectURL(contenido);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
