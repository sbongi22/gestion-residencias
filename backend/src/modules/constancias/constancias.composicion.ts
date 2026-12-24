import type { Router } from 'express';
import type { PrismaClient } from '../../generated/prisma/client';
import type { BusEventos } from '../../shared/events/bus-eventos';
import { PrismaConstanciasRepository } from './constancias.repository';
import { rutasConfiguracion, rutasGestionConstancias, rutasMisConstancias } from './constancias.routes';
import { ConstanciasService } from './constancias.service';

export interface RoutersConstancias {
  residente: Router;
  gestion: Router;
  configuracion: Router;
}

/** Arma el módulo de constancias y la configuración institucional. */
export function componerConstancias(prisma: PrismaClient, bus: BusEventos): RoutersConstancias {
  const s = new ConstanciasService(new PrismaConstanciasRepository(prisma), bus);
  return {
    residente: rutasMisConstancias(s),
    gestion: rutasGestionConstancias(s),
    configuracion: rutasConfiguracion(s),
  };
}
