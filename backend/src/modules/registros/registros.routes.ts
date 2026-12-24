import { Router, type Request, type Response } from 'express';
import { actorDe } from '../../shared/http/actor';
import { idParamDto } from '../../shared/http/dto-comunes';
import { authDe } from '../../shared/middlewares/autenticacion';
import type { ListadosService } from './listados.service';
import type { PlantillasService } from './plantillas.service';
import {
  duplicarDto,
  estadoQueryDto,
  impresionDto,
  listadoDto,
  listarPropiosDto,
  plantillaDto,
  programasPlantillaDto,
  registroDto,
  validarVariosDto,
} from './registros.dto';
import type { RegistrosService } from './registros.service';
import type { ValidacionService } from './validacion.service';

function enviarArchivo(res: Response, a: { contenido: Buffer; tipoContenido: string; nombre: string }) {
  res.setHeader('Content-Type', a.tipoContenido);
  res.setHeader('Content-Disposition', `attachment; filename="${a.nombre}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(a.contenido);
}

// ------------------------------------------------------------------ Residente

export class RegistrosController {
  constructor(private readonly servicio: RegistrosService) {}

  formulario = async (req: Request, res: Response) => {
    const { inscripcionId } = listarPropiosDto.parse(req.query);
    res.json(await this.servicio.formulario(authDe(req).usuarioId, inscripcionId));
  };

  listar = async (req: Request, res: Response) => {
    res.json(await this.servicio.listar(authDe(req).usuarioId, listarPropiosDto.parse(req.query)));
  };

  detalle = async (req: Request, res: Response) => {
    res.json(await this.servicio.detalle(authDe(req).usuarioId, idParamDto.parse(req.params).id));
  };

  pdf = async (req: Request, res: Response) => {
    enviarArchivo(res, await this.servicio.pdfPropio(authDe(req).usuarioId, idParamDto.parse(req.params).id));
  };

  crear = async (req: Request, res: Response) => {
    res
      .status(201)
      .json(await this.servicio.crear(authDe(req).usuarioId, registroDto.parse(req.body), actorDe(req)));
  };

  actualizar = async (req: Request, res: Response) => {
    const { id } = idParamDto.parse(req.params);
    res.json(
      await this.servicio.actualizar(authDe(req).usuarioId, id, registroDto.parse(req.body), actorDe(req)),
    );
  };
}

/** Registro de procedimientos del residente (solo lo propio). */
export function rutasRegistros(c: RegistrosController): Router {
  const router = Router();
  router.get('/formulario', c.formulario);
  router.get('/', c.listar);
  router.post('/', c.crear);
  router.get('/:id', c.detalle);
  router.get('/:id/pdf', c.pdf);
  router.put('/:id', c.actualizar);
  return router;
}

// ------------------------------------------------------------------ Docente

export class ValidacionController {
  constructor(private readonly servicio: ValidacionService) {}

  residentes = async (req: Request, res: Response) => {
    res.json(await this.servicio.residentes(authDe(req).usuarioId));
  };

  registrosDeResidente = async (req: Request, res: Response) => {
    const { id } = idParamDto.parse(req.params);
    const { estado } = estadoQueryDto.parse(req.query);
    res.json(await this.servicio.registrosDeResidente(authDe(req).usuarioId, id, estado));
  };

  detalle = async (req: Request, res: Response) => {
    res.json(
      await this.servicio.detalle(authDe(req).usuarioId, idParamDto.parse(req.params).id, actorDe(req)),
    );
  };

  validar = async (req: Request, res: Response) => {
    const { ids } = validarVariosDto.parse(req.body);
    res.json(await this.servicio.validar(authDe(req).usuarioId, ids, actorDe(req)));
  };
}

/** Bandeja de validación del docente (solo registros de sus programas). */
export function rutasValidacion(c: ValidacionController): Router {
  const router = Router();
  router.get('/residentes', c.residentes);
  router.get('/residentes/:id/registros', c.registrosDeResidente);
  router.get('/registros/:id', c.detalle);
  router.post('/registros/validar', c.validar);
  return router;
}

// ------------------------------------------------------------------ Admin: plantillas

export class PlantillasController {
  constructor(private readonly servicio: PlantillasService) {}

  listar = async (_req: Request, res: Response) => {
    res.json(await this.servicio.listar());
  };

  detalle = async (req: Request, res: Response) => {
    res.json(await this.servicio.detalle(idParamDto.parse(req.params).id));
  };

  crear = async (req: Request, res: Response) => {
    res.status(201).json(await this.servicio.crear(plantillaDto.parse(req.body), actorDe(req)));
  };

  guardar = async (req: Request, res: Response) => {
    const { id } = idParamDto.parse(req.params);
    res.json(await this.servicio.guardar(id, plantillaDto.parse(req.body), actorDe(req)));
  };

  duplicar = async (req: Request, res: Response) => {
    const { id } = idParamDto.parse(req.params);
    res.status(201).json(await this.servicio.duplicar(id, duplicarDto.parse(req.body).nombre, actorDe(req)));
  };

  asignarProgramas = async (req: Request, res: Response) => {
    const { id } = idParamDto.parse(req.params);
    const { programaIds } = programasPlantillaDto.parse(req.body);
    res.json(await this.servicio.asignarProgramas(id, programaIds, actorDe(req)));
  };
}

export function rutasPlantillas(c: PlantillasController): Router {
  const router = Router();
  router.get('/', c.listar);
  router.post('/', c.crear);
  router.get('/:id', c.detalle);
  router.put('/:id', c.guardar);
  router.post('/:id/duplicar', c.duplicar);
  router.put('/:id/programas', c.asignarProgramas);
  return router;
}

// ------------------------------------------------------------------ Admin: listados e impresión

export class ListadosController {
  constructor(private readonly servicio: ListadosService) {}

  listar = async (req: Request, res: Response) => {
    res.json(await this.servicio.listar(listadoDto.parse(req.query)));
  };

  exportar = async (req: Request, res: Response) => {
    enviarArchivo(res, await this.servicio.exportar(impresionDto.parse(req.query), actorDe(req)));
  };

  detalle = async (req: Request, res: Response) => {
    res.json(await this.servicio.detalle(idParamDto.parse(req.params).id, actorDe(req)));
  };

  pdf = async (req: Request, res: Response) => {
    enviarArchivo(res, await this.servicio.pdfIndividual(idParamDto.parse(req.params).id, actorDe(req)));
  };
}

export function rutasListados(c: ListadosController): Router {
  const router = Router();
  router.get('/', c.listar);
  router.get('/exportar', c.exportar);
  router.get('/:id', c.detalle);
  router.get('/:id/pdf', c.pdf);
  return router;
}
