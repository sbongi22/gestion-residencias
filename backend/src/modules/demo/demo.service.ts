import type { ServicioJwt } from '../../shared/auth/seguridad';
import { AppError } from '../../shared/errors/app-error';
import type { Actor, BusEventos } from '../../shared/events/bus-eventos';
import { conTratamiento } from '../../shared/domain/tratamiento';
import type { DemoRepository } from './demo.repository';

/**
 * Personas del seed que se ofrecen para entrar sin contraseña en la demo pública,
 * con una línea que explica qué se puede probar con cada una.
 */
export const USUARIOS_DEMO_PUBLICA: { documento: string; perfil: string }[] = [
  { documento: '90000001', perfil: 'Administración (Docencia)' },
  { documento: '90000011', perfil: 'Docente de Clínica Médica' },
  { documento: '90000013', perfil: 'Docente de Oftalmología (matriz a validar)' },
  { documento: '90000012', perfil: 'Docente de Terapia Intensiva' },
  { documento: '90000021', perfil: 'Jefe de residentes de Clínica Médica' },
  { documento: '90000034', perfil: 'Residente de Clínica Médica, R2' },
  { documento: '90000035', perfil: 'Residente de Oftalmología, R2' },
  { documento: '90000032', perfil: 'Residente de Terapia Intensiva, R2' },
  { documento: '90000036', perfil: 'Residente con un programa terminado y otro en curso' },
  { documento: '90000042', perfil: 'Fellow de Cirugía de Hombro y Codo' },
];

export interface UsuarioDemo {
  documento: string;
  nombre: string;
  perfil: string;
}

/** Ingreso rápido de la demo pública: solo existe si DEMO_PUBLICA=true. */
export class DemoService {
  constructor(
    private readonly repositorio: DemoRepository,
    private readonly jwt: ServicioJwt,
    private readonly bus: BusEventos,
  ) {}

  async usuarios(): Promise<UsuarioDemo[]> {
    const documentos = USUARIOS_DEMO_PUBLICA.map((u) => u.documento);
    const encontrados = new Map(
      (await this.repositorio.activosPorDocumento(documentos)).map((u) => [u.numeroDocumento, u]),
    );
    return USUARIOS_DEMO_PUBLICA.flatMap(({ documento, perfil }) => {
      const u = encontrados.get(documento);
      if (!u) return [];
      return [{ documento, nombre: conTratamiento(u.tratamiento, `${u.nombres} ${u.apellidos}`), perfil }];
    });
  }

  async ingresar(documento: string, actor: Actor): Promise<{ token: string }> {
    const habilitado = USUARIOS_DEMO_PUBLICA.some((u) => u.documento === documento);
    const usuario = habilitado ? (await this.repositorio.activosPorDocumento([documento]))[0] : undefined;
    if (!usuario) throw AppError.noEncontrado('Usuario de demo');

    await this.repositorio.registrarAcceso(usuario.id);
    this.bus.emitir('accion.auditable', {
      actor: { ...actor, usuarioId: usuario.id },
      accion: 'LOGIN',
      entidad: 'Usuario',
      entidadId: usuario.id,
      detalle: { demo: true },
    });
    return { token: this.jwt.firmar(usuario.id) };
  }
}
