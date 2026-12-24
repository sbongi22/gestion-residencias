import type { BusEventos } from '../../shared/events/bus-eventos';
import type { AuditoriaRepository } from './auditoria.repository';

/** Observer: toda acción auditable que emiten los services termina en la tabla de auditoría. */
export function suscribirAuditoria(bus: BusEventos, repositorio: AuditoriaRepository): void {
  bus.suscribir('accion.auditable', (accion) => repositorio.registrar(accion));
}
