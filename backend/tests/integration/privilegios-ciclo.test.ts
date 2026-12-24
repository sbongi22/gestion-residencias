import { execSync } from 'node:child_process';
import { join } from 'node:path';
import request from 'supertest';
import {
  crearAppDePrueba,
  darPerfilDocenteAlJefe,
  DNI,
  login,
  prisma,
  quitarPerfilDocenteAlJefe,
} from './ayudantes';
import { urlBaseDeTest } from './url-base-test';

const { app, bus, ciclo } = crearAppDePrueba();
const t: Record<string, string> = {};

beforeAll(async () => {
  await darPerfilDocenteAlJefe();
  for (const clave of [
    'admin',
    'sosa',
    'varela',
    'aguirre',
    'herrera',
    'fernandez',
    'castro',
    'dominguez',
  ] as const) {
    t[clave] = await login(app, DNI[clave]);
  }
});
// Este archivo inicia un ciclo lectivo nuevo: al terminar deja la base como la dejó el seed
afterAll(async () => {
  await bus.esperarPendientes();
  await quitarPerfilDocenteAlJefe();
  execSync('npx tsx prisma/seed.ts', {
    cwd: join(__dirname, '..', '..'),
    env: { ...process.env, DATABASE_URL: urlBaseDeTest() },
    stdio: 'ignore',
  });
  await prisma.$disconnect();
});

const get = (url: string, token: string) => request(app).get(url).set('Authorization', token);
const post = (url: string, token: string, body: object = {}) =>
  request(app).post(url).set('Authorization', token).send(body);
const put = (url: string, token: string, body: object) =>
  request(app).put(url).set('Authorization', token).send(body);

const matrizDe = async (programa: string) =>
  prisma.matrizPrivilegios.findFirstOrThrow({
    where: { programa: { nombre: programa, tipo: 'RESIDENCIA_BASICA' } },
    orderBy: { version: 'desc' },
  });

describe('Privilegios — residente', () => {
  it('ve su ficha vigente y la firma con el checkbox obligatorio (una sola vez)', async () => {
    const mia = await get('/api/mis-privilegios', t.herrera);
    expect(mia.status).toBe(200);
    const f = mia.body.vigente;
    expect(f).toMatchObject({
      estado: 'PENDIENTE_FIRMA',
      anio: 'R2',
      puedeFirmar: true,
      programa: 'Clínica Médica',
    });
    expect(f.secciones.length).toBeGreaterThan(0);
    expect(mia.body.escala.titulo).toBe('FICHA DE PRIVILEGIOS DEL PROFESIONAL EN FORMACIÓN');

    expect(
      (await post(`/api/mis-privilegios/fichas/${f.id}/firma`, t.herrera, { acepto: false })).status,
    ).toBe(400);
    expect(
      (await post(`/api/mis-privilegios/fichas/${f.id}/firma`, t.dominguez, { acepto: true })).status,
    ).toBe(404);
    // El PDF se descarga recién después de firmar
    expect((await get(`/api/mis-privilegios/fichas/${f.id}/pdf`, t.herrera)).status).toBe(422);
    const firma = await post(`/api/mis-privilegios/fichas/${f.id}/firma`, t.herrera, {
      acepto: true,
      comentario: 'De acuerdo',
    });
    expect(firma.status).toBe(200);
    expect(firma.body).toMatchObject({
      estado: 'FIRMADA',
      comentarioResidente: 'De acuerdo',
      puedeFirmar: false,
    });
    expect(firma.body.fechaFirma).toBeTruthy();
    expect(
      (await post(`/api/mis-privilegios/fichas/${f.id}/firma`, t.herrera, { acepto: true })).status,
    ).toBe(422);

    const pdf = await get(`/api/mis-privilegios/fichas/${f.id}/pdf`, t.herrera).buffer(true);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    await bus.esperarPendientes();
    expect(
      await prisma.auditoria.count({ where: { accion: 'FICHA_FIRMADA', entidadId: String(f.id) } }),
    ).toBe(1);
  });
});

