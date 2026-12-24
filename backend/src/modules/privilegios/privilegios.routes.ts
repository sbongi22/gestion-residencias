import { Router, type Request, type Response } from 'express';
import { actorDe } from '../../shared/http/actor';
import { idParamDto } from '../../shared/http/dto-comunes';
import { authDe } from '../../shared/middlewares/autenticacion';
import type { Archivo } from './pdf-privilegios';
import {
  cicloQueryDto,
  fichasProgramaDto,
  firmaFichaDto,
  inscripcionQueryDto,
  matrizDto,
} from './privilegios.dto';
import type { PrivilegiosService } from './privilegios.service';

function enviar(res: Response, a: Archivo) {
  res.setHeader('Content-Type', a.tipoContenido);
  res.setHeader('Content-Disposition', `attachment; filename="${a.nombre}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(a.contenido);
}

/** Residente: su ficha vigente, el historial de versiones y la firma de conformidad. */
export function rutasMisPrivilegios(s: PrivilegiosService): Router {
  const r = Router();
  r.get('/', async (req: Request, res: Response) => {
    res.json(
      await s.misPrivilegios(authDe(req).usuarioId, inscripcionQueryDto.parse(req.query).inscripcionId),
    );
  });
  r.get('/fichas/:id', async (req: Request, res: Response) => {
    res.json(await s.miFicha(authDe(req).usuarioId, idParamDto.parse(req.params).id));
  });
  r.post('/fichas/:id/firma', async (req: Request, res: Response) => {
    const { id } = idParamDto.parse(req.params);
    const { comentario } = firmaFichaDto.parse(req.body);
    res.json(await s.firmar(authDe(req).usuarioId, id, comentario, actorDe(req)));
  });
  r.get('/fichas/:id/pdf', async (req: Request, res: Response) => {
    enviar(res, await s.pdfPropio(authDe(req).usuarioId, idParamDto.parse(req.params).id));
  });
  return r;
}

/** Docente: valida la matriz de sus programas y ve el estado de las fichas (no las modifica). */
export function rutasPrivilegiosDocente(s: PrivilegiosService): Router {
  const r = Router();
  r.get('/', async (req: Request, res: Response) => {
    res.json(await s.panelDocente(authDe(req).usuarioId));
  });
  r.get('/matrices/:id', async (req: Request, res: Response) => {
    res.json(await s.matrizDocente(authDe(req).usuarioId, idParamDto.parse(req.params).id));
  });
  r.post('/matrices/:id/validacion', async (req: Request, res: Response) => {
    res.json(await s.validar(authDe(req).usuarioId, idParamDto.parse(req.params).id, actorDe(req)));
  });
  return r;
}

/** Admin: matrices de todos los programas (editor y versiones), fichas e impresión. */
export function rutasGestionPrivilegios(s: PrivilegiosService): Router {
  const r = Router();
  r.get('/', async (req: Request, res: Response) => {
    res.json(await s.panelAdmin(cicloQueryDto.parse(req.query).cicloId));
  });
  r.post('/programas/:id/matriz', async (req: Request, res: Response) => {
    res.status(201).json(await s.crearMatriz(idParamDto.parse(req.params).id, actorDe(req)));
  });
  r.get('/matrices/:id', async (req: Request, res: Response) => {
    res.json(await s.matrizAdmin(idParamDto.parse(req.params).id));
  });
  r.put('/matrices/:id', async (req: Request, res: Response) => {
    res.json(await s.guardarMatriz(idParamDto.parse(req.params).id, matrizDto.parse(req.body), actorDe(req)));
  });
  r.post('/matrices/:id/nueva-version', async (req: Request, res: Response) => {
    res.status(201).json(await s.nuevaVersion(idParamDto.parse(req.params).id, actorDe(req)));
  });
  r.get('/matrices/:id/pdf', async (req: Request, res: Response) => {
    enviar(res, await s.pdfMatriz(idParamDto.parse(req.params).id));
  });
  r.get('/fichas', async (req: Request, res: Response) => {
    const { programaId, cicloId, estado } = fichasProgramaDto.parse(req.query);
    res.json(await s.fichasDelPrograma(programaId, cicloId, estado));
  });
  r.get('/fichas/pdf', async (req: Request, res: Response) => {
    const { programaId, cicloId, estado } = fichasProgramaDto.parse(req.query);
    enviar(res, await s.pdfFichasDelPrograma(programaId, cicloId, estado));
  });
  r.get('/fichas/:id', async (req: Request, res: Response) => {
    res.json(await s.fichaAdmin(idParamDto.parse(req.params).id));
  });
  r.get('/fichas/:id/pdf', async (req: Request, res: Response) => {
    enviar(res, await s.pdfFicha(idParamDto.parse(req.params).id));
  });
  return r;
}
