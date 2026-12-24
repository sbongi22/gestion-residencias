import { EventEmitter } from 'node:events';
import type { Rol } from '../../generated/prisma/enums';

/** Quién hizo la acción (para la auditoría). */
export interface Actor {
  usuarioId: number | null;
  rolActivo: Rol | null;
  ip?: string;
}

/** Una acción que tiene que quedar en la tabla de auditoría. */
export interface AccionAuditable {
  actor: Actor;
  accion: string;
  entidad: string;
  entidadId?: string | number;
  detalle?: Record<string, unknown>;
}

/**
 * Patrón Observer: los services emiten eventos de dominio y los suscriptores
 * (auditoría, notificaciones, generación de fichas) reaccionan sin que el service los conozca.
 */
export interface EventosDominio {
  'accion.auditable': AccionAuditable;
  'inscripcion.creada': { inscripcionId: number };
  'inscripcion.anioCambiado': { inscripcionId: number; anioAnterior: string; anioNuevo: string };
  'registro.validado': { registroId: number; residenteId: number; docenteId: number };
  'evaluacion.enviada': { evaluacionId: number; residenteId: number; docenteId: number };
  'evaluacion.conformada': { evaluacionId: number; residenteId: number };
  'evaluacion.reabierta': { evaluacionId: number; motivo: string };
}

type NombreEvento = keyof EventosDominio;

export class BusEventos {
  private readonly emisor = new EventEmitter();
  private readonly enCurso = new Set<Promise<unknown>>();

  emitir<E extends NombreEvento>(evento: E, datos: EventosDominio[E]): void {
    this.emisor.emit(evento, datos);
  }

  suscribir<E extends NombreEvento>(
    evento: E,
    manejador: (datos: EventosDominio[E]) => void | Promise<void>,
  ) {
    this.emisor.on(evento, (datos: EventosDominio[E]) => {
      const tarea = Promise.resolve(manejador(datos))
        .catch((e) => console.error(`Error en suscriptor de ${evento}:`, e))
        .finally(() => this.enCurso.delete(tarea));
      this.enCurso.add(tarea);
    });
  }

  /** Espera a que terminen los suscriptores en curso (útil en tests). */
  async esperarPendientes(): Promise<void> {
    while (this.enCurso.size > 0) await Promise.all([...this.enCurso]);
  }
}
