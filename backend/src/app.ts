import { existsSync } from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type Express } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { documentoOpenApi } from './config/openapi';
import type { PrismaClient } from './generated/prisma/client';
import { PrismaAuditoriaRepository } from './modules/auditoria/auditoria.repository';
import { versionDelSistema } from './config/rutas';
import { rutasAuditoria } from './modules/auditoria/auditoria.routes';
import { AuditoriaService } from './modules/auditoria/auditoria.service';
import { suscribirAuditoria } from './modules/auditoria/auditoria.suscriptor';
import { PrismaTableroRepository } from './modules/tablero/tablero.repository';
import { rutasTablero } from './modules/tablero/tablero.routes';
import { TableroService } from './modules/tablero/tablero.service';
import { AvisosController, rutasAvisos } from './modules/avisos/avisos.routes';
import { PrismaAvisosRepository } from './modules/avisos/avisos.repository';
import { AvisosService } from './modules/avisos/avisos.service';
import {
  AvisoActivacion,
  AvisoEvaluaciones,
  AvisoPrivilegios,
  avisosADocentes,
} from './modules/avisos/estrategias';
import { AuthController } from './modules/auth/auth.controller';
import { PrismaAuthRepository } from './modules/auth/auth.repository';
import { rutasAuth } from './modules/auth/auth.routes';
import { PrismaDemoRepository } from './modules/demo/demo.repository';
import { rutasDemo } from './modules/demo/demo.routes';
import { DemoService } from './modules/demo/demo.service';
import { AuthService } from './modules/auth/auth.service';
import { PrismaCorreoRepository } from './modules/correo/correo.repository';
import { CorreosController, rutasCorreos } from './modules/correo/correos.routes';
import { DemoMailSender } from './modules/correo/demo-mail-sender';
import type { MailSender } from './modules/correo/mail-sender';
import { SmtpMailSender, type ConfigSmtp } from './modules/correo/smtp-mail-sender';
import { ImportacionController, rutasImportacion } from './modules/importacion/importacion.routes';
import { PrismaImportacionRepository } from './modules/importacion/importacion.repository';
import { ImportacionService } from './modules/importacion/importacion.service';
import { InscripcionesController } from './modules/inscripciones/inscripciones.controller';
import { PrismaInscripcionesRepository } from './modules/inscripciones/inscripciones.repository';
import { rutasInscripciones } from './modules/inscripciones/inscripciones.routes';
import { InscripcionesService } from './modules/inscripciones/inscripciones.service';
import { PrismaMeRepository } from './modules/me/me.repository';
import { MeController, rutasMe } from './modules/me/me.routes';
import { MeService } from './modules/me/me.service';
import { ProgramasController } from './modules/programas/programas.controller';
import { PrismaProgramasRepository } from './modules/programas/programas.repository';
import { rutasProgramas } from './modules/programas/programas.routes';
import { ProgramasService } from './modules/programas/programas.service';
import { componerActividades } from './modules/actividades/actividades.composicion';
import { rutasCicloLectivo } from './modules/ciclo-lectivo/ciclo-lectivo.routes';
import { CicloLectivoService } from './modules/ciclo-lectivo/ciclo-lectivo.service';
import { componerConstancias } from './modules/constancias/constancias.composicion';
import { componerPrivilegios } from './modules/privilegios/privilegios.composicion';
import { componerEvaluaciones } from './modules/evaluaciones/evaluaciones.composicion';
import { componerRegistros } from './modules/registros/registros.composicion';
import { ReferenciasRepository } from './modules/referencias/referencias.repository';
import { ReferenciasController, rutasReferencias } from './modules/referencias/referencias.routes';
import { SaludController } from './modules/salud/salud.controller';
import { PrismaSaludRepository } from './modules/salud/salud.repository';
import { rutasSalud } from './modules/salud/salud.routes';
import { SaludService } from './modules/salud/salud.service';
import { UsuariosController } from './modules/usuarios/usuarios.controller';
import { PrismaUsuariosRepository } from './modules/usuarios/usuarios.repository';
import { rutasUsuarios } from './modules/usuarios/usuarios.routes';
import { UsuariosService } from './modules/usuarios/usuarios.service';
import { ServicioJwt } from './shared/auth/seguridad';
import { BusEventos } from './shared/events/bus-eventos';
import { autenticar, requiereRol } from './shared/middlewares/autenticacion';
import { manejoErrores, rutaNoEncontrada } from './shared/middlewares/manejo-errores';

const OPCIONES_CORS = {
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Rol-Activo'],
  exposedHeaders: ['Content-Disposition'], // nombre del PDF/CSV descargado
};

export interface OpcionesApp {
  prisma: PrismaClient;
  corsOrigenes: string[];
  jwtSecreto: string;
  jwtExpiraEn?: string;
  urlFrontend?: string;
  mailTransporte?: 'DEMO' | 'SMTP';
  smtp?: ConfigSmtp;
  /** Intentos de login/recuperación permitidos por IP cada 15 minutos. */
  limiteIntentos?: number;
  mostrarCorreosEnConsola?: boolean;
  version?: string;
  /** Demo pública: habilita /api/demo (ingreso sin contraseña con las personas del seed). */
  demoPublica?: boolean;
  /** Carpeta del build de Angular: si existe, el mismo servidor sirve el frontend. */
  carpetaFrontend?: string;
  /** Detrás de un proxy (Render, etc.): usa la IP real del visitante para el límite de intentos. */
  confiarEnProxy?: boolean;
}

