import request from 'supertest';
import type { TipoPrograma } from '../../src/generated/prisma/enums';
import {
  crearAppDePrueba,
  darPerfilDocenteAlJefe,
  datosUsuario,
  DNI,
  dniNuevo,
  login,
  prisma,
  quitarPerfilDocenteAlJefe,
} from './ayudantes';

const { app, bus } = crearAppDePrueba();
let admin: string;

beforeAll(async () => {
  await darPerfilDocenteAlJefe();
  admin = await login(app, DNI.admin);
});
// Antes de cerrar la conexión, espera a los suscriptores (auditoría, fichas de privilegios)
afterAll(async () => {
  await bus.esperarPendientes();
  await quitarPerfilDocenteAlJefe();
  await prisma.$disconnect();
});

const idDe = async (dni: string) =>
  (await prisma.usuario.findUniqueOrThrow({ where: { numeroDocumento: dni } })).id;
const programaId = async (nombre: string, tipo: TipoPrograma = 'RESIDENCIA_BASICA') =>
  (await prisma.programa.findFirstOrThrow({ where: { nombre, tipo } })).id;

describe('Usuarios', () => {
  it('no permite dos usuarios con el mismo documento', async () => {
    const res = await request(app)
      .post('/api/usuarios')
      .set('Authorization', admin)
      .send(datosUsuario(DNI.sosa));
    expect(res.status).toBe(409);
  });

  it('valida los datos con mensajes por campo', async () => {
    const res = await request(app)
      .post('/api/usuarios')
      .set('Authorization', admin)
      .send(datosUsuario('123', { email: 'no-es-mail', roles: [], tratamiento: 'Ing.' }));
    expect(res.status).toBe(400);
    const campos = res.body.error.detalles.map((d: { campo: string }) => d.campo);
    // Tratamiento: solo Dr., Dra., Lic. o Bq.
    expect(campos).toEqual(expect.arrayContaining(['numeroDocumento', 'email', 'roles', 'tratamiento']));
  });

  it('el personal administrativo (solo Admin) queda sin tratamiento; docentes y residentes lo necesitan', async () => {
    const adminNuevo = await request(app)
      .post('/api/usuarios')
      .set('Authorization', admin)
      .send(datosUsuario(dniNuevo(), { roles: ['ADMIN'], rolPrincipal: 'ADMIN', tratamiento: 'Lic.' }));
    expect(adminNuevo.status).toBe(201);
    const guardado = await prisma.usuario.findUniqueOrThrow({ where: { id: adminNuevo.body.id } });
    expect(guardado.tratamiento).toBe('');

    const docenteSinTratamiento = await request(app)
      .post('/api/usuarios')
      .set('Authorization', admin)
      .send(datosUsuario(dniNuevo(), { tratamiento: '' }));
    expect(docenteSinTratamiento.status).toBe(400);
    expect(docenteSinTratamiento.body.error.detalles.map((d: { campo: string }) => d.campo)).toContain(
      'tratamiento',
    );
  });

  it('el admin no se puede desactivar a sí mismo', async () => {
    const res = await request(app)
      .patch(`/api/usuarios/${await idDe(DNI.admin)}/activo`)
      .set('Authorization', admin)
      .send({ activo: false });
    expect(res.status).toBe(422);
  });

  it('al desactivar un usuario, su sesión deja de funcionar', async () => {
    const dni = dniNuevo();
    const alta = await request(app).post('/api/usuarios').set('Authorization', admin).send(datosUsuario(dni));
    const correo = await prisma.correoEnviado.findFirstOrThrow({ where: { para: alta.body.email } });
    const token = new URL(correo.enlace!).searchParams.get('token');
    await request(app).post('/api/auth/definir-password').send({ token, password: 'Clave1234' });
    const sesion = await login(app, dni, 'Clave1234');

    await request(app)
      .patch(`/api/usuarios/${alta.body.id}/activo`)
      .set('Authorization', admin)
      .send({ activo: false });
    expect((await request(app).get('/api/me').set('Authorization', sesion)).status).toBe(401);
  });

  it('busca por apellido o documento y filtra por rol', async () => {
    const res = await request(app).get('/api/usuarios?q=Ríos&rol=DOCENTE').set('Authorization', admin);
    expect(res.body.items.map((u: { numeroDocumento: string }) => u.numeroDocumento)).toEqual([DNI.rios]);
  });

  it('muestra la trayectoria completa en orden cronológico', async () => {
    const res = await request(app)
      .get(`/api/usuarios/${await idDe(DNI.gimenez)}`)
      .set('Authorization', admin);
    expect(res.body.trayectoria.map((t: { etiqueta: string }) => t.etiqueta)).toEqual([
      'Clínica Médica (2022–2026)',
      'Oncología Clínica — R1',
    ]);
  });
});

