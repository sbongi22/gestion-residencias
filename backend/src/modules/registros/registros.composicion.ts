import type { Router } from 'express';
import type { PrismaClient } from '../../generated/prisma/client';
import type { BusEventos } from '../../shared/events/bus-eventos';
import { ExportadorCsv, ExportadorPdf } from './exportadores';
import { ListadosService } from './listados.service';
import { PlantillasService } from './plantillas.service';
import { PrismaRegistrosRepository } from './registros.repository';
import {
  ListadosController,
  PlantillasController,
  RegistrosController,
  rutasListados,
  rutasPlantillas,
  rutasRegistros,
  rutasValidacion,
  ValidacionController,
} from './registros.routes';
import { RegistrosService } from './registros.service';
import { ValidacionService } from './validacion.service';

export interface RoutersRegistros {
  residente: Router;
  validacion: Router;
  plantillas: Router;
  listados: Router;
}

/** Arma el módulo de registros de procedimientos (repositorio, services y controllers). */
export function componerRegistros(prisma: PrismaClient, bus: BusEventos): RoutersRegistros {
  const repositorio = new PrismaRegistrosRepository(prisma);
  const exportadores = { pdf: new ExportadorPdf(), csv: new ExportadorCsv() };
  return {
    residente: rutasRegistros(
      new RegistrosController(new RegistrosService(repositorio, bus, exportadores.pdf)),
    ),
    validacion: rutasValidacion(new ValidacionController(new ValidacionService(repositorio, bus))),
    plantillas: rutasPlantillas(new PlantillasController(new PlantillasService(repositorio, bus))),
    listados: rutasListados(new ListadosController(new ListadosService(repositorio, exportadores, bus))),
  };
}
