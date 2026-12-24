import type { Router } from 'express';
import type { PrismaClient } from '../../generated/prisma/client';
import type { BusEventos } from '../../shared/events/bus-eventos';
import { PrismaActividadesRepository } from './actividades.repository';
import { rutasActividades, rutasCatalogosActividades, rutasListadoActividades } from './actividades.routes';
import { ActividadesService, GestionActividadesService } from './actividades.service';

export interface RoutersActividades {
  residente: Router;
  listado: Router;
  catalogos: Router;
}

/** Arma el módulo de actividades académicas. */
export function componerActividades(prisma: PrismaClient, bus: BusEventos): RoutersActividades {
  const repositorio = new PrismaActividadesRepository(prisma);
  const gestion = new GestionActividadesService(repositorio, bus);
  return {
    residente: rutasActividades(new ActividadesService(repositorio, bus)),
    listado: rutasListadoActividades(gestion),
    catalogos: rutasCatalogosActividades(gestion),
  };
}