describe('Programas', () => {
  const nuevo = (extra: Record<string, unknown> = {}) => ({
    nombre: `Programa de prueba ${dniNuevo()}`,
    tipo: 'RESIDENCIA_BASICA',
    duracionAnios: 4,
    tieneJefeResidentes: true,
    programaBaseId: null,
    aniosEnProgramaBase: 1,
    activo: true,
    ...extra,
  });

  it('crea un programa con la denominación de la constancia por defecto', async () => {
    const res = await request(app)
      .post('/api/programas')
      .set('Authorization', admin)
      .send(nuevo({ nombre: 'Medicina Familiar de prueba' }));
    expect(res.status).toBe(201);
    expect(res.body.denominacionConstancia).toBe(
      'el Programa de Residencias Médicas del Servicio de Medicina Familiar de prueba',
    );
  });

  it('el programa base tiene que ser una residencia básica sin programa base propio', async () => {
    const cardiologia = await programaId('Cardiología');
    const res = await request(app)
      .post('/api/programas')
      .set('Authorization', admin)
      .send(nuevo({ programaBaseId: cardiologia }));
    expect(res.status).toBe(422);
    expect(res.body.error.mensaje).toContain('Cardiología ya cursa años en otro programa');
  });

  it('no deja quitar el JR si hay un residente cursando ese año', async () => {
    const clinica = await programaId('Clínica Médica');
    const actual = (await request(app).get(`/api/programas/${clinica}`).set('Authorization', admin)).body;
    const res = await request(app)
      .put(`/api/programas/${clinica}`)
      .set('Authorization', admin)
      .send({ ...actual, tieneJefeResidentes: false });
    expect(res.status).toBe(422);
  });

  it('los docentes ya no se asignan desde el programa', async () => {
    const clinica = await programaId('Clínica Médica');
    const res = await request(app)
      .put(`/api/programas/${clinica}/docentes`)
      .set('Authorization', admin)
      .send({ docenteIds: [await idDe(DNI.sosa)] });
    expect(res.status).toBe(404);
  });
});

describe('Programas como docente, desde el usuario', () => {
  it('al crear un docente se eligen sus programas y aparecen en el programa', async () => {
    const clinica = await programaId('Clínica Médica');
    const terapia = await programaId('Terapia Intensiva');
    const alta = await request(app)
      .post('/api/usuarios')
      .set('Authorization', admin)
      .send(datosUsuario(dniNuevo(), { programasDocente: [clinica, terapia] }));
    expect(alta.status).toBe(201);
    const detalle = await request(app).get(`/api/usuarios/${alta.body.id}`).set('Authorization', admin);
    expect(detalle.body.programasComoDocente.map((p: { id: number }) => p.id).sort()).toEqual(
      [clinica, terapia].sort(),
    );
    const programa = await request(app).get(`/api/programas/${terapia}`).set('Authorization', admin);
    expect(programa.body.docentes.map((d: { id: number }) => d.id)).toContain(alta.body.id);
  });

  it('al editar se cambian sus programas; sin rol Docente queda sin programas', async () => {
    const clinica = await programaId('Clínica Médica');
    const alta = await request(app)
      .post('/api/usuarios')
      .set('Authorization', admin)
      .send(datosUsuario(dniNuevo(), { programasDocente: [clinica] }));
    const id = alta.body.id;
    const datos = datosUsuario(alta.body.numeroDocumento, {
      roles: ['DOCENTE', 'ADMIN'],
      rolPrincipal: 'ADMIN',
      programasDocente: [clinica],
    });
    await request(app).put(`/api/usuarios/${id}`).set('Authorization', admin).send(datos);
    const sinRol = await request(app)
      .put(`/api/usuarios/${id}`)
      .set('Authorization', admin)
      .send({ ...datos, roles: ['ADMIN'], programasDocente: [clinica] });
    expect(sinRol.status).toBe(200);
    expect(sinRol.body.programasComoDocente).toEqual([]);
  });

  it('rechaza programas inexistentes', async () => {
    const res = await request(app)
      .post('/api/usuarios')
      .set('Authorization', admin)
      .send(datosUsuario(dniNuevo(), { programasDocente: [99999] }));
    expect(res.status).toBe(422);
  });
});

