import request from 'supertest';
import { crearAppDePrueba, DNI, login, prisma } from './ayudantes';

const { app, bus } = crearAppDePrueba();
const t: Record<string, string> = {};

beforeAll(async () => {
  for (const clave of ['admin', 'sosa', 'dominguez', 'castro', 'ibarra'] as const) {
    t[clave] = await login(app, DNI[clave]);
  }
});
// Antes de cerrar la conexión, espera a los suscriptores (auditoría, fichas de privilegios)
afterAll(async () => {
  await bus.esperarPendientes();
  await prisma.$disconnect();
});

const get = (url: string, token: string) => request(app).get(url).set('Authorization', token);
const post = (url: string, token: string, body: object) =>
  request(app).post(url).set('Authorization', token).send(body);
const put = (url: string, token: string, body: object) =>
  request(app).put(url).set('Authorization', token).send(body);

const inscripcion = async (dni: string, estado: 'ACTIVA' | 'EGRESADO' = 'ACTIVA') =>
  (await prisma.inscripcion.findFirstOrThrow({ where: { residente: { numeroDocumento: dni }, estado } })).id;
const tipoActividad = async (nombre: string) =>
  (await prisma.tipoActividad.findUniqueOrThrow({ where: { nombre } })).id;
const tipoAsistencia = async (nombre: string) =>
  (await prisma.tipoAsistencia.findUniqueOrThrow({ where: { nombre } })).id;

describe('Actividades académicas — residente', () => {
  it('el formulario trae los datos personales y los catálogos ("No aplica" por defecto)', async () => {
    const res = await get('/api/actividades/formulario', t.dominguez);
    expect(res.status).toBe(200);
    expect(res.body.residente).toMatchObject({ apellidos: 'Domínguez', numeroDocumento: DNI.dominguez });
    expect(res.body.tiposActividad.map((x: { nombre: string }) => x.nombre)).toContain('Congreso/Simposio');
    const porDefecto = res.body.tiposAsistencia.filter((x: { esPorDefecto: boolean }) => x.esPorDefecto);
    expect(porDefecto).toEqual([expect.objectContaining({ nombre: 'No aplica' })]);
    expect(res.body.inscripcion.soloLectura).toBe(false);
  });

  it('carga, corrige y borra una actividad; valida tipo y fechas', async () => {
    const base = {
      tipoActividadId: await tipoActividad('Jornada'),
      tipoAsistenciaId: await tipoAsistencia('Asistente'),
      fechaEvento: '2026-11-20',
      titulo: 'Jornada de prueba',
      lugar: 'Aula 2',
    };
    expect((await post('/api/actividades', t.dominguez, { ...base, fechaEvento: '2099-01-01' })).status).toBe(
      422,
    );
    const antes = await post('/api/actividades', t.dominguez, { ...base, fechaEvento: '2024-08-01' });
    expect(antes.status).toBe(422);
    expect(antes.body.error.mensaje).toMatch(/anterior al inicio del programa/);
    expect((await post('/api/actividades', t.dominguez, { ...base, tipoActividadId: 99999 })).status).toBe(
      400,
    );
    expect(
      (await post('/api/actividades', t.dominguez, { ...base, tipoActividadId: undefined })).status,
    ).toBe(400);

    const creada = await post('/api/actividades', t.dominguez, base);
    expect(creada.status).toBe(201);
    expect(creada.body).toMatchObject({ titulo: 'Jornada de prueba', tipoActividad: { nombre: 'Jornada' } });

    const lista = await get('/api/actividades', t.dominguez);
    expect(lista.body.actividades[0].id).toBe(creada.body.id); // la más reciente primero

    const cambio = await put(`/api/actividades/${creada.body.id}`, t.dominguez, {
      ...base,
      lugar: 'Aula magna',
      titulo: '',
    });
    expect(cambio.status).toBe(200);
    expect(cambio.body).toMatchObject({ lugar: 'Aula magna', titulo: null });

    // Otro residente no la ve ni la toca
    expect((await get(`/api/actividades/${creada.body.id}`, t.castro)).status).toBe(404);
    expect(
      (await request(app).delete(`/api/actividades/${creada.body.id}`).set('Authorization', t.castro)).status,
    ).toBe(404);

    expect(
      (await request(app).delete(`/api/actividades/${creada.body.id}`).set('Authorization', t.dominguez))
        .status,
    ).toBe(204);
    await bus.esperarPendientes();
    const auditoria = await prisma.auditoria.findMany({
      where: { entidad: 'ActividadAcademica', entidadId: String(creada.body.id) },
      orderBy: { id: 'asc' },
    });
    expect(auditoria.map((a) => a.accion)).toEqual([
      'ACTIVIDAD_ALTA',
      'ACTIVIDAD_MODIFICACION',
      'ACTIVIDAD_BAJA',
    ]);
  });

  it('las de un programa finalizado se ven pero no se cargan', async () => {
    const egresada = await inscripcion(DNI.ibarra, 'EGRESADO');
    const res = await get(`/api/actividades?inscripcionId=${egresada}`, t.ibarra);
    expect(res.body.inscripcion.soloLectura).toBe(true);
    expect(res.body.actividades).toHaveLength(1);
    const alta = await post('/api/actividades', t.ibarra, {
      inscripcionId: egresada,
      tipoActividadId: await tipoActividad('Curso'),
      tipoAsistenciaId: await tipoAsistencia('No aplica'),
      fechaEvento: '2025-03-01',
    });
    expect(alta.status).toBe(422);
    // Ni la inscripción de otro
    expect((await get(`/api/actividades?inscripcionId=${egresada}`, t.dominguez)).status).toBe(404);
  });

  it('solo el residente usa este módulo', async () => {
    expect((await get('/api/actividades', t.sosa)).status).toBe(403);
    expect((await get('/api/listados/actividades', t.dominguez)).status).toBe(403);
  });
});

