import { conTratamiento } from '../../shared/domain/tratamiento';
import { AppError } from '../../shared/errors/app-error';
import type { AuditoriaRepository } from './auditoria.repository';

export interface ConsultaAuditoria {
  desde?: string;
  hasta?: string;
  usuario?: string;
  accion?: string;
  entidad?: string;
  pagina: number;
  tamanio: number;
}

/** Inicio del día en Buenos Aires (UTC-3, sin horario de verano). */
function inicioDelDia(iso: string): Date {
  return new Date(`${iso}T00:00:00-03:00`);
}

/** Consulta de la auditoría (solo lectura, para el admin). */
export class AuditoriaService {
  constructor(private readonly repositorio: AuditoriaRepository) {}

  async consultar(c: ConsultaAuditoria) {
    if (c.desde && c.hasta && c.desde > c.hasta) {
      throw AppError.solicitudInvalida('La fecha "desde" no puede ser posterior a "hasta"');
    }
    const hastaExclusivo = c.hasta ? inicioDelDia(c.hasta) : undefined;
    hastaExclusivo?.setUTCDate(hastaExclusivo.getUTCDate() + 1);
    const { total, filas } = await this.repositorio.consultar({
      desde: c.desde ? inicioDelDia(c.desde) : undefined,
      hastaExclusivo,
      usuario: c.usuario,
      accion: c.accion,
      entidad: c.entidad,
      saltar: (c.pagina - 1) * c.tamanio,
      tomar: c.tamanio,
    });
    return {
      total,
      pagina: c.pagina,
      paginas: Math.max(1, Math.ceil(total / c.tamanio)),
      filas: filas.map((f) => ({
        id: f.id.toString(),
        fecha: f.fecha,
        usuario: f.usuario
          ? {
              id: f.usuario.id,
              nombre: conTratamiento(f.usuario.tratamiento, `${f.usuario.apellidos}, ${f.usuario.nombres}`),
              documento: f.usuario.numeroDocumento,
            }
          : null,
        rolActivo: f.rolActivo,
        accion: f.accion,
        entidad: f.entidad,
        entidadId: f.entidadId,
        detalle: f.detalle ?? null,
        ip: f.ip,
      })),
    };
  }

  filtros() {
    return this.repositorio.valoresDistintos();
  }
}