describe('Privilegios — docente y Docencia', () => {
  it('el docente valida la matriz de su programa y se generan las fichas; no edita ni valida ajenas', async () => {
    const panel = await get('/api/privilegios-docente', t.varela);
    expect(panel.body.puedeValidar).toBe(true);
    const oftalmo = panel.body.matrices.find(
      (m: { programa: { nombre: string } }) => m.programa.nombre === 'Oftalmología',
    );
    expect(oftalmo.matriz).toMatchObject({ estado: 'BORRADOR', version: 1 });

    expect((await get(`/api/privilegios-docente/matrices/${oftalmo.matriz.id}`, t.sosa)).status).toBe(404);
    expect(
      (await put(`/api/gestion-privilegios/matrices/${oftalmo.matriz.id}`, t.varela, { secciones: [] }))
        .status,
    ).toBe(403);

    const clinica = await matrizDe('Clínica Médica');
    expect((await post(`/api/privilegios-docente/matrices/${clinica.id}/validacion`, t.aguirre)).status).toBe(
      403,
    ); // JR

    const ok = await post(`/api/privilegios-docente/matrices/${oftalmo.matriz.id}/validacion`, t.varela);
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ fichasGeneradas: 1 });
    expect(
      (await post(`/api/privilegios-docente/matrices/${oftalmo.matriz.id}/validacion`, t.varela)).status,
    ).toBe(422);

    const fernandez = await get('/api/mis-privilegios', t.fernandez);
    expect(fernandez.body.vigente).toMatchObject({ estado: 'PENDIENTE_FIRMA', anio: 'R2', version: 1 });
  });

  it('Docencia corrige con una versión nueva: la firma se conserva y se marcan los cambios', async () => {
    const fernandez = (await get('/api/mis-privilegios', t.fernandez)).body.vigente;
    await post(`/api/mis-privilegios/fichas/${fernandez.id}/firma`, t.fernandez, { acepto: true });

    const v1 = await matrizDe('Oftalmología');
    expect((await put(`/api/gestion-privilegios/matrices/${v1.id}`, t.admin, { secciones: [] })).status).toBe(
      422,
    );
    const nueva = await post(`/api/gestion-privilegios/matrices/${v1.id}/nueva-version`, t.admin);
    expect(nueva.status).toBe(201);
    expect((await post(`/api/gestion-privilegios/matrices/${v1.id}/nueva-version`, t.admin)).status).toBe(
      409,
    );

    const editor = (await get(`/api/gestion-privilegios/matrices/${nueva.body.id}`, t.admin)).body;
    expect(editor).toMatchObject({
      estado: 'BORRADOR',
      version: 2,
      editable: true,
      anios: ['1', '2', '3', '4'],
    });
    const secciones = editor.secciones;

    const mala = structuredClone(secciones);
    mala[0].privilegios[0].niveles['2'] = '5';
    const rechazo = await put(`/api/gestion-privilegios/matrices/${nueva.body.id}`, t.admin, {
      secciones: mala,
    });
    expect(rechazo.status).toBe(422);
    expect(rechazo.body.error.mensaje).toContain('"5" no es un nivel válido');

    const original = secciones[0].privilegios[0].niveles['2'];
    secciones[0].privilegios[0].niveles['2'] = original === '4' ? '3' : '4';
    secciones[0].privilegios.push({
      texto: 'Privilegio agregado en la prueba',
      subgrupo: null,
      niveles: { '2': '2' },
    });
    expect(
      (await put(`/api/gestion-privilegios/matrices/${nueva.body.id}`, t.admin, { secciones })).status,
    ).toBe(200);

    const valida = await post(`/api/privilegios-docente/matrices/${nueva.body.id}/validacion`, t.varela);
    expect(valida.body).toEqual({ fichasGeneradas: 1 });

    const despues = (await get('/api/mis-privilegios', t.fernandez)).body;
    expect(despues.vigente).toMatchObject({
      version: 2,
      estado: 'FIRMADA',
      conservaFirmaAnterior: true,
      puedeFirmar: false,
    });
    const items = despues.vigente.secciones.flatMap(
      (s: { items: { texto: string; modificado: boolean }[] }) => s.items,
    );
    expect(items.filter((i: { modificado: boolean }) => i.modificado)).toHaveLength(2);
    expect(despues.historial).toEqual([expect.objectContaining({ version: 1, estado: 'REEMPLAZADA' })]);

    expect(
      (await get(`/api/gestion-privilegios/matrices/${nueva.body.id}/pdf`, t.admin)).headers['content-type'],
    ).toBe('application/pdf');
    expect((await get(`/api/gestion-privilegios/fichas/${despues.vigente.id}/pdf`, t.admin)).status).toBe(
      200,
    );
  });

  it('panel de Docencia: estado por programa, fichas y programas sin matriz', async () => {
    const panel = (await get('/api/gestion-privilegios', t.admin)).body;
    const fila = (nombre: string) =>
      panel.programas.find((p: { programa: { nombre: string } }) => p.programa.nombre === nombre);
    expect(fila('Clínica Médica')).toMatchObject({ matriz: { estado: 'VALIDADA' }, fichasFirmadas: 4 }); // Domínguez, Aguirre, Benítez (R1 en Clínica) y Herrera
    const sinMatriz = panel.programas.find((p: { matriz: unknown; programa: { tipo: string } }) => !p.matriz);
    expect(sinMatriz).toBeTruthy();
    const alta = await post(`/api/gestion-privilegios/programas/${sinMatriz.programa.id}/matriz`, t.admin);
    expect(alta.status).toBe(201);
    expect(
      (await post(`/api/gestion-privilegios/programas/${sinMatriz.programa.id}/matriz`, t.admin)).status,
    ).toBe(409);
    const fichas = await get(
      `/api/gestion-privilegios/fichas?programaId=${fila('Clínica Médica').programa.id}`,
      t.admin,
    );
    expect(fichas.body.fichas.length).toBeGreaterThanOrEqual(4);
    expect((await get('/api/gestion-privilegios', t.sosa)).status).toBe(403);
  });
});