describe('Actividades académicas — admin', () => {
  it('lista con filtros y exporta CSV', async () => {
    const todas = await get('/api/listados/actividades', t.admin);
    expect(todas.status).toBe(200);
    expect(todas.body.total).toBeGreaterThanOrEqual(5);
    const filtradas = await get(`/api/listados/actividades?busqueda=${DNI.dominguez}`, t.admin);
    expect(
      filtradas.body.filas.every(
        (f: { residente: { numeroDocumento: string } }) => f.residente.numeroDocumento === DNI.dominguez,
      ),
    ).toBe(true);
    const porTipo = await get(
      `/api/listados/actividades?tipoActividadId=${await tipoActividad('Ateneo')}&desde=2026-11-01&hasta=2026-11-30`,
      t.admin,
    );
    expect(porTipo.body.filas.map((f: { titulo: string }) => f.titulo)).toEqual([
      'Ateneo central de Clínica Médica',
    ]);

    const csv = await get('/api/listados/actividades/exportar?busqueda=Ibarra', t.admin);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    const texto = csv.text.replace(/^\uFEFF/, '');
    expect(texto.split('\r\n')[0]).toBe(
      'Fecha;DNI;Residente;Programa;Tipo de actividad;Título;Lugar;Asistencia;Comentarios',
    );
    expect(texto).toContain('Jornadas de imágenes cardíacas (demo)');
  });

  it('administra los catálogos: alta, nombre repetido, desactivar y valor por defecto', async () => {
    const alta = await post('/api/catalogos-actividades/actividad', t.admin, { nombre: 'Rotación externa' });
    expect(alta.status).toBe(201);
    expect(
      (await post('/api/catalogos-actividades/actividad', t.admin, { nombre: 'rotación EXTERNA' })).status,
    ).toBe(409);

    await put(`/api/catalogos-actividades/actividad/${alta.body.id}`, t.admin, {
      nombre: 'Rotación externa',
      activo: false,
    });
    const form = await get('/api/actividades/formulario', t.dominguez);
    expect(form.body.tiposActividad.map((x: { nombre: string }) => x.nombre)).not.toContain(
      'Rotación externa',
    );

    const noAplica = await tipoAsistencia('No aplica');
    const asistente = await tipoAsistencia('Asistente');
    expect(
      (
        await put(`/api/catalogos-actividades/asistencia/${noAplica}`, t.admin, {
          nombre: 'No aplica',
          activo: false,
        })
      ).status,
    ).toBe(422);
    const cambio = await put(`/api/catalogos-actividades/asistencia/${asistente}`, t.admin, {
      nombre: 'Asistente',
      esPorDefecto: true,
    });
    expect(cambio.body.esPorDefecto).toBe(true);
    const catalogos = await get('/api/catalogos-actividades', t.admin);
    expect(
      catalogos.body.tiposAsistencia.filter((x: { esPorDefecto: boolean }) => x.esPorDefecto),
    ).toHaveLength(1);
    // Se deja como estaba
    await put(`/api/catalogos-actividades/asistencia/${noAplica}`, t.admin, {
      nombre: 'No aplica',
      esPorDefecto: true,
    });
  });
});

