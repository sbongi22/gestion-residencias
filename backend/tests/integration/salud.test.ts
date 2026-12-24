import request from 'supertest';
import { crearApp } from '../../src/app';
import type { PrismaClient } from '../../src/generated/prisma/client';

/** Capa HTTP sin base de datos: Prisma simulado. Los flujos con base real están en los otros tests de integración. */
function appCon(baseOk: boolean) {
  const prisma = {
    $queryRaw: baseOk
      ? jest.fn().mockResolvedValue([{ '?column?': 1 }])
      : jest.fn().mockRejectedValue(new Error()),
  } as unknown as PrismaClient;
  return crearApp({
    prisma,
    corsOrigenes: ['http://localhost:4200'],
    jwtSecreto: 'secreto-de-prueba-para-tests',
  }).app;
}

describe('GET /api/salud', () => {
  it('responde 200 con la base disponible', async () => {
    const res = await request(appCon(true)).get('/api/salud');
    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('ok');
  });

  it('responde 503 sin base', async () => {
    const res = await request(appCon(false)).get('/api/salud');
    expect(res.status).toBe(503);
  });
});

describe('Manejo de errores', () => {
  it('devuelve 404 con formato uniforme para rutas inexistentes', async () => {
    const res = await request(appCon(true)).get('/api/no-existe');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { codigo: 'RUTA_NO_ENCONTRADA', mensaje: 'No existe GET /api/no-existe' },
    });
  });

  it('agrega los encabezados de seguridad de helmet', async () => {
    const res = await request(appCon(true)).get('/api/salud');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('Swagger', () => {
  it('publica el documento OpenAPI', async () => {
    const res = await request(appCon(true)).get('/api/docs.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.1.0');
  });
});
