import request from 'supertest';
import {
  crearAppDePrueba,
  darPerfilDocenteAlJefe,
  datosUsuario,
  DNI,
  dniNuevo,
  login,
  PASSWORD_DEMO,
  prisma,
  quitarPerfilDocenteAlJefe,
} from './ayudantes';

const { app, bus } = crearAppDePrueba();

// Antes de cerrar la conexión, espera a los suscriptores (auditoría, fichas de privilegios)
beforeAll(darPerfilDocenteAlJefe);

afterAll(async () => {
  await bus.esperarPendientes();
  await quitarPerfilDocenteAlJefe();
  await prisma.$disconnect();
});

/** Token plano del último correo enviado a ese email (lo saca del enlace guardado en la bandeja demo). */
async function tokenDelUltimoCorreo(email: string): Promise<string> {
  const correo = await prisma.correoEnviado.findFirstOrThrow({
    where: { para: email },
    orderBy: { id: 'desc' },
  });
  return new URL(correo.enlace!).searchParams.get('token')!;
}

describe('POST /api/auth/login', () => {
  it('ingresa con DNI y contraseña, aunque escriba el DNI con puntos', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ documento: '90.000.001', password: PASSWORD_DEMO });
    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
  });

  it('responde lo mismo con contraseña incorrecta y con DNI inexistente', async () => {
    const malaClave = await request(app)
      .post('/api/auth/login')
      .send({ documento: DNI.admin, password: 'otra' });
    const inexistente = await request(app)
      .post('/api/auth/login')
      .send({ documento: '11111111', password: 'otra' });
    expect(malaClave.status).toBe(401);
    expect(inexistente.body).toEqual(malaClave.body);
  });

  it('deja registro de los intentos fallidos en la auditoría', async () => {
    await request(app).post('/api/auth/login').send({ documento: DNI.sosa, password: 'incorrecta' });
    await bus.esperarPendientes();
    const fila = await prisma.auditoria.findFirst({
      where: { accion: 'LOGIN_FALLIDO' },
      orderBy: { id: 'desc' },
    });
    expect(fila?.detalle).toEqual({ documento: DNI.sosa });
  });

  it('limita los intentos repetidos', async () => {
    const { app: conLimite } = crearAppDePrueba({ limiteIntentos: 2 });
    for (let i = 0; i < 2; i++) {
      await request(conLimite).post('/api/auth/login').send({ documento: DNI.admin, password: 'x' });
    }
    const res = await request(conLimite)
      .post('/api/auth/login')
      .send({ documento: DNI.admin, password: 'x' });
    expect(res.status).toBe(429);
  });
});

describe('Sesión y rol activo', () => {
  it('rechaza pedidos sin token o con token inválido', async () => {
    expect((await request(app).get('/api/me')).status).toBe(401);
    expect((await request(app).get('/api/me').set('Authorization', 'Bearer x.y.z')).status).toBe(401);
  });

  it('el jefe de residentes opera como residente o como docente', async () => {
    const token = await login(app, DNI.aguirre);
    const comoResidente = await request(app).get('/api/me/pendientes').set('Authorization', token);
    const comoDocente = await request(app)
      .get('/api/me/pendientes')
      .set('Authorization', token)
      .set('X-Rol-Activo', 'DOCENTE');
    expect(comoResidente.body).toHaveProperty('evaluacionesSinConformidad');
    expect(comoDocente.body).toHaveProperty('registrosPendientes');
  });

  it('el backend valida que el usuario tenga el rol que pide', async () => {
    const token = await login(app, DNI.aguirre);
    const res = await request(app).get('/api/me').set('Authorization', token).set('X-Rol-Activo', 'ADMIN');
    expect(res.status).toBe(403);
  });

  it('solo el admin entra a la administración', async () => {
    const token = await login(app, DNI.aguirre);
    const res = await request(app)
      .get('/api/usuarios')
      .set('Authorization', token)
      .set('X-Rol-Activo', 'DOCENTE');
    expect(res.status).toBe(403);
  });
});

describe('Activación de cuenta', () => {
  it('alta → mail con enlace → define contraseña → ingresa; el enlace no se reutiliza', async () => {
    const admin = await login(app, DNI.admin);
    const dni = dniNuevo();
    const alta = await request(app).post('/api/usuarios').set('Authorization', admin).send(datosUsuario(dni));
    expect(alta.status).toBe(201);
    expect(alta.body.estadoCuenta).toBe('PENDIENTE_ACTIVACION');

    // Antes de activar no puede ingresar
    expect(
      (await request(app).post('/api/auth/login').send({ documento: dni, password: 'Clave1234' })).status,
    ).toBe(401);

    const token = await tokenDelUltimoCorreo(alta.body.email);
    const consulta = await request(app).get(`/api/auth/token/${token}`);
    expect(consulta.body).toEqual({ tipo: 'ACTIVACION', nombres: 'Persona' });

    const activar = await request(app)
      .post('/api/auth/definir-password')
      .send({ token, password: 'Clave1234' });
    expect(activar.status).toBe(204);
    await login(app, dni, 'Clave1234');

    const reuso = await request(app)
      .post('/api/auth/definir-password')
      .send({ token, password: 'Otra12345' });
    expect(reuso.status).toBe(410);
  });

  it('exige una contraseña con letras y números', async () => {
    const res = await request(app)
      .post('/api/auth/definir-password')
      .send({ token: 'x'.repeat(43), password: '12345678' });
    expect(res.status).toBe(400);
  });

  it('rechaza enlaces vencidos', async () => {
    const admin = await login(app, DNI.admin);
    const alta = await request(app)
      .post('/api/usuarios')
      .set('Authorization', admin)
      .send(datosUsuario(dniNuevo()));
    const token = await tokenDelUltimoCorreo(alta.body.email);
    await prisma.tokenAcceso.updateMany({
      where: { usuarioId: alta.body.id },
      data: { expiraEn: new Date(Date.now() - 1000) },
    });
    expect((await request(app).get(`/api/auth/token/${token}`)).status).toBe(410);
  });
});

describe('Recuperación de contraseña', () => {
  it('muestra el email enmascarado y permite elegir una nueva contraseña', async () => {
    const admin = await login(app, DNI.admin);
    const dni = dniNuevo();
    const alta = await request(app).post('/api/usuarios').set('Authorization', admin).send(datosUsuario(dni));
    await request(app)
      .post('/api/auth/definir-password')
      .send({ token: await tokenDelUltimoCorreo(alta.body.email), password: 'Inicial123' });

    const pedido = await request(app).post('/api/auth/recuperar').send({ documento: dni });
    expect(pedido.body.emailEnmascarado).toBe('pr***@ejemplo***');

    const token = await tokenDelUltimoCorreo(alta.body.email);
    await request(app).post('/api/auth/definir-password').send({ token, password: 'Nueva1234' }).expect(204);
    expect(
      (await request(app).post('/api/auth/login').send({ documento: dni, password: 'Inicial123' })).status,
    ).toBe(401);
    await login(app, dni, 'Nueva1234');
  });

  it('con un DNI inexistente responde sin revelar nada', async () => {
    const res = await request(app).post('/api/auth/recuperar').send({ documento: '12345678' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ emailEnmascarado: null });
  });
});