export interface Aplicacion {
  app: Express;
  /** Bus de eventos de la app (los tests lo usan para esperar a los suscriptores). */
  bus: BusEventos;
  /** Cambio automático de ciclo lectivo (el servidor lo corre al arrancar y cada hora). */
  ciclo: CicloLectivoService;
}

/**
 * Raíz de composición: crea repositorios, services y controllers (inyección por constructor)
 * y arma la aplicación Express sin levantar el servidor, para poder usarla en tests.
 */
export function crearApp(o: OpcionesApp): Aplicacion {
  const { prisma } = o;
  const bus = new BusEventos();
  const auditoria = new PrismaAuditoriaRepository(prisma);
  suscribirAuditoria(bus, auditoria);

  const correos = new PrismaCorreoRepository(prisma);
  const mail: MailSender =
    o.mailTransporte === 'SMTP' && o.smtp
      ? new SmtpMailSender(o.smtp, correos)
      : new DemoMailSender(correos, o.mostrarCorreosEnConsola ?? true);

  const jwt = new ServicioJwt(o.jwtSecreto, o.jwtExpiraEn ?? '8h');
  const authRepo = new PrismaAuthRepository(prisma);
  const auth = new AuthService(authRepo, jwt, mail, bus, o.urlFrontend ?? 'http://localhost:4200');

  const salud = new SaludController(
    new SaludService(new PrismaSaludRepository(prisma), o.version ?? versionDelSistema()),
  );
  const me = new MeController(new MeService(new PrismaMeRepository(prisma)));
  const inscripcionesService = new InscripcionesService(new PrismaInscripcionesRepository(prisma), bus);
  const inscripciones = new InscripcionesController(inscripcionesService);
  const usuarios = new UsuariosController(
    new UsuariosService(new PrismaUsuariosRepository(prisma), auth, inscripcionesService, bus),
  );
  const programas = new ProgramasController(new ProgramasService(new PrismaProgramasRepository(prisma), bus));
  const referencias = new ReferenciasController(new ReferenciasRepository(prisma));
  const urlFrontend = (o.urlFrontend ?? 'http://localhost:4200').replace(/\/$/, '');
  const tablero = new TableroService(new PrismaTableroRepository(prisma));
  const avisos = componerAvisos(prisma, bus, auth, mail, urlFrontend, tablero);
  const registros = componerRegistros(prisma, bus);
  const evaluaciones = componerEvaluaciones(prisma, bus, mail, urlFrontend);
  const importacion = new ImportacionController(
    new ImportacionService(new PrismaImportacionRepository(prisma), bus),
  );

  const limitador = crearLimitador(o.limiteIntentos ?? 20);
  const conSesion = autenticar(jwt, authRepo);
  const soloAdmin = requiereRol('ADMIN');

  const app = crearExpress(o.corsOrigenes, o.confiarEnProxy ?? false);

  const api = express.Router();
  // Públicas
  api.use('/salud', rutasSalud(salud));
  api.use('/auth', rutasAuth(new AuthController(auth), limitador));
  if (o.demoPublica) {
    const demo = new DemoService(new PrismaDemoRepository(prisma), jwt, bus);
    api.use('/demo', rutasDemo(demo, crearLimitador(o.limiteIntentos ? o.limiteIntentos * 5 : 100)));
  }
  api.get('/docs.json', (_req, res) => {
    res.json(documentoOpenApi);
  });
  api.use(
    '/docs',
    swaggerUi.serve,
    swaggerUi.setup(documentoOpenApi, { customSiteTitle: 'API Residencias' }),
  );
  // Con sesión
  api.use('/me', conSesion, rutasMe(me));
  api.use('/referencias', conSesion, rutasReferencias(referencias));
  api.use('/usuarios/importacion', conSesion, soloAdmin, rutasImportacion(importacion));
  api.use('/usuarios', conSesion, soloAdmin, rutasUsuarios(usuarios));
  api.use('/programas', conSesion, soloAdmin, rutasProgramas(programas));
  api.use('/inscripciones', conSesion, soloAdmin, rutasInscripciones(inscripciones));
  api.use('/avisos', conSesion, soloAdmin, rutasAvisos(avisos));
  api.use('/evaluar', conSesion, requiereRol('DOCENTE'), evaluaciones.docente);
  api.use('/mis-evaluaciones', conSesion, requiereRol('RESIDENTE'), evaluaciones.residente);
  api.use('/turnos', conSesion, soloAdmin, evaluaciones.turnos);
  api.use('/listados/evaluaciones', conSesion, soloAdmin, evaluaciones.gestion);
  api.use('/registros', conSesion, requiereRol('RESIDENTE'), registros.residente);
  api.use('/validacion', conSesion, requiereRol('DOCENTE'), registros.validacion);
  api.use('/plantillas-registro', conSesion, soloAdmin, registros.plantillas);
  api.use('/listados/registros', conSesion, soloAdmin, registros.listados);
  montarActividadesYConstancias(api, prisma, bus, conSesion);
  const ciclo = montarPrivilegiosYCiclo(api, prisma, bus, conSesion);
  api.use('/correos', conSesion, soloAdmin, rutasCorreos(new CorreosController(correos)));
  montarSeguimiento(api, tablero, auditoria, conSesion);
  api.use(rutaNoEncontrada);

  app.use('/api', api);
  if (o.carpetaFrontend) servirFrontend(app, o.carpetaFrontend);
  app.use(manejoErrores);

  return { app, bus, ciclo };
}

