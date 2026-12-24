import type { SaludRepository } from './salud.repository';

export interface EstadoSalud {
  estado: 'ok' | 'degradado';
  baseDeDatos: 'ok' | 'sin conexión';
  version: string;
  fecha: string;
}

export class SaludService {
  constructor(
    private readonly repositorio: SaludRepository,
    private readonly version: string,
  ) {}

  async consultar(): Promise<EstadoSalud> {
    const baseOk = await this.repositorio.baseDisponible();
    return {
      estado: baseOk ? 'ok' : 'degradado',
      baseDeDatos: baseOk ? 'ok' : 'sin conexión',
      version: this.version,
      fecha: new Date().toISOString(),
    };
  }
}
