import type { NextFunction, Request, Response } from 'express';
import { enmascararEmail, REGLA_PASSWORD, ServicioJwt } from '../../src/shared/auth/seguridad';
import { etiquetaInscripcion } from '../../src/shared/domain/etiqueta-inscripcion';
import { fecha } from '../../src/shared/domain/fechas';
import { autenticar, requiereRol, type FuenteUsuarios } from '../../src/shared/middlewares/autenticacion';

const jwt = new ServicioJwt('secreto-de-prueba-123', '1h');

const usuarios: FuenteUsuarios = {
  buscarParaAutenticar: async (id) => ({
    id,
    activo: true,
    roles: [
      { rol: 'RESIDENTE', esPrincipal: true },
      { rol: 'DOCENTE', esPrincipal: false },
    ],
  }),
};

function request(token?: string, rol?: string): Request {
  const headers: Record<string, string> = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (rol) headers['x-rol-activo'] = rol;
  return { headers, header: (n: string) => headers[n.toLowerCase()] } as unknown as Request;
}

async function ejecutar(req: Request) {
  const next = jest.fn() as unknown as NextFunction;
  await autenticar(jwt, usuarios)(req, {} as Response, next);
  return req;
}

describe('middleware autenticar', () => {
  it('sin encabezado X-Rol-Activo usa el rol principal', async () => {
    const req = await ejecutar(request(jwt.firmar(5)));
    expect(req.auth).toEqual({ usuarioId: 5, roles: ['RESIDENTE', 'DOCENTE'], rolActivo: 'RESIDENTE' });
  });

  it('acepta un rol que el usuario tiene', async () => {
    const req = await ejecutar(request(jwt.firmar(5), 'docente'));
    expect(req.auth?.rolActivo).toBe('DOCENTE');
  });

  it('rechaza un rol que el usuario no tiene', async () => {
    await expect(ejecutar(request(jwt.firmar(5), 'ADMIN'))).rejects.toMatchObject({ status: 403 });
  });

  it('rechaza tokens firmados con otro secreto', async () => {
    const ajeno = new ServicioJwt('otro-secreto-distinto', '1h').firmar(5);
    await expect(ejecutar(request(ajeno))).rejects.toMatchObject({ status: 401 });
  });

  it('requiereRol mira el rol activo', () => {
    const req = {
      auth: { usuarioId: 5, roles: ['RESIDENTE', 'DOCENTE'], rolActivo: 'RESIDENTE' },
    } as Request;
    expect(() => requiereRol('DOCENTE')(req, {} as Response, jest.fn())).toThrow();
  });
});

describe('utilidades', () => {
  it('enmascara el email', () => {
    expect(enmascararEmail('benitez@ejemplo.com')).toBe('be***@ejemplo***');
  });

  it.each([
    ['Clave123', true],
    ['clave', false],
    ['12345678', false],
    ['abcdefgh', false],
  ])('regla de contraseña: %s → %s', (password, esperado) => {
    expect(REGLA_PASSWORD.valida(password)).toBe(esperado);
  });

  it('etiqueta de un programa finalizado y de un fellowship en curso', () => {
    const base = {
      fechaInicio: fecha('2022-09-01'),
      fechaFinPrevista: fecha('2026-08-31'),
      fechaFinReal: fecha('2026-08-31'),
    };
    const programa = { id: 1, programaBaseId: null, aniosEnProgramaBase: 1, programaBase: null };
    expect(
      etiquetaInscripcion({
        ...base,
        estado: 'EGRESADO',
        anioActual: '4',
        programa: { ...programa, nombre: 'Clínica Médica', tipo: 'RESIDENCIA_BASICA' },
      }),
    ).toBe('Clínica Médica (2022–2026)');
    expect(
      etiquetaInscripcion({
        ...base,
        estado: 'ACTIVA',
        anioActual: '2',
        programa: { ...programa, nombre: 'Nutrición', tipo: 'FELLOWSHIP' },
      }),
    ).toBe('Fellowship de Nutrición — 2°');
  });
});
