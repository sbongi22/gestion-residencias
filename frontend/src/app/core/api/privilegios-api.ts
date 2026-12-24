import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';
import { nombreDeArchivo } from './actividades-api';
import type { Archivo } from './registros-api';

export type EstadoMatriz = 'BORRADOR' | 'VALIDADA';
export type EstadoFicha = 'PENDIENTE_FIRMA' | 'FIRMADA' | 'REEMPLAZADA';

export interface Ciclo {
  id: number;
  nombre: string;
  fechaInicio: string;
  fechaFin: string;
  estado: 'EN_PREPARACION' | 'ACTIVO' | 'CERRADO';
}

export interface ResumenMatriz {
  id: number;
  version: number;
  estado: EstadoMatriz;
  notas: number;
  fechaValidacion: string | null;
  validadaPor: string | null;
}

export interface PrivilegioMatriz {
  texto: string;
  subgrupo: string | null;
  niveles: Record<string, string>;
}

export interface SeccionMatriz {
  titulo: string;
  privilegios: PrivilegioMatriz[];
}

export interface Matriz {
  id: number;
  version: number;
  estado: EstadoMatriz;
  editable: boolean;
  esUltimaVersion: boolean;
  anios: string[];
  etiquetasAnios: string[];
  duracionTexto: string | null;
  usaSubgrupos: boolean;
  programa: { id: number; nombre: string; tipo: string; servicio: string | null };
  validadaPor: string | null;
  fechaValidacion: string | null;
  actualizadoEn: string;
  secciones: SeccionMatriz[];
  escala: {
    introduccion: string;
    grupos: Record<string, number[]>;
    niveles: Record<string, string>;
  };
}

export interface ItemFicha {
  subgrupo: string | null;
  texto: string;
  nivel: string;
  modificado: boolean;
}

export interface Ficha {
  id: number;
  version: number;
  estado: EstadoFicha;
  anioCursado: string;
  anio: string;
  ciclo: Ciclo;
  residente: { apellidos: string; nombres: string; numeroDocumento: string };
  programa: string;
  programaMatriz: string;
  validadaPor: string | null;
  fechaValidacion: string | null;
  motivoCambio: string | null;
  fechaFirma: string | null;
  comentarioResidente: string | null;
  creadoEn: string;
  conservaFirmaAnterior: boolean;
  puedeFirmar: boolean;
  secciones: { titulo: string; items: ItemFicha[] }[];
}

export interface ResumenFicha {
  id: number;
  version: number;
  estado: EstadoFicha;
  ciclo: string;
  anio: string;
  fechaFirma: string | null;
  creadoEn: string;
  motivoCambio: string | null;
}

export interface FichaDeResidente extends ResumenFicha {
  residente: { apellidos: string; nombres: string; numeroDocumento: string };
  programa: string;
}

export interface TextosFicha {
  titulo: string;
  introduccion: string;
  nota: string;
  escala_titulo: string;
  escala: Record<string, string>;
}

export interface MisPrivilegios {
  inscripcion: { id: number; etiqueta: string; soloLectura: boolean };
  vigente: Ficha | null;
  historial: ResumenFicha[];
  escala: TextosFicha;
}

export interface PanelDocente {
  puedeValidar: boolean;
  matrices: { programa: { id: number; nombre: string }; matriz: ResumenMatriz | null }[];
}

export interface FilaPanelAdmin {
  programa: { id: number; nombre: string; tipo: string };
  matriz: ResumenMatriz | null;
  fichasFirmadas: number;
  fichasPendientes: number;
}

export interface PanelAdmin {
  ciclos: Ciclo[];
  ciclo: Ciclo | null;
  programas: FilaPanelAdmin[];
}

export const ETIQUETA_FICHA: Record<EstadoFicha, string> = {
  PENDIENTE_FIRMA: 'Pendiente de firma',
  FIRMADA: 'Firmada',
  REEMPLAZADA: 'Reemplazada',
};
export const CLASE_FICHA: Record<EstadoFicha, string> = {
  PENDIENTE_FIRMA: 'estado estado-pendiente',
  FIRMADA: 'estado estado-ok',
  REEMPLAZADA: 'estado estado-inactivo',
};

/** Igual que el backend: 1 a 4, rango ("2-3", "3 y 4", "1, 2 y 3") o "-" / vacío (no aplica). */
export function nivelValido(valor: string): boolean {
  const t = valor.trim();
  if (['', '-', '–', '—'].includes(t)) return true;
  const rango = /^([1-4])\s*[-–]\s*([1-4])$/.exec(t);
  if (rango) return Number(rango[1]) < Number(rango[2]);
  return t.split(/\s*(?:,|\sy\s)\s*/i).every((p) => /^[1-4]$/.test(p));
}

