import request from 'supertest';
import {
  crearAppDePrueba,
  darPerfilDocenteAlJefe,
  DNI,
  login,
  prisma,
  quitarPerfilDocenteAlJefe,
} from './ayudantes';

const { app, bus } = crearAppDePrueba();
const t: Record<string, string> = {};

beforeAll(async () => {
  await darPerfilDocenteAlJefe();
  for (const clave of ['admin', 'sosa', 'rios', 'aguirre', 'herrera', 'castro', 'dominguez'] as const) {
    t[clave] = await login(app, DNI[clave]);
  }
});
// Antes de cerrar la conexión, espera a los suscriptores (auditoría, fichas de privilegios)
afterAll(async () => {
  await bus.esperarPendientes();
  await quitarPerfilDocenteAlJefe();
  await prisma.$disconnect();
});

const MES = { RESIDENCIAS: [2, 5, 8, 11], FELLOWSHIPS: [2, 7] };
/** n-ésimo turno fijo del año 2026 (RESIDENCIAS 4 = noviembre). */
const turno = async (alcance: 'RESIDENCIAS' | 'FELLOWSHIPS', n: number) =>
  (
    await prisma.periodoEvaluacion.findFirstOrThrow({
      where: { anioAcademico: 2026, alcance, mes: MES[alcance][n - 1] },
    })
  ).id;
const inscripcionDe = async (dni: string) =>
  (
    await prisma.inscripcion.findFirstOrThrow({
      where: { residente: { numeroDocumento: dni }, estado: 'ACTIVA' },
    })
  ).id;

/** Respuestas completas: los 8 criterios con la letra dada y 9/9.1 realizados. */
async function respuestas(letra = 'D', hasta = 10) {
  const criterios = await prisma.criterioEvaluacion.findMany({
    orderBy: { orden: 'asc' },
    include: { opciones: true },
  });
  return criterios
    .slice(0, hasta)
    .map((c) =>
      c.tipo === 'ESCALA'
        ? { criterioId: c.id, opcionId: c.opciones.find((o) => o.letra === letra)!.id }
        : { criterioId: c.id, realizado: true },
    );
}

const get = (url: string, token: string, rol?: string) => {
  const r = request(app).get(url).set('Authorization', token);
  return rol ? r.set('X-Rol-Activo', rol) : r;
};

