import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';
import { nombreDeArchivo } from './actividades-api';
import type { Archivo } from './registros-api';

export type EstadoInscripcion = 'ACTIVA' | 'EGRESADO' | 'BAJA';

export interface ProgramaConstancia {
  inscripcionId: number;
  etiqueta: string;
  estado: EstadoInscripcion;
  puedeEmitir: boolean;
}

export interface FilaConstancia {
  id: number;
  numero: number;
  fechaEmision: string;
  residente: { apellidos: string; nombres: string; numeroDocumento: string };
  programa: string;
  emitidaPorElResidente: boolean;
  emitidaPor: string;
}

export interface InscripcionEncontrada extends ProgramaConstancia {
  residente: { apellidos: string; nombres: string; numeroDocumento: string };
}

export type FormatoFecha = 'LETRAS' | 'NUMERICO';

export interface DatosConfiguracion {
  nombreJefeDocencia: string;
  cargoJefeDocencia: string;
  ciudadEmision: string;
  piePaginaTexto: string;
  formatoFechaConstancia: FormatoFecha;
  plantillaConstancia: string;
}

export interface Configuracion extends DatosConfiguracion {
  nombreInstitucion: string;
  nombreDepartamento: string;
  tieneFirma: boolean;
  variables: string[];
  actualizadoEn: string;
}

/** Constancias de residencia (residente y Docencia) y configuración institucional. */
@Injectable({ providedIn: 'root' })
export class ConstanciasApi {
  private readonly http = inject(HttpClient);

  // Residente
  mias() {
    return this.http.get<{ programas: ProgramaConstancia[]; constancias: FilaConstancia[] }>(
      '/api/constancias',
    );
  }
  generar(inscripcionId: number): Observable<{ id: number; numero: number }> {
    return this.http.post<{ id: number; numero: number }>('/api/constancias', { inscripcionId });
  }
  pdf(id: number): Observable<Archivo> {
    return this.archivo(`/api/constancias/${id}/pdf`);
  }

  // Docencia
  historial(busqueda: string, pagina: number, porPagina: number) {
    let params = new HttpParams().set('pagina', pagina).set('porPagina', porPagina);
    if (busqueda) params = params.set('busqueda', busqueda);
    return this.http.get<{
      total: number;
      pagina: number;
      porPagina: number;
      filas: FilaConstancia[];
    }>('/api/gestion-constancias', { params });
  }
  buscarInscripciones(busqueda: string): Observable<InscripcionEncontrada[]> {
    return this.http.get<InscripcionEncontrada[]>('/api/gestion-constancias/inscripciones', {
      params: { busqueda },
    });
  }
  emitir(inscripcionId: number): Observable<{ id: number; numero: number }> {
    return this.http.post<{ id: number; numero: number }>('/api/gestion-constancias', {
      inscripcionId,
    });
  }
  pdfAdmin(id: number): Observable<Archivo> {
    return this.archivo(`/api/gestion-constancias/${id}/pdf`);
  }

  // Configuración
  configuracion(): Observable<Configuracion> {
    return this.http.get<Configuracion>('/api/configuracion');
  }
  guardarConfiguracion(datos: DatosConfiguracion): Observable<Configuracion> {
    return this.http.put<Configuracion>('/api/configuracion', datos);
  }
  vistaPrevia(datos: DatosConfiguracion): Observable<Archivo> {
    return this.http
      .post('/api/configuracion/vista-previa', datos, { responseType: 'blob', observe: 'response' })
      .pipe(map((r) => ({ contenido: r.body!, nombre: nombreDeArchivo(r, 'vista-previa.pdf') })));
  }
  firma(): Observable<Blob> {
    return this.http.get('/api/configuracion/firma', { responseType: 'blob' });
  }
  guardarFirma(imagen: string): Observable<Configuracion> {
    return this.http.put<Configuracion>('/api/configuracion/firma', { imagen });
  }

  private archivo(url: string): Observable<Archivo> {
    return this.http
      .get(url, { responseType: 'blob', observe: 'response' })
      .pipe(map((r) => ({ contenido: r.body!, nombre: nombreDeArchivo(r, 'constancia.pdf') })));
  }
}
