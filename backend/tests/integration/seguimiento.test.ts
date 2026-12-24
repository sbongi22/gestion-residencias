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
let admin: string;
let rios: string;

beforeAll(async () => {
  await darPerfilDocenteAlJefe();
  [admin, rios] = await Promise.all([login(app, DNI.admin), login(app, DNI.rios)]);
});
afterAll(async () => {
  await bus.esperarPendientes();
  await quitarPerfilDocenteAlJefe();
  await prisma.$disconnect();
});

const get = (url: string, token: string) => request(app).get(url).set('Authorization', token);

interface FilaPrograma {
  id: number;
  nombre: string;
  evaluaEnTurno: boolean;
  sinCargar: number;
  sinConformidad: number;
  conformadas: number;
  registrosPendientes: number;
  fichasSinFirmar: number;
  matriz: string | null;
}

describe('Tablero de seguimiento', () => {
  it('es solo para el admin', async () => {
    expect((await request(app).get('/api/tablero')).status).toBe(401);
    expect((await get('/api/tablero', rios)).status).toBe(403);
  });

  it('sin turno elegido coincide con el número de la tarjeta de inicio', async () => {
    const [tablero, pendientes] = await Promise.all([
      get('/api/tablero', admin),
      get('/api/me/pendientes', admin),
    ]);
    expect(tablero.status).toBe(200);
    const t = tablero.body.totales;
    expect(t.sinCargar).toBe(pendientes.body.evaluacionesSinCargar);
    expect(t.sinConformidad).toBe(pendientes.body.enviadasSinConformidad);
    expect(t.fichasSinFirmar).toBe(pendientes.body.fichasSinFirmar);
    expect(t.matricesSinValidar).toBe(pendientes.body.matricesSinValidar);
    // Los totales son la suma de los programas
    const programas = tablero.body.programas as FilaPrograma[];
    expect(programas.reduce((s, p) => s + p.registrosPendientes, 0)).toBe(t.registrosPendientes);
    expect(programas.reduce((s, p) => s + p.sinCargar, 0)).toBe(t.sinCargar);
  });

  it('con un turno de residencias, los fellowships no se evalúan', async () => {
    const turno = await prisma.periodoEvaluacion.findFirstOrThrow({
      where: { alcance: 'RESIDENCIAS', mes: 11, anioAcademico: 2026 },
    });
    const res = await get(`/api/tablero?turnoId=${turno.id}`, admin);
    expect(res.body.turno).toMatchObject({ id: turno.id, alcance: 'RESIDENCIAS' });
    const programas = res.body.programas as FilaPrograma[];
    const fellowships = programas.filter((p) => p.nombre.startsWith('Fellowship'));
    expect(fellowships.length).toBeGreaterThan(0);
    expect(fellowships.every((p) => !p.evaluaEnTurno && p.sinCargar === 0)).toBe(true);
    // Los R1 de Cardiología y Terapia Intensiva suman en Clínica Médica (programa responsable)
    const clinica = programas.find((p) => p.nombre === 'Clínica Médica')!;
    expect(clinica.evaluaEnTurno).toBe(true);
  });

  it('un turno que no existe es 404', async () => {
    expect((await get('/api/tablero?turnoId=999999', admin)).status).toBe(404);
  });

  it('por docente: el JR no suma registros ni matrices', async () => {
    const res = await get('/api/tablero', admin);
    const docentes = res.body.docentes as {
      nombre: string;
      esJefeDeResidentes: boolean;
      registrosPendientes: number;
      matricesSinValidar: number;
      programas: string[];
    }[];
    const jr = docentes.find((d) => d.nombre.includes('Aguirre'))!;
    expect(jr).toMatchObject({ esJefeDeResidentes: true, registrosPendientes: 0, matricesSinValidar: 0 });
    const riosFila = docentes.find((d) => d.nombre.includes('Ríos'))!;
    const terapia = (res.body.programas as FilaPrograma[]).find((p) => p.nombre === 'Terapia Intensiva')!;
    expect(riosFila.programas).toContain('Terapia Intensiva');
    expect(riosFila.registrosPendientes).toBe(terapia.registrosPendientes);
  });

  it('validar un registro baja el contador de su programa', async () => {
    const antes = (await get('/api/tablero', admin)).body.programas as FilaPrograma[];
    const registro = await prisma.registroProcedimiento.findFirstOrThrow({
      where: { residente: { numeroDocumento: DNI.castro }, estado: 'PENDIENTE' },
      include: { programaResponsable: true },
    });
    const ok = await request(app)
      .post('/api/validacion/registros/validar')
      .set('Authorization', rios)
      .send({ ids: [registro.id] });
    expect(ok.status).toBe(200);
    const despues = (await get('/api/tablero', admin)).body.programas as FilaPrograma[];
    const nombre = registro.programaResponsable.nombre;
    expect(despues.find((p) => p.nombre === nombre)!.registrosPendientes).toBe(
      antes.find((p) => p.nombre === nombre)!.registrosPendientes - 1,
    );

    // Y la validación queda en la auditoría
    await bus.esperarPendientes();
    const auditoria = await get('/api/auditoria?accion=REGISTRO_VALIDADO&usuario=' + DNI.rios, admin);
    expect(auditoria.body.filas[0]).toMatchObject({
      accion: 'REGISTRO_VALIDADO',
      entidad: 'RegistroProcedimiento',
      entidadId: String(registro.id),
      rolActivo: 'DOCENTE',
      usuario: { documento: DNI.rios },
    });
  });
});

