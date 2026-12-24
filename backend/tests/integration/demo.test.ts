import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { crearAppDePrueba, DNI } from './ayudantes';

describe('Demo pública', () => {
  it('sin DEMO_PUBLICA no existe /api/demo', async () => {
    const { app } = crearAppDePrueba();
    expect((await request(app).get('/api/demo/usuarios')).status).toBe(404);
    expect((await request(app).post('/api/demo/ingresar').send({ documento: DNI.admin })).status).toBe(404);
  });

  it('lista las personas del seed y entra sin contraseña', async () => {
    const { app } = crearAppDePrueba({ demoPublica: true });
    const lista = await request(app).get('/api/demo/usuarios');
    expect(lista.status).toBe(200);
    expect(lista.body[0]).toEqual({
      documento: DNI.admin,
      nombre: 'Laura Méndez',
      perfil: 'Administración (Docencia)',
    });
    expect(lista.body.find((u: { documento: string }) => u.documento === DNI.sosa).nombre).toBe(
      'Dr. Martín Sosa',
    );

    const ingreso = await request(app).post('/api/demo/ingresar').send({ documento: DNI.herrera });
    expect(ingreso.status).toBe(200);
    const yo = await request(app).get('/api/me').set('Authorization', `Bearer ${ingreso.body.token}`);
    expect(yo.status).toBe(200);
    expect(yo.body.apellidos).toBe('Herrera');
  });

  it('solo deja entrar a las personas de la lista', async () => {
    const { app } = crearAppDePrueba({ demoPublica: true });
    // Benítez existe en el seed pero no está en la lista de la demo
    expect((await request(app).post('/api/demo/ingresar').send({ documento: DNI.benitez })).status).toBe(404);
    expect((await request(app).post('/api/demo/ingresar').send({})).status).toBe(400);
  });

  it('sirve el frontend compilado y deja la API intacta', async () => {
    const carpeta = mkdtempSync(path.join(tmpdir(), 'frontend-'));
    writeFileSync(path.join(carpeta, 'index.html'), '<html>app</html>');
    const { app } = crearAppDePrueba({ carpetaFrontend: carpeta });
    const ruta = await request(app).get('/registros/5');
    expect(ruta.status).toBe(200);
    expect(ruta.text).toContain('app');
    expect((await request(app).get('/api/no-existe')).status).toBe(404);
  });
});
