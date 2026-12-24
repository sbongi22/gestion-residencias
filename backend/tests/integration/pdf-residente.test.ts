import request from 'supertest';
import { crearAppDePrueba, DNI, login, prisma } from './ayudantes';

const { app, bus } = crearAppDePrueba();
let castro: string;
let benitez: string;

beforeAll(async () => {
  [castro, benitez] = await Promise.all([login(app, DNI.castro), login(app, DNI.benitez)]);
});
afterAll(async () => {
  await bus.esperarPendientes();
  await prisma.$disconnect();
});

const get = (url: string, token: string) => request(app).get(url).set('Authorization', token);

describe('El residente descarga sus PDF', () => {
  it('un registro propio, en cualquier estado; uno ajeno no existe', async () => {
    const propio = await prisma.registroProcedimiento.findFirstOrThrow({
      where: { residente: { numeroDocumento: DNI.castro } },
    });
    const res = await get(`/api/registros/${propio.id}/pdf`, castro);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['content-disposition']).toContain(`registro-${propio.numero}.pdf`);
    expect((await get(`/api/registros/${propio.id}/pdf`, benitez)).status).toBe(404);
  });

  it('una evaluación propia recién cuando está cerrada', async () => {
    const cerrada = await prisma.evaluacion.findFirstOrThrow({
      where: { estado: 'EVALUACION_CERRADA' },
      include: { inscripcion: { include: { residente: true } } },
    });
    const duenio = await login(app, cerrada.inscripcion.residente.numeroDocumento);
    const ok = await get(`/api/mis-evaluaciones/${cerrada.id}/pdf`, duenio);
    expect(ok.status).toBe(200);
    expect(ok.headers['content-type']).toContain('application/pdf');
    const ajena = cerrada.inscripcion.residente.numeroDocumento === DNI.castro ? benitez : castro;
    expect((await get(`/api/mis-evaluaciones/${cerrada.id}/pdf`, ajena)).status).toBe(404);

    const enviada = await prisma.evaluacion.findFirstOrThrow({
      where: {
        estado: 'DOCENTE_CARGO_EVALUACION',
        inscripcion: { residente: { numeroDocumento: DNI.benitez } },
      },
    });
    expect((await get(`/api/mis-evaluaciones/${enviada.id}/pdf`, benitez)).status).toBe(422);
  });
});