describe('Alta de residentes con su programa', () => {
  /** Crea un residente con el programa que va a cursar, como en la pantalla de alta. */
  async function altaResidente(
    programa: string,
    inscripcion: Record<string, unknown> = {},
    tipo: TipoPrograma = 'RESIDENCIA_BASICA',
  ) {
    return request(app)
      .post('/api/usuarios')
      .set('Authorization', admin)
      .send(
        datosUsuario(dniNuevo(), {
          roles: ['RESIDENTE'],
          rolPrincipal: 'RESIDENTE',
          inscripcion: {
            programaId: await programaId(programa, tipo),
            anioActual: '1',
            fechaInicio: '2026-09-01',
            fechaFinPrevista: '2030-08-31',
            ...inscripcion,
          },
        }),
      );
  }

  const trayectoria = async (id: number) =>
    (await request(app).get(`/api/usuarios/${id}`).set('Authorization', admin)).body.trayectoria as {
      inscripcionId: number;
      etiqueta: string;
      estado: string;
    }[];

  it('crea la persona y su inscripción; el R1 de Cardiología figura en Clínica Médica', async () => {
    const alta = await altaResidente('Cardiología');
    expect(alta.status).toBe(201);
    expect((await trayectoria(alta.body.id)).map((t) => t.etiqueta)).toEqual([
      'Cardiología — R1 en Clínica Médica',
    ]);
  });

  it('un residente sin programa no se puede dar de alta', async () => {
    const res = await request(app)
      .post('/api/usuarios')
      .set('Authorization', admin)
      .send(datosUsuario(dniNuevo(), { roles: ['RESIDENTE'], rolPrincipal: 'RESIDENTE' }));
    expect(res.status).toBe(400);
    expect(res.body.error.detalles[0].campo).toBe('inscripcion');
  });

  it('si el año no existe en el programa, no se crea ni la persona ni la inscripción', async () => {
    const dni = dniNuevo();
    const res = await request(app)
      .post('/api/usuarios')
      .set('Authorization', admin)
      .send(
        datosUsuario(dni, {
          roles: ['RESIDENTE'],
          rolPrincipal: 'RESIDENTE',
          inscripcion: {
            programaId: await programaId('Bioquímica'),
            anioActual: '4',
            fechaInicio: '2026-09-01',
            fechaFinPrevista: '2027-08-31',
          },
        }),
      );
    expect(res.status).toBe(422);
    expect(await prisma.usuario.count({ where: { numeroDocumento: dni } })).toBe(0);
  });

  it('el listado muestra la especialidad y filtra por programa', async () => {
    const alta = await altaResidente('Neurocirugía');
    const neuro = await programaId('Neurocirugía');
    const res = await request(app).get(`/api/usuarios?programaId=${neuro}`).set('Authorization', admin);
    const fila = res.body.items.find((u: { id: number }) => u.id === alta.body.id);
    expect(fila.especialidad).toBe('Neurocirugía');
    const sosa = (await request(app).get(`/api/usuarios?q=${DNI.sosa}`).set('Authorization', admin)).body
      .items[0];
    expect(sosa.especialidad).toBe('Clínica Médica');
  });

  it('no se puede iniciar otro programa con una inscripción activa; después de egresar, sí', async () => {
    const alta = await altaResidente('Clínica Médica', {
      fechaInicio: '2022-09-01',
      anioActual: '4',
      fechaFinPrevista: '2026-08-31',
    });
    const [primera] = await trayectoria(alta.body.id);
    const nuevoPrograma = async () =>
      request(app)
        .post('/api/inscripciones')
        .set('Authorization', admin)
        .send({
          residenteId: alta.body.id,
          programaId: await programaId('Hematología', 'RESIDENCIA_POSTBASICA'),
          anioActual: '1',
          fechaInicio: '2026-09-01',
          fechaFinPrevista: '2029-08-31',
        });
    expect((await nuevoPrograma()).status).toBe(409);

    await request(app)
      .post(`/api/inscripciones/${primera.inscripcionId}/egreso`)
      .set('Authorization', admin)
      .send({ fechaFinReal: '2026-08-31' })
      .expect(200);
    expect((await nuevoPrograma()).status).toBe(201);
    expect((await trayectoria(alta.body.id)).map((t) => t.estado)).toEqual(['EGRESADO', 'ACTIVA']);
  });

  it('el año no se cambia de a uno: no existe ese endpoint', async () => {
    const alta = await altaResidente('Pediatría');
    const [ins] = await trayectoria(alta.body.id);
    const res = await request(app)
      .patch(`/api/inscripciones/${ins.inscripcionId}/anio`)
      .set('Authorization', admin)
      .send({ anio: '2' });
    expect(res.status).toBe(404);
  });

  it('la baja exige motivo y fecha no futura, y queda en auditoría', async () => {
    const alta = await altaResidente('Pediatría');
    const [ins] = await trayectoria(alta.body.id);
    const baja = (cuerpo: object) =>
      request(app)
        .post(`/api/inscripciones/${ins.inscripcionId}/baja`)
        .set('Authorization', admin)
        .send(cuerpo);
    expect((await baja({ fecha: '2026-10-01', motivo: '' })).status).toBe(400);
    expect((await baja({ fecha: '2099-01-01', motivo: 'Renuncia' })).status).toBe(422);
    expect((await baja({ fecha: '2026-10-01', motivo: 'Renuncia personal' })).status).toBe(200);

    await bus.esperarPendientes();
    const fila = await prisma.auditoria.findFirst({
      where: { accion: 'INSCRIPCION_BAJA', entidadId: String(ins.inscripcionId) },
    });
    expect(fila).toMatchObject({ rolActivo: 'ADMIN', entidad: 'Inscripcion' });
  });
});

