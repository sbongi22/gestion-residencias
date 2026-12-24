import type { TipoAviso } from '../../generated/prisma/enums';
import { nombrePrograma } from '../../shared/domain/etiqueta-inscripcion';
import { AppError } from '../../shared/errors/app-error';
import type { Actor, BusEventos } from '../../shared/events/bus-eventos';
import type { AvisosRepository, Candidato } from './avisos.repository';
import type { EstrategiaAviso } from './estrategias';

export interface Destinatario {
  usuarioId: number;
  apellidos: string;
  nombres: string;
  email: string;
  especialidad: string | null;
  pendiente: string;
  ultimoAviso: Date | null;
  /** Ya recibió este aviso hoy: no se le manda otro. */
  avisadoHoy: boolean;
}

const diaBuenosAires = (d: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(d);

export class AvisosService {
  private readonly estrategias: Map<TipoAviso, EstrategiaAviso>;

  constructor(
    private readonly repositorio: AvisosRepository,
    estrategias: EstrategiaAviso[],
    private readonly bus: BusEventos,
    private readonly ahora: () => Date = () => new Date(),
  ) {
    this.estrategias = new Map(estrategias.map((e) => [e.tipo, e]));
  }

  /** Cantidad de residentes o docentes con algo pendiente por cada tipo (para los botones). */
  async resumen() {
    return Promise.all(
      [...this.estrategias.values()].map(async (e) => ({
        tipo: e.tipo,
        titulo: e.titulo,
        destinatarios: e.destinatarios,
        cantidad: (await e.candidatos(this.repositorio)).length,
      })),
    );
  }

  async destinatarios(tipo: TipoAviso): Promise<Destinatario[]> {
    const candidatos = await this.estrategia(tipo).candidatos(this.repositorio);
    const ultimos = await this.repositorio.ultimosAvisos(
      tipo,
      candidatos.map((c) => c.usuarioId),
    );
    const hoy = diaBuenosAires(this.ahora());
    return candidatos.map((c) => {
      const ultimoAviso = ultimos.get(c.usuarioId) ?? null;
      return {
        usuarioId: c.usuarioId,
        apellidos: c.apellidos,
        nombres: c.nombres,
        email: c.email,
        especialidad: c.programas ? c.programas.join(', ') : c.programa ? nombrePrograma(c.programa) : null,
        pendiente: c.pendiente,
        ultimoAviso,
        avisadoHoy: ultimoAviso !== null && diaBuenosAires(ultimoAviso) === hoy,
      };
    });
  }

  /**
   * Envía el aviso a los elegidos. Se omiten (y se informa por qué) los que ya no
   * tienen nada pendiente y los que ya recibieron este aviso hoy.
   */
  async enviar(tipo: TipoAviso, usuarioIds: number[], actor: Actor) {
    if (usuarioIds.length === 0) throw AppError.solicitudInvalida('Elegí al menos un destinatario');
    const estrategia = this.estrategia(tipo);
    const candidatos = new Map<number, Candidato>(
      (await estrategia.candidatos(this.repositorio)).map((c) => [c.usuarioId, c]),
    );
    const ultimos = await this.repositorio.ultimosAvisos(tipo, usuarioIds);
    const hoy = diaBuenosAires(this.ahora());

    const enviados: number[] = [];
    const omitidos: { usuarioId: number; motivo: string }[] = [];
    for (const id of new Set(usuarioIds)) {
      const c = candidatos.get(id);
      const ultimo = ultimos.get(id);
      if (!c) omitidos.push({ usuarioId: id, motivo: 'Ya no tiene este pendiente' });
      else if (ultimo && diaBuenosAires(ultimo) === hoy)
        omitidos.push({ usuarioId: id, motivo: 'Ya se le avisó hoy' });
      else {
        await estrategia.enviar(c);
        await this.repositorio.registrar(tipo, id, actor.usuarioId!, c.pendiente);
        enviados.push(id);
      }
    }

    if (enviados.length > 0) {
      this.bus.emitir('accion.auditable', {
        actor,
        accion: 'AVISO_ENVIADO',
        entidad: 'Aviso',
        detalle: { tipo, usuarios: enviados },
      });
    }
    return { enviados: enviados.length, omitidos };
  }

  historial(limite = 50) {
    return this.repositorio.historial(limite);
  }

  private estrategia(tipo: TipoAviso): EstrategiaAviso {
    const e = this.estrategias.get(tipo);
    if (!e) throw AppError.solicitudInvalida('Tipo de aviso desconocido');
    return e;
  }
}
