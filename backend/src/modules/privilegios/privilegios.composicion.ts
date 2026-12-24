import type { Router } from 'express';
import type { PrismaClient } from '../../generated/prisma/client';
import type { BusEventos } from '../../shared/events/bus-eventos';
import { PdfPrivilegios } from './pdf-privilegios';
import { PrismaPrivilegiosRepository } from './privilegios.repository';
import { rutasGestionPrivilegios, rutasMisPrivilegios, rutasPrivilegiosDocente } from './privilegios.routes';
import { PrivilegiosService } from './privilegios.service';

export interface RoutersPrivilegios {
  residente: Router;
  docente: Router;
  gestion: Router;
  servicio: PrivilegiosService;
}

/** Arma el módulo de privilegios y genera fichas cuando cambia una inscripción (Observer). */
export function componerPrivilegios(prisma: PrismaClient, bus: BusEventos): RoutersPrivilegios {
  const s = new PrivilegiosService(new PrismaPrivilegiosRepository(prisma), new PdfPrivilegios(), bus);
  bus.suscribir('inscripcion.creada', ({ inscripcionId }) => s.alCambiarInscripcion(inscripcionId));
  bus.suscribir('inscripcion.anioCambiado', ({ inscripcionId }) => s.alCambiarInscripcion(inscripcionId));
  return {
    residente: rutasMisPrivilegios(s),
    docente: rutasPrivilegiosDocente(s),
    gestion: rutasGestionPrivilegios(s),
    servicio: s,
  };
}