describe('Consulta de auditoría', () => {
  it('es solo para el admin', async () => {
    expect((await get('/api/auditoria', rios)).status).toBe(403);
  });

  it('pagina del más nuevo al más viejo', async () => {
    const res = await get('/api/auditoria?tamanio=10', admin);
    expect(res.status).toBe(200);
    expect(res.body.filas).toHaveLength(10);
    expect(res.body.paginas).toBe(Math.ceil(res.body.total / 10));
    const fechas = (res.body.filas as { fecha: string }[]).map((f) => f.fecha);
    expect([...fechas].sort().reverse()).toEqual(fechas);
    const segunda = await get('/api/auditoria?tamanio=10&pagina=2', admin);
    expect(segunda.body.filas[0].id).not.toBe(res.body.filas[0].id);
  });

  it('filtra por usuario, acción, entidad y fechas', async () => {
    const ingresos = await get(`/api/auditoria?accion=LOGIN&usuario=${DNI.admin}`, admin);
    expect(ingresos.body.total).toBeGreaterThan(0);
    expect(
      (ingresos.body.filas as { accion: string; usuario: { documento: string } }[]).every(
        (f) => f.accion === 'LOGIN' && f.usuario.documento === DNI.admin,
      ),
    ).toBe(true);

    const porApellido = await get('/api/auditoria?usuario=castro&entidad=FichaPrivilegios', admin);
    expect(porApellido.body.filas.length).toBeGreaterThan(0);
    expect(porApellido.body.filas.every((f: { entidad: string }) => f.entidad === 'FichaPrivilegios')).toBe(
      true,
    );

    const fichasSeptiembre = await get(
      '/api/auditoria?accion=FICHA_FIRMADA&desde=2026-09-01&hasta=2026-09-30',
      admin,
    );
    expect(fichasSeptiembre.body.total).toBeGreaterThan(0);
    expect((await get('/api/auditoria?hasta=2000-01-01', admin)).body.total).toBe(0);
  });

  it('rechaza un rango de fechas al revés', async () => {
    const res = await get('/api/auditoria?desde=2026-10-01&hasta=2026-09-01', admin);
    expect(res.status).toBe(400);
  });

  it('ofrece las acciones y entidades registradas para filtrar', async () => {
    const res = await get('/api/auditoria/filtros', admin);
    expect(res.body.acciones).toEqual(
      expect.arrayContaining(['LOGIN', 'FICHA_FIRMADA', 'EVALUACION_ENVIADA']),
    );
    expect(res.body.entidades).toEqual(expect.arrayContaining(['Usuario', 'Evaluacion']));
  });
});
