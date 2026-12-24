import { Router, type Request, type Response } from 'express';
import { actorDe } from '../../shared/http/actor';
import { idParamDto } from '../../shared/http/dto-comunes';
import { authDe } from '../../shared/middlewares/autenticacion';
import {
  actividadDto,
  catalogoParamDto,
  filtroActividadesDto,
  inscripcionQueryDto,
  listadoActividadesDto,
  tipoCatalogoDto,
} from './actividades.dto';
import type { ActividadesService, GestionActividadesService } from './actividades.service';

/** Residente: sus actividades académicas (del programa elegido en el encabezado). */
export function rutasActividades(s: ActividadesService): Router {
  const r = Router();
  r.get('/formulario', async (req: Request, res: Response) => {
    res.json(await s.formulario(authDe(req).usuarioId, inscripcionQueryDto.parse(req.query).inscripcionId));
  });
  r.get('/', async (req: Request, res: Response) => {
    res.json(await s.listar(authDe(req).usuarioId, inscripcionQueryDto.parse(req.query).inscripcionId));
  });
  r.get('/:id', async (req: Request, res: Response) => {
    res.json(await s.detalle(authDe(req).usuarioId, idParamDto.parse(req.params).id));
  });
  r.post('/', async (req: Request, res: Response) => {
    res.status(201).json(await s.crear(authDe(req).usuarioId, actividadDto.parse(req.body), actorDe(req)));
  });
  r.put('/:id', async (req: Request, res: Response) => {
    const { id } = idParamDto.parse(req.params);
    res.json(await s.actualizar(authDe(req).usuarioId, id, actividadDto.parse(req.body), actorDe(req)));
  });
  r.delete('/:id', async (req: Request, res: Response) => {
    await s.borrar(authDe(req).usuarioId, idParamDto.parse(req.params).id, actorDe(req));
    res.status(204).end();
  });
  return r;
}

/** Admin: listado de actividades de todos los residentes y exportación CSV. */
export function rutasListadoActividades(s: GestionActividadesService): Router {
  const r = Router();
  r.get('/', async (req: Request, res: Response) => {
    const { pagina, porPagina, ...filtro } = listadoActividadesDto.parse(req.query);
    res.json(await s.listado(filtro, pagina, porPagina));
  });
  r.get('/exportar', async (req: Request, res: Response) => {
    const a = await s.exportarCsv(filtroActividadesDto.parse(req.query));
    res.setHeader('Content-Type', a.tipoContenido);
    res.setHeader('Content-Disposition', `attachment; filename="${a.nombre}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(a.contenido);
  });
  return r;
}

/** Admin: catálogos de tipos de actividad y de asistencia. */
export function rutasCatalogosActividades(s: GestionActividadesService): Router {
  const r = Router();
  r.get('/', async (_req: Request, res: Response) => {
    res.json(await s.catalogos());
  });
  r.post('/:catalogo', async (req: Request, res: Response) => {
    const { catalogo } = catalogoParamDto.parse(req.params);
    res.status(201).json(await s.crearTipo(catalogo, tipoCatalogoDto.parse(req.body), actorDe(req)));
  });
  r.put('/:catalogo/:id', async (req: Request, res: Response) => {
    const { catalogo, id } = catalogoParamDto.required({ id: true }).parse(req.params);
    res.json(await s.actualizarTipo(catalogo, id, tipoCatalogoDto.parse(req.body), actorDe(req)));
  });
  return r;
}