describe('Constancias', () => {
  it('el residente la genera al instante, numerada, con el texto de la plantilla', async () => {
    const mias = await get('/api/constancias', t.dominguez);
    expect(mias.status).toBe(200);
    expect(mias.body.programas).toEqual([expect.objectContaining({ estado: 'ACTIVA', puedeEmitir: true })]);
    const cantidad = mias.body.constancias.length;

    const nueva = await post('/api/constancias', t.dominguez, {
      inscripcionId: mias.body.programas[0].inscripcionId,
    });
    expect(nueva.status).toBe(201);
    expect(nueva.body.numero).toBe(cantidad + 1);
    const c = await prisma.constancia.findUniqueOrThrow({ where: { id: nueva.body.id } });
    expect(c.contenido).toContain(
      'se encuentra llevando a cabo el Programa de Residencias Médicas del Servicio de Clínica Médica',
    );
    expect(c.contenido).toContain('entre el 1° de septiembre de 2024 y el 31 de agosto de 2028');
    expect(c.firmante).toBe('Dra. Mariana Ferreyra');

    const pdf = await get(`/api/constancias/${nueva.body.id}/pdf`, t.dominguez).buffer(true);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.headers['content-disposition']).toContain(
      `constancia-${DNI.dominguez}-${nueva.body.numero}.pdf`,
    );
    expect(Buffer.from(pdf.body).subarray(0, 4).toString()).toBe('%PDF');

    // Ajeno: no
    expect((await get(`/api/constancias/${nueva.body.id}/pdf`, t.castro)).status).toBe(404);
    expect(
      (await post('/api/constancias', t.castro, { inscripcionId: mias.body.programas[0].inscripcionId }))
        .status,
    ).toBe(404);
    await bus.esperarPendientes();
    expect(
      await prisma.auditoria.count({
        where: { accion: 'CONSTANCIA_EMITIDA', entidadId: String(nueva.body.id) },
      }),
    ).toBe(1);
  });

  it('de un programa terminado dice "llevó a cabo" y usa la fecha real de egreso', async () => {
    const egresada = await inscripcion(DNI.ibarra, 'EGRESADO');
    const res = await post('/api/constancias', t.ibarra, { inscripcionId: egresada });
    expect(res.status).toBe(201);
    const c = await prisma.constancia.findUniqueOrThrow({ where: { id: res.body.id } });
    expect(c.contenido).toMatch(/Ibarra, Pablo \(D\.N\.I\. 90\.000\.041, M\.N\. 900\.041\) llevó a cabo/);
    expect(c.contenido).toContain('y el 31 de agosto de 2025');
  });

  it('Docencia la emite para cualquiera y ve el historial', async () => {
    const busqueda = await get('/api/gestion-constancias/inscripciones?busqueda=Ibarra', t.admin);
    expect(busqueda.body).toHaveLength(2);
    expect((await get('/api/gestion-constancias/inscripciones?busqueda=I', t.admin)).status).toBe(400);
    const res = await post('/api/gestion-constancias', t.admin, {
      inscripcionId: busqueda.body[0].inscripcionId,
    });
    expect(res.status).toBe(201);
    const historial = await get(`/api/gestion-constancias?busqueda=${DNI.ibarra}`, t.admin);
    expect(historial.body.filas[0]).toMatchObject({ id: res.body.id, emitidaPorElResidente: false });
    expect((await get(`/api/gestion-constancias/${res.body.id}/pdf`, t.admin)).status).toBe(200);
    expect((await get('/api/gestion-constancias', t.dominguez)).status).toBe(403);
  });

  it('configuración: valida la plantilla, guarda los datos y las emitidas conservan su firmante', async () => {
    const actual = (await get('/api/configuracion', t.admin)).body;
    expect(actual.variables).toContain('denominacion');
    expect(actual.tieneFirma).toBe(true);
    const datos = {
      nombreJefeDocencia: actual.nombreJefeDocencia,
      cargoJefeDocencia: actual.cargoJefeDocencia,
      ciudadEmision: actual.ciudadEmision,
      piePaginaTexto: actual.piePaginaTexto,
      formatoFechaConstancia: actual.formatoFechaConstancia,
      plantillaConstancia: actual.plantillaConstancia,
    };

    const mala = await put('/api/configuracion', t.admin, {
      ...datos,
      plantillaConstancia: `${datos.plantillaConstancia} {apelido}`,
    });
    expect(mala.status).toBe(400);
    expect(mala.body.error.mensaje).toContain('{apelido}');

    const previa = await post('/api/configuracion/vista-previa', t.admin, {
      ...datos,
      formatoFechaConstancia: 'NUMERICO',
    });
    expect(previa.headers['content-type']).toBe('application/pdf');

    const vieja = await prisma.constancia.findFirstOrThrow({ orderBy: { id: 'asc' } });
    const ok = await put('/api/configuracion', t.admin, {
      ...datos,
      nombreJefeDocencia: 'Dr. Nuevo Jefe',
      formatoFechaConstancia: 'NUMERICO',
    });
    expect(ok.status).toBe(200);
    const nueva = await post('/api/constancias', t.dominguez, {
      inscripcionId: await inscripcion(DNI.dominguez),
    });
    const c = await prisma.constancia.findUniqueOrThrow({ where: { id: nueva.body.id } });
    expect(c.firmante).toBe('Dr. Nuevo Jefe');
    expect(c.contenido).toContain('entre el 01/09/2024 y el 31/08/2028');
    expect((await prisma.constancia.findUniqueOrThrow({ where: { id: vieja.id } })).firmante).toBe(
      'Dra. Mariana Ferreyra',
    );

    expect(
      (await put('/api/configuracion/firma', t.admin, { imagen: 'data:image/png;base64,AAAA' })).status,
    ).toBe(400);
    expect((await get('/api/configuracion/firma', t.admin)).headers['content-type']).toBe('image/png');
    await put('/api/configuracion', t.admin, datos);
  });
});
