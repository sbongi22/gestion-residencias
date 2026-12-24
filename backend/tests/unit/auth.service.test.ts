import type { AuthRepository, UsuarioCredenciales } from '../../src/modules/auth/auth.repository';
import { AuthService } from '../../src/modules/auth/auth.service';
import type { MailSender } from '../../src/modules/correo/mail-sender';
import { hashearPassword, hashToken, ServicioJwt } from '../../src/shared/auth/seguridad';
import { AppError } from '../../src/shared/errors/app-error';
import { BusEventos } from '../../src/shared/events/bus-eventos';

const actor = { usuarioId: null, rolActivo: null };
const AHORA = new Date('2026-11-24T12:00:00Z');

function armar(usuario: Partial<UsuarioCredenciales> | null = {}) {
  const repo: jest.Mocked<AuthRepository> = {
    buscarPorDocumento: jest.fn(),
    buscarParaAutenticar: jest.fn(),
    registrarAcceso: jest.fn(),
    crearToken: jest.fn(),
    buscarToken: jest.fn(),
    usarTokenYDefinirPassword: jest.fn(),
  };
  repo.buscarPorDocumento.mockResolvedValue(
    usuario && {
      id: 7,
      nombres: 'Ana',
      email: 'ana.perez@ejemplo.com',
      activo: true,
      passwordHash: null,
      activadoEn: null,
      roles: [{ rol: 'RESIDENTE', esPrincipal: true }],
      ...usuario,
    },
  );
  const mail: jest.Mocked<MailSender> = { transporte: 'DEMO', enviar: jest.fn() };
  const bus = new BusEventos();
  const emitir = jest.spyOn(bus, 'emitir');
  const servicio = new AuthService(
    repo,
    new ServicioJwt('secreto-de-prueba-123', '1h'),
    mail,
    bus,
    'http://front',
    () => AHORA,
  );
  return { servicio, repo, mail, emitir };
}

describe('AuthService.login', () => {
  it('devuelve un token y registra el acceso si la contraseña es correcta', async () => {
    const { servicio, repo } = armar({ passwordHash: await hashearPassword('Clave123') });
    const r = await servicio.login({ documento: '30111222', password: 'Clave123' }, actor);
    expect(r.token).toEqual(expect.any(String));
    expect(repo.registrarAcceso).toHaveBeenCalledWith(7);
  });

  it.each([
    ['usuario inexistente', null],
    ['cuenta sin activar', { passwordHash: null }],
    ['usuario desactivado', { activo: false }],
  ])('rechaza con el mismo mensaje: %s', async (_caso, usuario) => {
    const hash = await hashearPassword('Clave123');
    const { servicio, emitir } = armar(usuario === null ? null : { passwordHash: hash, ...usuario });
    await expect(servicio.login({ documento: '1', password: 'Clave123' }, actor)).rejects.toMatchObject({
      status: 401,
      message: 'Documento o contraseña incorrectos',
    });
    expect(emitir).toHaveBeenCalledWith(
      'accion.auditable',
      expect.objectContaining({ accion: 'LOGIN_FALLIDO' }),
    );
  });
});

describe('AuthService activación y recuperación', () => {
  it('el enlace de activación vence en 72 horas y en la base se guarda solo el hash', async () => {
    const { servicio, repo, mail } = armar();
    await servicio.enviarActivacion({ id: 7, email: 'ana@ejemplo.com', nombres: 'Ana' });

    const [usuarioId, tipo, hash, expira] = repo.crearToken.mock.calls[0];
    const enlace = mail.enviar.mock.calls[0][0].enlace!;
    const token = new URL(enlace).searchParams.get('token')!;
    expect({ usuarioId, tipo }).toEqual({ usuarioId: 7, tipo: 'ACTIVACION' });
    expect(enlace).toMatch(/^http:\/\/front\/activar\?token=/);
    expect(hash).toBe(hashToken(token));
    expect(hash).not.toBe(token);
    expect(expira.getTime() - AHORA.getTime()).toBe(72 * 3600_000);
  });

  it('la recuperación devuelve el email enmascarado', async () => {
    const { servicio } = armar({ activadoEn: AHORA });
    await expect(servicio.solicitarRecuperacion('30111222', actor)).resolves.toEqual({
      emailEnmascarado: 'an***@ejemplo***',
    });
  });

  it('la recuperación no envía nada si el usuario no existe', async () => {
    const { servicio, mail } = armar(null);
    await expect(servicio.solicitarRecuperacion('1', actor)).resolves.toEqual({ emailEnmascarado: null });
    expect(mail.enviar).not.toHaveBeenCalled();
  });

  it.each([
    ['usado', { usadoEn: AHORA }],
    ['vencido', { expiraEn: new Date(AHORA.getTime() - 1) }],
  ])('no acepta un token %s', async (_caso, cambios) => {
    const { servicio, repo } = armar();
    repo.buscarToken.mockResolvedValue({
      id: 1,
      tipo: 'ACTIVACION',
      expiraEn: new Date(AHORA.getTime() + 60_000),
      usadoEn: null,
      usuario: { id: 7, nombres: 'Ana', apellidos: 'Pérez', activo: true },
      ...cambios,
    });
    const error = await servicio
      .definirPassword({ token: 't'.repeat(43), password: 'Clave123' }, actor)
      .catch((e) => e);
    expect(error).toBeInstanceOf(AppError);
    expect(error.status).toBe(410);
    expect(repo.usarTokenYDefinirPassword).not.toHaveBeenCalled();
  });
});