describe('Último perfil elegido', () => {
  it('el jefe de residentes vuelve a entrar con el último perfil que eligió', async () => {
    const token = await login(app, DNI.aguirre);
    await request(app)
      .put('/api/me/rol-activo')
      .set('Authorization', token)
      .send({ rol: 'DOCENTE' })
      .expect(204);
    const nuevaSesion = await login(app, DNI.aguirre);
    const perfil = await request(app).get('/api/me').set('Authorization', nuevaSesion);
    expect(perfil.body).toMatchObject({ rolPrincipal: 'RESIDENTE', rolInicial: 'DOCENTE' });
    await request(app)
      .put('/api/me/rol-activo')
      .set('Authorization', token)
      .send({ rol: 'RESIDENTE' })
      .expect(204);
  });

  it('no guarda un perfil que el usuario no tiene', async () => {
    const token = await login(app, DNI.benitez);
    const res = await request(app)
      .put('/api/me/rol-activo')
      .set('Authorization', token)
      .send({ rol: 'ADMIN' });
    expect(res.status).toBe(403);
  });
});

describe('Pendientes del inicio (GET /api/me/pendientes)', () => {
  it('residente: la R1 de Cardiología tiene una evaluación esperando su conformidad', async () => {
    const res = await request(app)
      .get('/api/me/pendientes')
      .set('Authorization', await login(app, DNI.benitez));
    expect(res.body).toEqual({ evaluacionesSinConformidad: 1, fichasSinFirmar: 0 });
  });

  it('docente: cuenta los registros a validar; el JR no valida registros', async () => {
    const sosa = await request(app)
      .get('/api/me/pendientes')
      .set('Authorization', await login(app, DNI.sosa));
    const jr = await request(app)
      .get('/api/me/pendientes')
      .set('Authorization', await login(app, DNI.aguirre))
      .set('X-Rol-Activo', 'DOCENTE');
    expect(sosa.body.registrosPendientes).toBeGreaterThan(0);
    expect(jr.body.registrosPendientes).toBe(0);
  });
});

describe('Correos (demo)', () => {
  it('el admin ve los correos enviados con el enlace', async () => {
    const res = await request(app).get('/api/correos').set('Authorization', admin);
    expect(res.status).toBe(200);
    expect(res.body[0]).toMatchObject({ transporte: 'DEMO', enlace: expect.stringContaining('token=') });
  });
});
