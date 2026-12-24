import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type {
  AnalisisImportacion,
  AvisoEnviado,
  DestinatarioAviso,
  ResumenAviso,
  TipoAviso,
  Ciclo,
  DatosInscripcion,
  Inscripcion,
  Pagina,
  PlantillaResumen,
  Programa,
  ProgramaFormulario,
  UsuarioDetalle,
  UsuarioFormulario,
  UsuarioListado,
} from './modelos';

type Filtros = Record<string, string | number | boolean | null | undefined>;

function params(filtros: Filtros): HttpParams {
  let p = new HttpParams();
  for (const [clave, valor] of Object.entries(filtros)) {
    if (valor !== null && valor !== undefined && valor !== '') p = p.set(clave, String(valor));
  }
  return p;
}

/** Endpoints de administración (usuarios, programas, inscripciones). */
@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);

  // Usuarios
  usuarios(filtros: Filtros): Observable<Pagina<UsuarioListado>> {
    return this.http.get<Pagina<UsuarioListado>>('/api/usuarios', { params: params(filtros) });
  }
  usuario(id: number): Observable<UsuarioDetalle> {
    return this.http.get<UsuarioDetalle>(`/api/usuarios/${id}`);
  }
  crearUsuario(datos: UsuarioFormulario): Observable<UsuarioListado> {
    return this.http.post<UsuarioListado>('/api/usuarios', datos);
  }
  actualizarUsuario(id: number, datos: UsuarioFormulario): Observable<UsuarioDetalle> {
    return this.http.put<UsuarioDetalle>(`/api/usuarios/${id}`, datos);
  }
  cambiarActivo(id: number, activo: boolean): Observable<void> {
    return this.http.patch<void>(`/api/usuarios/${id}/activo`, { activo });
  }
  reenviarActivacion(id: number): Observable<void> {
    return this.http.post<void>(`/api/usuarios/${id}/reenviar-activacion`, {});
  }

  // Programas
  programas(filtros: Filtros = {}): Observable<Programa[]> {
    return this.http.get<Programa[]>('/api/programas', { params: params(filtros) });
  }
  programa(id: number): Observable<Programa> {
    return this.http.get<Programa>(`/api/programas/${id}`);
  }
  crearPrograma(datos: ProgramaFormulario): Observable<Programa> {
    return this.http.post<Programa>('/api/programas', datos);
  }
  actualizarPrograma(id: number, datos: ProgramaFormulario): Observable<Programa> {
    return this.http.put<Programa>(`/api/programas/${id}`, datos);
  }
  // Inscripciones
  /** Nuevo programa para un residente sin inscripción activa (ej. fellowship después de la básica). */
  crearInscripcion(residenteId: number, datos: DatosInscripcion): Observable<Inscripcion> {
    return this.http.post<Inscripcion>('/api/inscripciones', { residenteId, ...datos });
  }
  marcarProximoJR(id: number, proximoJR: boolean): Observable<Inscripcion> {
    return this.http.put<Inscripcion>(`/api/inscripciones/${id}/proximo-jr`, { proximoJR });
  }
  egresar(id: number, fechaFinReal: string): Observable<Inscripcion> {
    return this.http.post<Inscripcion>(`/api/inscripciones/${id}/egreso`, { fechaFinReal });
  }
  darDeBaja(id: number, fecha: string, motivo: string): Observable<Inscripcion> {
    return this.http.post<Inscripcion>(`/api/inscripciones/${id}/baja`, { fecha, motivo });
  }

  // Importación de la nómina (CSV)
  analizarImportacion(
    contenido: string,
    mapeo: Record<string, number>,
  ): Observable<AnalisisImportacion> {
    return this.http.post<AnalisisImportacion>('/api/usuarios/importacion/analisis', {
      contenido,
      mapeo,
    });
  }
  importar(contenido: string, mapeo: Record<string, number>): Observable<{ creados: number }> {
    return this.http.post<{ creados: number }>('/api/usuarios/importacion', { contenido, mapeo });
  }

  // Avisos a residentes
  resumenAvisos(): Observable<ResumenAviso[]> {
    return this.http.get<ResumenAviso[]>('/api/avisos');
  }
  destinatarios(tipo: TipoAviso): Observable<DestinatarioAviso[]> {
    return this.http.get<DestinatarioAviso[]>(`/api/avisos/${tipo}`);
  }
  enviarAviso(
    tipo: TipoAviso,
    usuarioIds: number[],
  ): Observable<{ enviados: number; omitidos: { usuarioId: number; motivo: string }[] }> {
    return this.http.post<{ enviados: number; omitidos: { usuarioId: number; motivo: string }[] }>(
      `/api/avisos/${tipo}`,
      {
        usuarioIds,
      },
    );
  }
  historialAvisos(): Observable<AvisoEnviado[]> {
    return this.http.get<AvisoEnviado[]>('/api/avisos/historial');
  }

  // Otros
  plantillas(): Observable<PlantillaResumen[]> {
    return this.http.get<PlantillaResumen[]>('/api/referencias/plantillas-registro');
  }
  ciclos(): Observable<Ciclo[]> {
    return this.http.get<Ciclo[]>('/api/referencias/ciclos');
  }
}
