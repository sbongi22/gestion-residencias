import type { TipoTokenAcceso } from '../../generated/prisma/enums';
import {
  compararPassword,
  enmascararEmail,
  generarTokenAcceso,
  hashearPassword,
  hashToken,
  type ServicioJwt,
} from '../../shared/auth/seguridad';
import { AppError } from '../../shared/errors/app-error';
import type { Actor, BusEventos } from '../../shared/events/bus-eventos';
import type { MailSender } from '../correo/mail-sender';
import { correoActivacion, correoRecuperacion } from '../correo/plantillas-correo';
import type { AuthRepository } from './auth.repository';
import type { DefinirPasswordDto, LoginDto } from './auth.dto';

export const HORAS_VIGENCIA_ACTIVACION = 72;
export const MINUTOS_VIGENCIA_RECUPERACION = 60;

const CREDENCIALES_INVALIDAS = 'Documento o contraseña incorrectos';

export interface ResultadoLogin {
  token: string;
}

export class AuthService {
  constructor(
    private readonly repositorio: AuthRepository,
    private readonly jwt: ServicioJwt,
    private readonly mail: MailSender,
    private readonly bus: BusEventos,
    private readonly urlFrontend: string,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  async login({ documento, password }: LoginDto, actor: Actor): Promise<ResultadoLogin> {
    const usuario = await this.repositorio.buscarPorDocumento(documento);
    // Mismo mensaje para usuario inexistente, inactivo, sin activar o contraseña incorrecta.
    const valido =
      usuario?.activo && usuario.passwordHash
        ? await compararPassword(password, usuario.passwordHash)
        : false;
    if (!usuario || !valido) {
      this.bus.emitir('accion.auditable', {
        actor,
        accion: 'LOGIN_FALLIDO',
        entidad: 'Usuario',
        entidadId: usuario?.id,
        detalle: { documento },
      });
      throw AppError.noAutenticado(CREDENCIALES_INVALIDAS);
    }

    await this.repositorio.registrarAcceso(usuario.id);
    this.bus.emitir('accion.auditable', {
      actor: { ...actor, usuarioId: usuario.id },
      accion: 'LOGIN',
      entidad: 'Usuario',
      entidadId: usuario.id,
    });
    return { token: this.jwt.firmar(usuario.id) };
  }

  /** Genera el token de activación y envía el mail. Lo usan el alta y el reenvío desde el ABM. */
  async enviarActivacion(usuario: { id: number; email: string; nombres: string }): Promise<void> {
    const enlace = await this.crearEnlace(
      usuario.id,
      'ACTIVACION',
      HORAS_VIGENCIA_ACTIVACION * 60,
      'activar',
    );
    await this.mail.enviar(correoActivacion(usuario, enlace, HORAS_VIGENCIA_ACTIVACION));
  }

  /** "Olvidé mi contraseña": responde igual exista o no el documento, salvo el email enmascarado. */
  async solicitarRecuperacion(documento: string, actor: Actor): Promise<{ emailEnmascarado: string | null }> {
    const usuario = await this.repositorio.buscarPorDocumento(documento);
    if (!usuario?.activo) return { emailEnmascarado: null };

    const enlace = await this.crearEnlace(
      usuario.id,
      'RECUPERACION',
      MINUTOS_VIGENCIA_RECUPERACION,
      'restablecer',
    );
    await this.mail.enviar(correoRecuperacion(usuario, enlace, MINUTOS_VIGENCIA_RECUPERACION));
    this.bus.emitir('accion.auditable', {
      actor,
      accion: 'RECUPERACION_SOLICITADA',
      entidad: 'Usuario',
      entidadId: usuario.id,
    });
    return { emailEnmascarado: enmascararEmail(usuario.email) };
  }

  /** Valida un enlace antes de mostrar el formulario (para avisar si venció). */
  async consultarToken(token: string): Promise<{ tipo: TipoTokenAcceso; nombres: string }> {
    const vigente = await this.tokenVigente(token);
    return { tipo: vigente.tipo, nombres: vigente.usuario.nombres };
  }

  /** Activación de cuenta o restablecimiento: define la contraseña con un token de un solo uso. */
  async definirPassword({ token, password }: DefinirPasswordDto, actor: Actor): Promise<void> {
    const vigente = await this.tokenVigente(token);
    const hash = await hashearPassword(password);
    try {
      await this.repositorio.usarTokenYDefinirPassword(vigente.id, vigente.usuario.id, hash);
    } catch (e) {
      if (e instanceof Error && e.message === 'TOKEN_YA_USADO') throw this.enlaceInvalido();
      throw e;
    }
    this.bus.emitir('accion.auditable', {
      actor: { ...actor, usuarioId: vigente.usuario.id },
      accion: vigente.tipo === 'ACTIVACION' ? 'CUENTA_ACTIVADA' : 'PASSWORD_RESTABLECIDA',
      entidad: 'Usuario',
      entidadId: vigente.usuario.id,
    });
  }

  private async crearEnlace(usuarioId: number, tipo: TipoTokenAcceso, minutos: number, ruta: string) {
    const { token, hash } = generarTokenAcceso();
    const expiraEn = new Date(this.ahora().getTime() + minutos * 60_000);
    await this.repositorio.crearToken(usuarioId, tipo, hash, expiraEn);
    return `${this.urlFrontend.replace(/\/$/, '')}/${ruta}?token=${token}`;
  }

  private async tokenVigente(token: string) {
    const encontrado = await this.repositorio.buscarToken(hashToken(token));
    if (
      !encontrado ||
      encontrado.usadoEn ||
      encontrado.expiraEn <= this.ahora() ||
      !encontrado.usuario.activo
    ) {
      throw this.enlaceInvalido();
    }
    return encontrado;
  }

  private enlaceInvalido() {
    return new AppError(
      410,
      'ENLACE_INVALIDO',
      'El enlace ya se usó o venció. Pedí uno nuevo desde "Olvidé mi contraseña" o a Docencia.',
    );
  }
}
