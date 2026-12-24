import request from 'supertest';
import { crearAppDePrueba, DNI, login, prisma } from './ayudantes';

const { app, bus } = crearAppDePrueba();
let admin: string;

beforeAll(async () => {
  admin = await login(app, DNI.admin);
});
afterAll(async () => {
  await bus.esperarPendientes();
  await prisma.$disconnect();
});

const get = (url: string, token: string) => request(app).get(url).set('Authorization', token);

describe('Evaluaciones impresas para el legajo', () => {
  it('Docencia la imprime: queda marcada; si la baja el residente, no', async () => {
    const cerrada = await prisma.evaluacion.findFirstOrThrow({
      where: { estado: 'EVALUACION_CERRADA', fechaImpresion: null },
      include: { inscripcion: { include: { residente: true } } },
    });
    const residente = await login(app, cerrada.inscripcion.residente.numeroDocumento);
    expect((await get(`/api/mis-evaluaciones/${cerrada.id}/pdf`, residente)).status).toBe(200);
    expect(
      (await prisma.evaluacion.findUniqueOrThrow({ where: { id: cerrada.id } })).fechaImpresion,
    ).toBeNull();

    expect((await get(`/api/listados/evaluaciones/${cerrada.id}/pdf`, admin)).status).toBe(200);
    const marcada = await prisma.evaluacion.findUniqueOrThrow({ where: { id: cerrada.id } });
    expect(marcada.fechaImpresion).not.toBeNull();

    // Volver a imprimirla conserva la primera fecha
    await get(`/api/listados/evaluaciones/${cerrada.id}/pdf`, admin);
    expect((await prisma.evaluacion.findUniqueOrThrow({ where: { id: cerrada.id } })).fechaImpresion).toEqual(
      marcada.fechaImpresion,
    );

    // El listado la muestra como impresa y no figura entre las que faltan
    const impresas = await get('/api/listados/evaluaciones?impresion=SI&porPagina=100', admin);
    expect(
      impresas.body.evaluaciones.find((e: { id: number }) => e.id === cerrada.id).fechaImpresion,
    ).toBeTruthy();
    const faltan = await get('/api/listados/evaluaciones?impresion=NO&porPagina=100', admin);
    expect(faltan.body.evaluaciones.some((e: { id: number }) => e.id === cerrada.id)).toBe(false);
    expect(
      faltan.body.evaluaciones.every(
        (e: { estado: string; fechaImpresion: string | null }) =>
          e.estado === 'EVALUACION_CERRADA' && e.fechaImpresion === null,
      ),
    ).toBe(true);

    // Desmarcarla la devuelve a "sin imprimir"
    const desmarcar = await request(app)
      .delete(`/api/listados/evaluaciones/${cerrada.id}/impresion`)
      .set('Authorization', admin);
    expect(desmarcar.status).toBe(200);
    expect(
      (await prisma.evaluacion.findUniqueOrThrow({ where: { id: cerrada.id } })).fechaImpresion,
    ).toBeNull();
    const otraVez = await request(app)
      .delete(`/api/listados/evaluaciones/${cerrada.id}/impresion`)
      .set('Authorization', admin);
    expect(otraVez.status).toBe(422);
  });

  it('una enviada sin conformidad se imprime pero no queda marcada (no va al legajo)', async () => {
    const enviada = await prisma.evaluacion.findFirstOrThrow({
      where: { estado: 'DOCENTE_CARGO_EVALUACION' },
    });
    expect((await get(`/api/listados/evaluaciones/${enviada.id}/pdf`, admin)).status).toBe(200);
    expect(
      (await prisma.evaluacion.findUniqueOrThrow({ where: { id: enviada.id } })).fechaImpresion,
    ).toBeNull();
  });

  it('imprimir las que faltan marca todas las cerradas de una vez', async () => {
    const faltaban = await prisma.evaluacion.count({
      where: { estado: 'EVALUACION_CERRADA', fechaImpresion: null },
    });
    expect(faltaban).toBeGreaterThan(0);
    const pdf = await get('/api/listados/evaluaciones/imprimir?impresion=NO', admin);
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect(
      await prisma.evaluacion.count({ where: { estado: 'EVALUACION_CERRADA', fechaImpresion: null } }),
    ).toBe(0);
    const nada = await get('/api/listados/evaluaciones/imprimir?impresion=NO', admin);
    expect(nada.status).toBe(422);
  });
});