/** Residente, docente y Docencia: matrices de privilegios y fichas personales. */
@Injectable({ providedIn: 'root' })
export class PrivilegiosApi {
  private readonly http = inject(HttpClient);

  // Residente
  mios(inscripcionId?: number): Observable<MisPrivilegios> {
    const params = inscripcionId ? new HttpParams().set('inscripcionId', inscripcionId) : undefined;
    return this.http.get<MisPrivilegios>('/api/mis-privilegios', { params });
  }
  miFicha(id: number): Observable<Ficha> {
    return this.http.get<Ficha>(`/api/mis-privilegios/fichas/${id}`);
  }
  firmar(id: number): Observable<Ficha> {
    return this.http.post<Ficha>(`/api/mis-privilegios/fichas/${id}/firma`, { acepto: true });
  }
  pdfMiFicha(id: number): Observable<Archivo> {
    return this.archivo(`/api/mis-privilegios/fichas/${id}/pdf`);
  }

  // Docente
  panelDocente(): Observable<PanelDocente> {
    return this.http.get<PanelDocente>('/api/privilegios-docente');
  }
  matrizDocente(id: number): Observable<Matriz> {
    return this.http.get<Matriz>(`/api/privilegios-docente/matrices/${id}`);
  }
  validar(id: number): Observable<{ fichasGeneradas: number }> {
    return this.http.post<{ fichasGeneradas: number }>(
      `/api/privilegios-docente/matrices/${id}/validacion`,
      {},
    );
  }

  // Docencia
  panelAdmin(cicloId?: number): Observable<PanelAdmin> {
    const params = cicloId ? new HttpParams().set('cicloId', cicloId) : undefined;
    return this.http.get<PanelAdmin>('/api/gestion-privilegios', { params });
  }
  crearMatriz(programaId: number): Observable<{ id: number }> {
    return this.http.post<{ id: number }>(
      `/api/gestion-privilegios/programas/${programaId}/matriz`,
      {},
    );
  }
  matriz(id: number): Observable<Matriz> {
    return this.http.get<Matriz>(`/api/gestion-privilegios/matrices/${id}`);
  }
  guardarMatriz(id: number, secciones: SeccionMatriz[]): Observable<Matriz> {
    return this.http.put<Matriz>(`/api/gestion-privilegios/matrices/${id}`, { secciones });
  }
  nuevaVersion(id: number): Observable<{ id: number }> {
    return this.http.post<{ id: number }>(
      `/api/gestion-privilegios/matrices/${id}/nueva-version`,
      {},
    );
  }
  pdfMatriz(id: number): Observable<Archivo> {
    return this.archivo(`/api/gestion-privilegios/matrices/${id}/pdf`);
  }
  fichasDelPrograma(programaId: number, cicloId?: number, estado?: EstadoFicha | '') {
    const params = this.filtrosFichas(programaId, cicloId, estado);
    return this.http.get<{ ciclo: Ciclo | null; fichas: FichaDeResidente[] }>(
      '/api/gestion-privilegios/fichas',
      {
        params,
      },
    );
  }
  /** Todas las fichas filtradas en un solo PDF. */
  pdfFichas(programaId: number, cicloId?: number, estado?: EstadoFicha | ''): Observable<Archivo> {
    return this.http
      .get('/api/gestion-privilegios/fichas/pdf', {
        params: this.filtrosFichas(programaId, cicloId, estado),
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(map((r) => ({ contenido: r.body!, nombre: nombreDeArchivo(r, 'fichas.pdf') })));
  }
  ficha(id: number): Observable<Ficha> {
    return this.http.get<Ficha>(`/api/gestion-privilegios/fichas/${id}`);
  }
  pdfFicha(id: number): Observable<Archivo> {
    return this.archivo(`/api/gestion-privilegios/fichas/${id}/pdf`);
  }

  private filtrosFichas(programaId: number, cicloId?: number, estado?: EstadoFicha | '') {
    let params = new HttpParams().set('programaId', programaId);
    if (cicloId) params = params.set('cicloId', cicloId);
    if (estado) params = params.set('estado', estado);
    return params;
  }

  private archivo(url: string): Observable<Archivo> {
    return this.http
      .get(url, { responseType: 'blob', observe: 'response' })
      .pipe(map((r) => ({ contenido: r.body!, nombre: nombreDeArchivo(r, 'privilegios.pdf') })));
  }
}
