import request from 'supertest';
import {
  crearAppDePrueba,
  darPerfilDocenteAlJefe,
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

describe('Avisos a residentes', () => {
  it('resume cuántos residentes tienen cada pendiente', async () => {
    const res = await request(app).get('/api/avisos').set('Authorization', admin);
    expect(res.body.map((r: { tipo: string }) => r.tipo)).toEqual([
      'ACTIVACION',
      'EVALUACIONES',
      'PRIVILEGIOS',
      'DOCENTE_EVALUACIONES',
      'DOCENTE_REGISTROS',
      'DOCENTE_PRIVILEGIOS',
    ]);
    expect(res.body[0].destinatarios).toBe('RESIDENTES');
    expect(res.body[3].destinatarios).toBe('DOCENTES');
    const evaluaciones = res.body.find((r: { tipo: string }) => r.tipo === 'EVALUACIONES');
    expect(evaluaciones.cantidad).toBeGreaterThanOrEqual(3); // Benítez, Domínguez y Herrera en el seed
  });

  it('evaluaciones: avisa, deja el correo con el enlace y no repite el mismo día', async () => {
    const benitez = await idDe(DNI.benitez);
    const lista = await request(app).get('/api/avisos/EVALUACIONES').set('Authorization', admin);
    expect(lista.body.find((d: { usuarioId: number }) => d.usuarioId === benitez)).toMatchObject({
      especialidad: 'Cardiología',
      pendiente: '1 evaluación: Turno Noviembre 2026',
    });

    const envio = await request(app)
      .post('/api/avisos/EVALUACIONES')
      .set('Authorization', admin)
      .send({ usuarioIds: [benitez] });
    expect(envio.body).toEqual({ enviados: 1, omitidos: [] });
    const correo = await prisma.correoEnviado.findFirstOrThrow({
      where: { usuarioId: benitez },
      orderBy: { id: 'desc' },
    });
    expect(correo).toMatchObject({
      asunto: 'Tenés evaluaciones para dar conformidad',
      enlace: 'http://localhost:4200/evaluaciones',
    });

    const otraVez = await request(app)
      .post('/api/avisos/EVALUACIONES')
      .set('Authorization', admin)
      .send({ usuarioIds: [benitez] });
    expect(otraVez.body).toEqual({
      enviados: 0,
      omitidos: [{ usuarioId: benitez, motivo: 'Ya se le avisó hoy' }],
    });
  });

  it('activación: solo residentes que nunca ingresaron, con un enlace nuevo', async () => {
    const dni = dniNuevo();
    const csv = `ESPECIALIDAD;CARGO;APELLIDOS Y NOMBRES;DNI;FECHA DE NACIMIENTO;CORREO ELECTRÓNICO;GÉNERO\nPediatría;R1;Nueva, Ana;${dni};01/01/1999;nueva.${dni}@ejemplo.com;F`;
    await request(app)
      .post('/api/usuarios/importacion')
      .set('Authorization', admin)
      .send({ contenido: csv })
      .expect(201);
    const id = await idDe(dni);

    const lista = await request(app).get('/api/avisos/ACTIVACION').set('Authorization', admin);
    const ids = lista.body.map((d: { usuarioId: number }) => d.usuarioId);
    expect(ids).toContain(id);
    expect(ids).not.toContain(await idDe(DNI.benitez));

    await request(app)
      .post('/api/avisos/ACTIVACION')
      .set('Authorization', admin)
      .send({ usuarioIds: [id] })
      .expect(200);
    expect(await prisma.tokenAcceso.count({ where: { usuarioId: id, tipo: 'ACTIVACION' } })).toBe(1);

    const historial = await request(app).get('/api/avisos/historial').set('Authorization', admin);
    expect(historial.body[0]).toMatchObject({
      tipo: 'ACTIVACION',
      usuario: { id },
      enviadoPor: { apellidos: 'Méndez' },
    });
  });

  it('privilegios: lista a quien tiene la ficha del ciclo sin firmar', async () => {
    const lista = await request(app).get('/api/avisos/PRIVILEGIOS').set('Authorization', admin);
    const fila = lista.body.find((d: { apellidos: string }) => d.apellidos === 'Herrera');
    expect(fila.pendiente).toBe('Ficha del ciclo 2026-2027');
    expect(lista.body.map((d: { apellidos: string }) => d.apellidos)).not.toContain('Castro');
  });
});

describe('Avisos a docentes', () => {
  interface Fila {
    usuarioId: number;
    especialidad: string;
    pendiente: string;
  }

  it('registros a validar: los docentes de los programas con pendientes, sin el JR', async () => {
    const [sosa, aguirre] = await Promise.all([idDe(DNI.sosa), idDe(DNI.aguirre)]);
    const lista = (await request(app).get('/api/avisos/DOCENTE_REGISTROS').set('Authorization', admin))
      .body as Fila[];
    const filaSosa = lista.find((d) => d.usuarioId === sosa)!;
    expect(filaSosa.especialidad).toContain('Clínica Médica');
    expect(filaSosa.pendiente).toMatch(/^\d+ registros? a validar: .*Clínica Médica \(\d+\)/);
    expect(lista.some((d) => d.usuarioId === aguirre)).toBe(false);
  });

  it('privilegios generales: al docente del programa con la matriz sin validar', async () => {
    const varela = await idDe(DNI.varela);
    const lista = (await request(app).get('/api/avisos/DOCENTE_PRIVILEGIOS').set('Authorization', admin))
      .body as Fila[];
    expect(lista.find((d) => d.usuarioId === varela)).toMatchObject({
      pendiente: 'Privilegios generales de Oftalmología',
    });
  });

  it('evaluaciones sin cargar: manda el correo al docente con el enlace a sus evaluaciones', async () => {
    const lista = (await request(app).get('/api/avisos/DOCENTE_EVALUACIONES').set('Authorization', admin))
      .body as Fila[];
    expect(lista.length).toBeGreaterThan(0);
    const destino = lista[0];
    expect(destino.pendiente).toMatch(/evaluaci(ón|ones) sin cargar/);
    const envio = await request(app)
      .post('/api/avisos/DOCENTE_EVALUACIONES')
      .set('Authorization', admin)
      .send({ usuarioIds: [destino.usuarioId] });
    expect(envio.body).toEqual({ enviados: 1, omitidos: [] });
    const correo = await prisma.correoEnviado.findFirstOrThrow({
      where: { usuarioId: destino.usuarioId },
      orderBy: { id: 'desc' },
    });
    expect(correo).toMatchObject({
      asunto: 'Tenés evaluaciones de desempeño para cargar',
      enlace: 'http://localhost:4200/evaluaciones',
    });
  });

  it('a un residente no se le manda un aviso de docente', async () => {
    const herrera = await idDe(DNI.herrera);
    const envio = await request(app)
      .post('/api/avisos/DOCENTE_REGISTROS')
      .set('Authorization', admin)
      .send({ usuarioIds: [herrera] });
    expect(envio.body).toEqual({
      enviados: 0,
      omitidos: [{ usuarioId: herrera, motivo: 'Ya no tiene este pendiente' }],
    });
  });
});