describe('Evaluaciones — docente', () => {
  it('ve los turnos iniciados del más nuevo al más viejo, con cuántas le faltan', async () => {
    const res = await get('/api/evaluar/turnos', t.sosa);
    expect(res.status).toBe(200);
    const turnos = res.body.turnos as {
      nombre: string;
      alcance: string;
      fechaInicio: string;
      pendientes: number;
    }[];
    expect(turnos.every((x) => x.alcance === 'RESIDENCIAS')).toBe(true);
    expect(turnos.map((x) => x.nombre)).toEqual([
      'Turno Noviembre 2026 - Residentes',
      'Turno Agosto 2026 - Residentes',
      'Turno Mayo 2026 - Residentes',
      'Turno Febrero 2026 - Residentes',
    ]);
    // Herrera y el JR, más los residentes de Clínica Médica que hayan dado de alta otros tests (DNI 8xxxxxxx)
    const deOtrosTests = await prisma.inscripcion.count({
      where: {
        estado: 'ACTIVA',
        residente: { numeroDocumento: { startsWith: '8' } },
        OR: [
          { programa: { nombre: 'Clínica Médica' } },
          { programa: { programaBase: { nombre: 'Clínica Médica' } }, anioActual: '1' },
        ],
      },
    });
    expect(turnos[0].pendientes).toBe(2 + deOtrosTests);
    expect(res.body.totalPendientes).toBe(turnos.reduce((n, x) => n + x.pendientes, 0));
  });

  it('el listado del turno muestra a los residentes de los que es responsable', async () => {
    const res = await get(`/api/evaluar?periodoId=${await turno('RESIDENCIAS', 4)}`, t.sosa);
    const filas = res.body.filas as {
      residente: { apellidos: string };
      estado: string;
      puntajeTotal: number | null;
      puedeEditar: boolean;
    }[];
    const de = (apellido: string) => filas.find((f) => f.residente.apellidos === apellido)!;
    expect(filas.map((f) => f.residente.apellidos)).toEqual(
      expect.arrayContaining(['Aguirre', 'Benítez', 'Domínguez', 'Herrera']),
    );
    expect(filas.map((f) => f.residente.apellidos)).not.toContain('Castro'); // R2 de Terapia
    expect(de('Herrera')).toMatchObject({ estado: 'NO_CARGADA', puntajeTotal: null, puedeEditar: true });
    expect(de('Domínguez')).toMatchObject({
      estado: 'DOCENTE_CARGO_EVALUACION',
      puntajeTotal: 37,
      puedeEditar: false,
    });
  });

  it('el JR evalúa a los de su programa, nunca a sí mismo', async () => {
    const res = await get(`/api/evaluar?periodoId=${await turno('RESIDENCIAS', 4)}`, t.aguirre, 'DOCENTE');
    const apellidos = res.body.filas.map((f: { residente: { apellidos: string } }) => f.residente.apellidos);
    expect(apellidos).toContain('Herrera');
    expect(apellidos).not.toContain('Aguirre');
  });

  it('borrador parcial, envío incompleto rechazado y envío completo con puntaje del backend', async () => {
    const periodoId = await turno('RESIDENCIAS', 4);
    const inscripcionId = await inscripcionDe(DNI.herrera);
    const guardar = (body: object) =>
      request(app)
        .put('/api/evaluar')
        .set('Authorization', t.sosa)
        .send({ periodoId, inscripcionId, ...body });

    const borrador = await guardar({ respuestas: await respuestas('C', 3), fortalezas: 'Ordenado.' });
    // fortalezas, debilidades y plan de mejoras son obligatorios para enviar
    expect(borrador.status).toBe(200);
    expect(borrador.body).toMatchObject({ estado: 'NO_CARGADA', puntajeTotal: 9, puntajeMaximo: 40 });

    const incompleta = await guardar({ respuestas: await respuestas('C', 5), enviar: true });
    expect(incompleta.status).toBe(422);
    expect(incompleta.body.error.detalles.faltan).toHaveLength(8);
    expect(incompleta.body.error.detalles.faltan).toEqual(
      expect.arrayContaining(['Fortalezas', 'Debilidades', 'Plan de mejoras']),
    );

    const enviada = await guardar({
      respuestas: await respuestas('D'),
      puntajeTotal: 40,
      fortalezas: 'Ordenado.',
      debilidades: 'Lectura.',
      planMejoras: 'Ateneo.',
      enviar: true,
    });
    expect(enviada.status).toBe(200);
    expect(enviada.body).toMatchObject({
      estado: 'DOCENTE_CARGO_EVALUACION',
      puntajeTotal: 32,
      evaluador: 'Sosa, Martín',
    });
    expect(enviada.body.fechaEnvio).not.toBeNull();

    const otraVez = await guardar({ respuestas: await respuestas('E') });
    expect(otraVez.status).toBe(422);
    expect(otraVez.body.error.mensaje).toMatch(/solo Docencia puede habilitar la reedición/);

    await bus.esperarPendientes();
    const correo = await prisma.correoEnviado.findFirst({
      where: { para: { contains: 'herrera' }, asunto: { contains: 'Turno Noviembre 2026' } },
    });
    expect(correo).not.toBeNull();
  });

  it('lo adeudado se carga de la más vieja a la más nueva', async () => {
    const inscripcionId = await inscripcionDe('90000035'); // Fernández (Oftalmología) adeuda febrero
    const noviembre = await turno('RESIDENCIAS', 4);
    const febrero = await turno('RESIDENCIAS', 1);
    const varela = await login(app, '90000013');
    const completas = await respuestas('D');

    const listado = await get(`/api/evaluar?periodoId=${noviembre}`, varela);
    expect(listado.body.filas[0]).toMatchObject({
      puedeEditar: false,
      bloqueadaPor: 'Turno Febrero 2026 - Residentes',
    });
    const guardar = (periodoId: number) =>
      request(app).put('/api/evaluar').set('Authorization', varela).send({
        periodoId,
        inscripcionId,
        respuestas: completas,
        fortalezas: 'Ordenado.',
        debilidades: 'Lectura.',
        planMejoras: 'Ateneo.',
        enviar: true,
      });

    const antes = await guardar(noviembre);
    expect(antes.status).toBe(422);
    expect(antes.body.error.mensaje).toMatch(/primero completá la del Turno Febrero 2026/);

    const feb = await guardar(febrero);
    expect(feb.body).toMatchObject({ estado: 'DOCENTE_CARGO_EVALUACION', anio: 'R1' });
    expect((await guardar(noviembre)).status).toBe(200);
  });

  it('no evalúa a residentes de otro programa', async () => {
    const ajeno = await get(
      `/api/evaluar/formulario?periodoId=${await turno('RESIDENCIAS', 4)}&inscripcionId=${await inscripcionDe(DNI.herrera)}`,
      t.rios,
    );
    expect(ajeno.status).toBe(403);
  });

  it('el formulario trae los criterios con sus opciones y lo cargado', async () => {
    const res = await get(
      `/api/evaluar/formulario?periodoId=${await turno('RESIDENCIAS', 4)}&inscripcionId=${await inscripcionDe(DNI.castro)}`,
      t.rios,
    );
    expect(res.status).toBe(200);
    expect(res.body.criterios).toHaveLength(10);
    expect(res.body.criterios[0].opciones).toHaveLength(5);
    expect(res.body).toMatchObject({ editable: true, programa: 'Terapia Intensiva — R2' });
    expect(res.body.evaluacion.criterios.filter((c: { opcionId: number | null }) => c.opcionId).length).toBe(
      3,
    );
  });
});