/** Express con cabeceras de seguridad, CORS y JSON (la importación CSV y la firma viajan como texto). */
function crearExpress(corsOrigenes: string[], confiarEnProxy: boolean): Express {
  const app = express();
  app.disable('x-powered-by');
  if (confiarEnProxy) app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: corsOrigenes, ...OPCIONES_CORS }));
  app.use(express.json({ limit: '3mb' }));
  return app;
}

/** Actividades académicas, constancias y configuración institucional (Fase 4). */
function montarActividadesYConstancias(
  api: express.Router,
  prisma: PrismaClient,
  bus: BusEventos,
  conSesion: express.RequestHandler,
) {
  const actividades = componerActividades(prisma, bus);
  const constancias = componerConstancias(prisma, bus);
  const soloAdmin = requiereRol('ADMIN');
  const soloResidente = requiereRol('RESIDENTE');
  api.use('/actividades', conSesion, soloResidente, actividades.residente);
  api.use('/listados/actividades', conSesion, soloAdmin, actividades.listado);
  api.use('/catalogos-actividades', conSesion, soloAdmin, actividades.catalogos);
  api.use('/constancias', conSesion, soloResidente, constancias.residente);
  api.use('/gestion-constancias', conSesion, soloAdmin, constancias.gestion);
  api.use('/configuracion', conSesion, soloAdmin, constancias.configuracion);
}

/** Privilegios y ciclo lectivo (Fase 5). */
function montarPrivilegiosYCiclo(
  api: express.Router,
  prisma: PrismaClient,
  bus: BusEventos,
  conSesion: express.RequestHandler,
) {
  const privilegios = componerPrivilegios(prisma, bus);
  const soloAdmin = requiereRol('ADMIN');
  api.use('/mis-privilegios', conSesion, requiereRol('RESIDENTE'), privilegios.residente);
  api.use('/privilegios-docente', conSesion, requiereRol('DOCENTE'), privilegios.docente);
  api.use('/gestion-privilegios', conSesion, soloAdmin, privilegios.gestion);
  const ciclo = new CicloLectivoService(prisma, bus, (c) => privilegios.servicio.generarFichasDelCiclo(c));
  api.use('/ciclos', conSesion, soloAdmin, rutasCicloLectivo(ciclo));
  return ciclo;
}

/** Avisos a residentes y a docentes (lo pendiente de los docentes sale del tablero). */
function componerAvisos(
  prisma: PrismaClient,
  bus: BusEventos,
  auth: ConstructorParameters<typeof AvisoActivacion>[0],
  mail: MailSender,
  urlFrontend: string,
  tablero: TableroService,
) {
  return new AvisosController(
    new AvisosService(
      new PrismaAvisosRepository(prisma),
      [
        new AvisoActivacion(auth),
        new AvisoEvaluaciones(mail, urlFrontend),
        new AvisoPrivilegios(mail, urlFrontend),
        ...avisosADocentes({ pendientesDocentes: () => tablero.pendientesDocentes() }, mail, urlFrontend),
      ],
      bus,
    ),
  );
}

/** Tablero de seguimiento y consulta de auditoría (Fase 6). */
function montarSeguimiento(
  api: express.Router,
  tablero: TableroService,
  auditoria: PrismaAuditoriaRepository,
  conSesion: express.RequestHandler,
) {
  const soloAdmin = requiereRol('ADMIN');
  api.use('/tablero', conSesion, soloAdmin, rutasTablero(tablero));
  api.use('/auditoria', conSesion, soloAdmin, rutasAuditoria(new AuditoriaService(auditoria)));
}

/** Límite de intentos por IP cada 15 minutos (login y recuperación). */
function crearLimitador(limite: number) {
  return rateLimit({
    windowMs: 15 * 60_000,
    limit: limite,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      error: { codigo: 'DEMASIADOS_INTENTOS', mensaje: 'Demasiados intentos. Esperá unos minutos.' },
    },
  });
}

/** Sirve el build de Angular y devuelve index.html en las rutas del frontend (deep links). */
function servirFrontend(app: Express, carpeta: string): void {
  const index = path.join(carpeta, 'index.html');
  if (!existsSync(index)) return;
  app.use(express.static(carpeta, { index: false, maxAge: '1h' }));
  app.get(/^(?!\/api\/).*/, (_req, res) => {
    res.sendFile(index);
  });
}
