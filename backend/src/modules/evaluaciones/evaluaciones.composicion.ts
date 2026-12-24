import type { Router } from 'express';
import type { PrismaClient } from '../../generated/prisma/client';
import type { BusEventos } from '../../shared/events/bus-eventos';
import type { MailSender } from '../correo/mail-sender';
import { correoRecordatorio } from '../correo/plantillas-correo';
import { PrismaEvaluacionesRepository } from './evaluaciones.repository';
import {
  rutasEvaluar,
  rutasGestionEvaluaciones,
  rutasMisEvaluaciones,
  rutasTurnos,
} from './evaluaciones.routes';
import { EvaluarService } from './evaluar.service';
import { GestionEvaluacionesService } from './gestion-evaluaciones.service';
import { MisEvaluacionesService } from './mis-evaluaciones.service';
import { ExportadorPdfEvaluacion } from './pdf-evaluacion';

export interface RoutersEvaluaciones {
  docente: Router;
  residente: Router;
  turnos: Router;
  gestion: Router;
}

/** Arma el módulo de evaluaciones de desempeño y su aviso por mail al residente. */
export function componerEvaluaciones(
  prisma: PrismaClient,
  bus: BusEventos,
  mail: MailSender,
  urlFrontend: string,
): RoutersEvaluaciones {
  const repositorio = new PrismaEvaluacionesRepository(prisma);
  const pdf = new ExportadorPdfEvaluacion(async () => {
    const c = await prisma.configuracionInstitucional.findUniqueOrThrow({ where: { id: 1 } });
    return {
      logoPath: c.logoPrincipalPath,
      firmaJefeDocenciaPath: c.firmaJefeDocenciaPath,
      nombreJefeDocencia: c.nombreJefeDocencia,
      cargoJefeDocencia: c.cargoJefeDocencia,
    };
  });

  // Observer: cuando el docente envía la evaluación, el residente recibe un mail para leerla y dar conformidad
  bus.suscribir('evaluacion.enviada', async ({ evaluacionId }) => {
    const e = await prisma.evaluacion.findUnique({
      where: { id: evaluacionId },
      select: {
        periodo: { select: { nombre: true } },
        inscripcion: { select: { residente: { select: { id: true, email: true, nombres: true } } } },
      },
    });
    if (!e) return;
    await mail.enviar(
      correoRecordatorio(e.inscripcion.residente, `${urlFrontend}/evaluaciones`, {
        asunto: `Tenés una evaluación para leer (${e.periodo.nombre})`,
        parrafos: [
          `Tu docente cargó la evaluación de desempeño del ${e.periodo.nombre}.`,
          'Entrá al sistema para leerla, escribir tu observación y dar tu conformidad.',
        ],
        boton: 'Ver mis evaluaciones',
      }),
    );
  });

  return {
    docente: rutasEvaluar(new EvaluarService(repositorio, bus)),
    residente: rutasMisEvaluaciones(new MisEvaluacionesService(repositorio, bus, pdf)),
    turnos: rutasTurnos(new GestionEvaluacionesService(repositorio, pdf, bus)),
    gestion: rutasGestionEvaluaciones(new GestionEvaluacionesService(repositorio, pdf, bus)),
  };
}
