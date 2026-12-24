import { Router, type Request, type Response } from 'express';
import { actorDe } from '../../shared/http/actor';
import { idParamDto } from '../../shared/http/dto-comunes';
import { authDe } from '../../shared/middlewares/autenticacion';
import {
  abrirTurnoDto,
  conformidadDto,
  filtroEvaluacionesDto,
  formularioQueryDto,
  guardarEvaluacionDto,
  listadoEvaluacionesDto,
  misEvaluacionesDto,
  reaperturaDto,
  turnoQueryDto,
} from './evaluaciones.dto';
import type { EvaluarService } from './evaluar.service';
import type { GestionEvaluacionesService } from './gestion-evaluaciones.service';
import type { MisEvaluacionesService } from './mis-evaluaciones.service';

function enviarPdf(res: Response, a: { contenido: Buffer; tipoContenido: string; nombre: string }) {
  res.setHeader('Content-Type', a.tipoContenido);
  res.setHeader('Content-Disposition', `attachment; filename="${a.nombre}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(a.contenido);
}

/** Docente: turnos, listado por turno y formulario (borrador / envío). */
export function rutasEvaluar(s: EvaluarService): Router {
  const r = Router();
  r.get('/turnos', async (req: Request, res: Response) => {
    res.json(await s.turnos(authDe(req).usuarioId));
  });
  r.get('/', async (req: Request, res: Response) => {
    res.json(await s.listado(authDe(req).usuarioId, turnoQueryDto.parse(req.query).periodoId));
  });
  r.get('/formulario', async (req: Request, res: Response) => {
    const { periodoId, inscripcionId } = formularioQueryDto.parse(req.query);
    res.json(await s.formulario(authDe(req).usuarioId, periodoId, inscripcionId));
  });
  r.put('/', async (req: Request, res: Response) => {
    res.json(await s.guardar(authDe(req).usuarioId, guardarEvaluacionDto.parse(req.body), actorDe(req)));
  });
  return r;
}

/** Residente: sus evaluaciones enviadas y la conformidad. */
export function rutasMisEvaluaciones(s: MisEvaluacionesService): Router {
  const r = Router();
  r.get('/', async (req: Request, res: Response) => {
    res.json(await s.listar(authDe(req).usuarioId, misEvaluacionesDto.parse(req.query).inscripcionId));
  });
  r.get('/:id', async (req: Request, res: Response) => {
    res.json(await s.detalle(authDe(req).usuarioId, idParamDto.parse(req.params).id));
  });
  r.get('/:id/pdf', async (req: Request, res: Response) => {
    enviarPdf(res, await s.pdf(authDe(req).usuarioId, idParamDto.parse(req.params).id));
  });
  r.post('/:id/conformidad', async (req: Request, res: Response) => {
    const { id } = idParamDto.parse(req.params);
    const { observacion } = conformidadDto.parse(req.body);
    res.json(await s.darConformidad(authDe(req).usuarioId, id, observacion, actorDe(req)));
  });
  return r;
}

/** Admin: turnos fijos; Docencia los abre de a uno y no se cierran ni se borran. */
export function rutasTurnos(s: GestionEvaluacionesService): Router {
  const r = Router();
  r.get('/', async (_req: Request, res: Response) => {
    res.json(await s.turnos());
  });
  r.get('/disponibles', async (_req: Request, res: Response) => {
    res.json(await s.turnosDisponibles());
  });
  r.post('/', async (req: Request, res: Response) => {
    res.status(201).json(await s.abrirTurno(abrirTurnoDto.parse(req.body), actorDe(req)));
  });
  return r;
}

/** Admin: listado, detalle, reedición e impresión de evaluaciones; plantillas (lectura). */
export function rutasGestionEvaluaciones(s: GestionEvaluacionesService): Router {
  const r = Router();
  r.get('/', async (req: Request, res: Response) => {
    res.json(await s.listar(listadoEvaluacionesDto.parse(req.query)));
  });
  r.get('/imprimir', async (req: Request, res: Response) => {
    enviarPdf(res, await s.imprimir(filtroEvaluacionesDto.parse(req.query), actorDe(req)));
  });
  r.get('/plantillas', async (_req: Request, res: Response) => {
    res.json(await s.plantillas());
  });
  r.get('/plantillas/:id', async (req: Request, res: Response) => {
    res.json(await s.plantilla(idParamDto.parse(req.params).id));
  });
  r.get('/:id', async (req: Request, res: Response) => {
    res.json(await s.detalle(idParamDto.parse(req.params).id));
  });
  r.get('/:id/pdf', async (req: Request, res: Response) => {
    enviarPdf(res, await s.pdf(idParamDto.parse(req.params).id, actorDe(req)));
  });
  r.post('/:id/reapertura', async (req: Request, res: Response) => {
    const { id } = idParamDto.parse(req.params);
    res.json(await s.reabrir(id, reaperturaDto.parse(req.body).motivo, actorDe(req)));
  });
  r.delete('/:id/impresion', async (req: Request, res: Response) => {
    res.json(await s.desmarcarImpresa(idParamDto.parse(req.params).id, actorDe(req)));
  });
  return r;
}