describe('Egresos y ciclo lectivo', () => {
  it('egreso de varios: lista de activos y egreso con la misma fecha (todo o nada)', async () => {
    const lista = await get('/api/inscripciones/egresos', t.admin);
    expect(lista.status).toBe(200);
    const aguirre = lista.body.find(
      (i: { residente: { numeroDocumento: string } }) => i.residente.numeroDocumento === DNI.aguirre,
    );
    expect(aguirre.anioActual).toBe('JR');
    const egresada = await prisma.inscripcion.findFirstOrThrow({ where: { estado: 'EGRESADO' } });
    expect(
      (
        await post('/api/inscripciones/egresos', t.admin, {
          inscripcionIds: [aguirre.id, egresada.id],
          fechaFinReal: '2026-11-20',
        })
      ).status,
    ).toBe(422);
    expect((await prisma.inscripcion.findUniqueOrThrow({ where: { id: aguirre.id } })).estado).toBe('ACTIVA');
  });

  it('ciclo automático: Docencia carga las fechas del próximo y ese día todos pasan de año', async () => {
    const ciclos = (await get('/api/ciclos', t.admin)).body;
    expect(ciclos.activo.nombre).toBe('2026-2027');
    expect(ciclos.proximo).toMatchObject({ nombre: '2027-2028', fechaInicio: '2027-09-01T00:00:00.000Z' });

    const datos = { nombre: '2027-2028', fechaInicio: '2027-08-01', fechaFin: '2028-07-31' };
    expect((await put('/api/ciclos/proximo', t.admin, { ...datos, fechaInicio: '2026-08-01' })).status).toBe(
      422,
    );
    expect((await put('/api/ciclos/proximo', t.admin, { ...datos, nombre: '2025-2026' })).status).toBe(409);
    // El MSAL adelanta un mes el inicio: el ciclo actual termina el día anterior
    const ok = await put('/api/ciclos/proximo', t.admin, datos);
    expect(ok.status).toBe(200);
    expect(ok.body.activo.fechaFin).toBe('2027-07-31T00:00:00.000Z');
    expect(ok.body.proximo.fechaInicio).toBe('2027-08-01T00:00:00.000Z');

    // Domínguez (R4) marcada como próximo JR
    const dominguez = await prisma.inscripcion.findFirstOrThrow({
      where: { residente: { numeroDocumento: DNI.dominguez }, estado: 'ACTIVA' },
    });
    await prisma.inscripcion.update({ where: { id: dominguez.id }, data: { anioActual: '4' } });
    const herrera = await prisma.inscripcion.findFirstOrThrow({
      where: { residente: { numeroDocumento: DNI.herrera }, estado: 'ACTIVA' },
    });
    expect(
      (await put(`/api/inscripciones/${herrera.id}/proximo-jr`, t.admin, { proximoJR: true })).status,
    ).toBe(422);
    expect(
      (await put(`/api/inscripciones/${dominguez.id}/proximo-jr`, t.admin, { proximoJR: true })).body
        .proximoJR,
    ).toBe(true);

    // Todavía no es la fecha: no pasa nada
    expect(await ciclo.aplicarSiCorresponde()).toBeNull();

    // Llega la fecha (se simula moviendo el inicio a hoy)
    await prisma.cicloLectivo.updateMany({
      where: { nombre: '2027-2028' },
      data: { fechaInicio: new Date('2026-11-01T00:00:00Z') },
    });
    const nuevo = await ciclo.aplicarSiCorresponde();
    expect(nuevo?.nombre).toBe('2027-2028');
    expect(await ciclo.aplicarSiCorresponde()).toBeNull();

    const despues = (await get('/api/ciclos', t.admin)).body;
    expect(despues.activo.nombre).toBe('2027-2028');
    expect(despues.proximo).toBeNull();
    expect(despues.sugerencia.nombre).toBe('2028-2029');
    expect(despues.historial.map((c: { nombre: string }) => c.nombre)).toContain('2026-2027');

    const castro = await prisma.inscripcion.findFirstOrThrow({
      where: { residente: { numeroDocumento: DNI.castro }, estado: 'ACTIVA' },
    });
    expect(castro.anioActual).toBe('3');
    expect((await prisma.inscripcion.findUniqueOrThrow({ where: { id: herrera.id } })).anioActual).toBe('3');
    const jr = await prisma.inscripcion.findUniqueOrThrow({ where: { id: dominguez.id } });
    expect(jr).toMatchObject({ anioActual: 'JR', proximoJR: false });
    expect(jr.fechaFinPrevista.toISOString().slice(0, 10)).toBe('2029-08-31');
    expect(await prisma.usuarioRol.count({ where: { usuarioId: jr.residenteId, rol: 'DOCENTE' } })).toBe(1);
    expect(
      await prisma.programaDocente.count({ where: { docenteId: jr.residenteId, programaId: jr.programaId } }),
    ).toBe(1);
    const aguirre = await prisma.inscripcion.findFirstOrThrow({
      where: { residente: { numeroDocumento: DNI.aguirre }, estado: 'ACTIVA' },
    });
    expect(aguirre.anioActual).toBe('JR');

    // Fichas del ciclo nuevo con la matriz validada (sin volver a validarla): Castro como R3
    const fichaCastro = (await get('/api/mis-privilegios', t.castro)).body.vigente;
    expect(fichaCastro).toMatchObject({
      anio: 'R3',
      estado: 'PENDIENTE_FIRMA',
      ciclo: { nombre: '2027-2028' },
    });

    await bus.esperarPendientes();
    expect(await prisma.auditoria.count({ where: { accion: 'CICLO_INICIADO' } })).toBe(1);
  });
});
