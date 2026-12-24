import { Router, type Request, type Response } from 'express';
import { actorDe } from '../../shared/http/actor';
import { idParamDto } from '../../shared/http/dto-comunes';
import { authDe } from '../../shared/middlewares/autenticacion';
import {
  busquedaInscripcionesDto,
  configuracionDto,
  emitirConstanciaDto,
  firmaDto,
  listadoConstanciasDto,
} from './constancias.dto';
import type { Archivo, ConstanciasService } from './constancias.service';

function enviar(res: Response, a: Archivo, adjunto = true) {
  res.setHeader('Content-Type', a.tipoContenido);
  res.setHeader('Content-Disposition', `${adjunto ? 'attachment' : 'inline'}; filename="${a.nombre}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(a.contenido);
}

/** Residente: pedir la constancia de cualquiera de sus programas y descargar las emitidas. */
export function rutasMisConstancias(s: ConstanciasService): Router {
  const r = Router();
  r.get('/', async (req: Request, res: Response) => {
    res.json(await s.misConstancias(authDe(req).usuarioId));
  });
  r.post('/', async (req: Request, res: Response) => {
    const { inscripcionId } = emitirConstanciaDto.parse(req.body);
    res.status(201).json(await s.emitirPropia(authDe(req).usuarioId, inscripcionId, actorDe(req)));
  });
  r.get('/:id/pdf', async (req: Request, res: Response) => {
    enviar(res, await s.pdfPropio(authDe(req).usuarioId, idParamDto.parse(req.params).id));
  });
  return r;
}

/** Admin: emisión para cualquier residente e historial de todas las constancias. */
export function rutasGestionConstancias(s: ConstanciasService): Router {
  const r = Router();
  r.get('/', async (req: Request, res: Response) => {
    const { busqueda, pagina, porPagina } = listadoConstanciasDto.parse(req.query);
    res.json(await s.listado(busqueda || undefined, pagina, porPagina));
  });
  r.get('/inscripciones', async (req: Request, res: Response) => {
    res.json(await s.buscarInscripciones(busquedaInscripcionesDto.parse(req.query).busqueda));
  });
  r.post('/', async (req: Request, res: Response) => {
    const { inscripcionId } = emitirConstanciaDto.parse(req.body);
    res.status(201).json(await s.emitirDesdeAdmin(inscripcionId, actorDe(req)));
  });
  r.get('/:id/pdf', async (req: Request, res: Response) => {
    enviar(res, await s.pdfAdmin(idParamDto.parse(req.params).id));
  });
  return r;
}

/** Admin: datos de la constancia (jefe/a, firma, pie, formato de fecha y plantilla). */
export function rutasConfiguracion(s: ConstanciasService): Router {
  const r = Router();
  r.get('/', async (_req: Request, res: Response) => {
    res.json(await s.configuracion());
  });
  r.put('/', async (req: Request, res: Response) => {
    res.json(await s.guardarConfiguracion(configuracionDto.parse(req.body), actorDe(req)));
  });
  r.post('/vista-previa', async (req: Request, res: Response) => {
    enviar(res, await s.vistaPrevia(configuracionDto.parse(req.body)));
  });
  r.get('/firma', async (_req: Request, res: Response) => {
    enviar(res, await s.firma(), false);
  });
  r.put('/firma', async (req: Request, res: Response) => {
    res.json(await s.guardarFirma(firmaDto.parse(req.body).imagen, actorDe(req)));
  });
  return r;
}