describe('Evaluaciones — residente', () => {
  it('ve solo las enviadas (nunca un borrador)', async () => {
    const res = await get('/api/mis-evaluaciones', t.castro);
    expect(res.status).toBe(200);
    expect(res.body.evaluaciones.map((e: { estado: string }) => e.estado)).not.toContain('NO_CARGADA');
  });

  it('la observación es obligatoria, se responden en orden y cierra la evaluación definitivamente', async () => {
    const lista = await get('/api/mis-evaluaciones', t.herrera);
    const pendientes = lista.body.evaluaciones.filter(
      (e: { pendienteConformidad: boolean }) => e.pendienteConformidad,
    );
    // Agosto y noviembre esperan conformidad: primero la de agosto
    const noviembre = pendientes.find((e: { turno: { nombre: string } }) =>
      e.turno.nombre.includes('Noviembre'),
    );
    const pendiente = pendientes.find((e: { bloqueadaPor: string | null }) => !e.bloqueadaPor);
    expect(noviembre.bloqueadaPor).toBe('Turno Agosto 2026 - Residentes');
    expect(pendiente.turno.nombre).toBe('Turno Agosto 2026 - Residentes');
    const conformidad = (id: number, observacion: string) =>
      request(app)
        .post(`/api/mis-evaluaciones/${id}/conformidad`)
        .set('Authorization', t.herrera)
        .send({ observacion });

    expect((await conformidad(noviembre.id, 'De acuerdo')).status).toBe(422);
    expect((await conformidad(pendiente.id, '  ')).status).toBe(400);
    const ok = await conformidad(pendiente.id, 'Estoy de acuerdo, trabajaré en la bibliografía.');
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ estado: 'EVALUACION_CERRADA', conformidad: true });
    expect(ok.body.fechaConformidad).not.toBeNull();
    expect((await conformidad(pendiente.id, 'Otra vez')).status).toBe(422);

    const cerrada = await request(app)
      .post(`/api/listados/evaluaciones/${pendiente.id}/reapertura`)
      .set('Authorization', t.admin)
      .send({ motivo: 'Corregir un criterio' });
    expect(cerrada.status).toBe(422);
    expect(cerrada.body.error.mensaje).toMatch(/no se puede reabrir/);
  });

  it('no ve evaluaciones de otros', async () => {
    const ajena = await prisma.evaluacion.findFirstOrThrow({
      where: { inscripcion: { residente: { numeroDocumento: DNI.dominguez } }, estado: 'EVALUACION_CERRADA' },
    });
    expect((await get(`/api/mis-evaluaciones/${ajena.id}`, t.herrera)).status).toBe(404);
  });
});

describe('Evaluaciones — Docencia', () => {
  it('habilita la reedición con motivo, queda en auditoría y el docente puede volver a editar', async () => {
    const e = await prisma.evaluacion.findFirstOrThrow({
      where: {
        inscripcion: { residente: { numeroDocumento: DNI.dominguez } },
        estado: 'DOCENTE_CARGO_EVALUACION',
      },
    });
    const sinMotivo = await request(app)
      .post(`/api/listados/evaluaciones/${e.id}/reapertura`)
      .set('Authorization', t.admin)
      .send({ motivo: '' });
    expect(sinMotivo.status).toBe(400);

    const res = await request(app)
      .post(`/api/listados/evaluaciones/${e.id}/reapertura`)
      .set('Authorization', t.admin)
      .send({ motivo: 'El docente pidió corregir el criterio 3.' });
    expect(res.body).toMatchObject({ estado: 'NO_CARGADA', fechaEnvio: null });
    expect(res.body.reaperturas[0]).toMatchObject({ motivo: 'El docente pidió corregir el criterio 3.' });
    await bus.esperarPendientes();
    expect(
      await prisma.auditoria.count({
        where: { accion: 'EVALUACION_REEDICION_HABILITADA', entidadId: String(e.id) },
      }),
    ).toBe(1);

    const edicion = await request(app)
      .put('/api/evaluar')
      .set('Authorization', t.sosa)
      .send({
        periodoId: e.periodoId,
        inscripcionId: e.inscripcionId,
        respuestas: await respuestas('E'),
        fortalezas: 'Ordenado.',
        debilidades: 'Lectura.',
        planMejoras: 'Ateneo.',
        enviar: true,
      });
    expect(edicion.body).toMatchObject({ estado: 'DOCENTE_CARGO_EVALUACION', puntajeTotal: 40 });
  });

  it('listado con filtros y PDF (individual y varias)', async () => {
    const res = await get('/api/listados/evaluaciones?estado=EVALUACION_CERRADA&buscar=castro', t.admin);
    expect(res.body.total).toBe(3);

    const id = res.body.evaluaciones[0].id;
    const pdf = await get(`/api/listados/evaluaciones/${id}/pdf`, t.admin).buffer(true);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect((pdf.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');

    const varias = await get('/api/listados/evaluaciones/imprimir?buscar=castro', t.admin).buffer(true);
    expect((varias.body as Buffer).subarray(0, 4).toString()).toBe('%PDF');

    const borrador = await prisma.evaluacion.findFirstOrThrow({ where: { estado: 'NO_CARGADA' } });
    expect((await get(`/api/listados/evaluaciones/${borrador.id}/pdf`, t.admin)).status).toBe(422);
  });

  it('turnos: Docencia los abre de a uno (solo los fijos y cuyo mes ya empezó); no se borran', async () => {
    const disponibles = await get('/api/turnos/disponibles', t.admin);
    expect(disponibles.body).toEqual([
      { alcance: 'FELLOWSHIPS', mes: 7, anioAcademico: 2026, nombre: 'Turno Julio 2026 - Fellows' },
    ]);
    const abrir = (body: object) => request(app).post('/api/turnos').set('Authorization', t.admin).send(body);

    expect((await abrir({ alcance: 'RESIDENCIAS', mes: 3, anioAcademico: 2026 })).status).toBe(400);
    expect((await abrir({ alcance: 'RESIDENCIAS', mes: 2, anioAcademico: 2027 })).status).toBe(422);
    expect((await abrir({ alcance: 'RESIDENCIAS', mes: 11, anioAcademico: 2026 })).status).toBe(409);

    const ok = await abrir({ alcance: 'FELLOWSHIPS', mes: 7, anioAcademico: 2026 });
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({ nombre: 'Turno Julio 2026 - Fellows', mes: 7 });
    expect((await get('/api/turnos/disponibles', t.admin)).body).toEqual([]);
    expect(
      (await request(app).delete(`/api/turnos/${ok.body.id}`).set('Authorization', t.admin)).status,
    ).toBe(404);
  });

  it('cada perfil entra solo a lo suyo', async () => {
    expect((await get('/api/evaluar/turnos', t.herrera)).status).toBe(403);
    expect((await get('/api/listados/evaluaciones', t.sosa)).status).toBe(403);
    expect((await get('/api/mis-evaluaciones', t.sosa)).status).toBe(403);
  });
});
