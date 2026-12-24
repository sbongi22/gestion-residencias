import type { UsuarioDto } from '../../src/modules/usuarios/usuarios.dto';
import type { UsuarioDetalle, UsuariosRepository } from '../../src/modules/usuarios/usuarios.repository';
import {
  UsuariosService,
  type EnviadorActivacion,
  type PreparadorInscripcion,
} from '../../src/modules/usuarios/usuarios.service';
import { BusEventos } from '../../src/shared/events/bus-eventos';

const actorAdmin = { usuarioId: 1, rolActivo: 'ADMIN' as const };

const datos: UsuarioDto = {
  tipoDocumento: 'DNI',
  numeroDocumento: '30111222',
  apellidos: 'Pérez',
  nombres: 'Ana',
  genero: 'FEMENINO',
  tratamiento: 'Dra.',
  matriculaNacional: null,
  numeroProfesional: null,
  cuil: null,
  fechaNacimiento: new Date('1995-01-01T00:00:00Z'),
  nacionalidad: 'Argentina',
  email: 'ana@ejemplo.com',
  telefono: null,
  roles: ['RESIDENTE'],
  rolPrincipal: 'RESIDENTE',
  programasDocente: [],
};

function detalle(extra: Partial<UsuarioDetalle> = {}): UsuarioDetalle {
  return {
    id: 7,
    tipoDocumento: 'DNI',
    numeroDocumento: '30111222',
    apellidos: 'Pérez',
    nombres: 'Ana',
    email: 'ana@ejemplo.com',
    activo: true,
    activadoEn: null,
    roles: [{ rol: 'RESIDENTE', esPrincipal: true }],
    genero: 'FEMENINO',
    tratamiento: 'Dra.',
    matriculaNacional: null,
    numeroProfesional: null,
    cuil: null,
    fechaNacimiento: new Date(),
    nacionalidad: 'Argentina',
    telefono: null,
    ultimoAcceso: null,
    creadoEn: new Date(),
    programasComoDocente: [],
    inscripciones: [],
    ...extra,
  };
}

function armar() {
  const repo: jest.Mocked<UsuariosRepository> = {
    listar: jest.fn(),
    detalle: jest.fn().mockResolvedValue(detalle()),
    idPorDocumento: jest.fn().mockResolvedValue(null),
    crear: jest.fn().mockResolvedValue({ ...detalle(), inscripcionId: null }),
    actualizar: jest.fn(),
    cambiarActivo: jest.fn(),
    programasActivos: jest.fn(async (ids: number[]) => ids),
    tieneInscripcionActiva: jest.fn().mockResolvedValue(false),
  };
  const activacion: jest.Mocked<EnviadorActivacion> = { enviarActivacion: jest.fn() };
  const inscripciones: jest.Mocked<PreparadorInscripcion> = {
    prepararInscripcionInicial: jest.fn(async (d) => ({ ...d, cicloIngresoId: 3, cohorte: 2026 })),
  };
  const bus = new BusEventos();
  const emitir = jest.spyOn(bus, 'emitir');
  return {
    servicio: new UsuariosService(repo, activacion, inscripciones, bus),
    repo,
    activacion,
    inscripciones,
    emitir,
  };
}

describe('UsuariosService', () => {
  it('al dar de alta envía el mail de activación', async () => {
    const { servicio, activacion } = armar();
    const creado = await servicio.crear({ persona: datos, inscripcion: null }, actorAdmin);
    expect(activacion.enviarActivacion).toHaveBeenCalledWith({
      id: 7,
      email: 'ana@ejemplo.com',
      nombres: 'Ana',
    });
    expect(creado.estadoCuenta).toBe('PENDIENTE_ACTIVACION');
  });

  it('el residente se crea junto con el programa que va a cursar', async () => {
    const { servicio, repo, emitir } = armar();
    repo.crear.mockResolvedValue({ ...detalle(), inscripcionId: 44 });
    const inscripcion = {
      programaId: 2,
      anioActual: '1',
      fechaInicio: new Date('2026-09-01T00:00:00Z'),
      fechaFinPrevista: new Date('2030-08-31T00:00:00Z'),
    };
    await servicio.crear({ persona: datos, inscripcion }, actorAdmin);
    expect(repo.crear).toHaveBeenCalledWith(datos, { ...inscripcion, cicloIngresoId: 3, cohorte: 2026 });
    expect(emitir).toHaveBeenCalledWith('inscripcion.creada', { inscripcionId: 44 });
  });

  it('si el programa no es válido no crea a la persona', async () => {
    const { servicio, repo, inscripciones } = armar();
    inscripciones.prepararInscripcionInicial.mockRejectedValue(new Error('programa inactivo'));
    const inscripcion = {
      programaId: 2,
      anioActual: '9',
      fechaInicio: new Date(),
      fechaFinPrevista: new Date(),
    };
    await expect(servicio.crear({ persona: datos, inscripcion }, actorAdmin)).rejects.toThrow();
    expect(repo.crear).not.toHaveBeenCalled();
  });

  it('la especialidad es el programa que cursa, o los que enseña si es docente', async () => {
    const { servicio, repo } = armar();
    repo.listar.mockResolvedValue({
      total: 2,
      items: [
        {
          ...detalle({ id: 1 }),
          inscripciones: [{ programa: { nombre: 'Nutrición', tipo: 'FELLOWSHIP' } }],
          programasComoDocente: [],
        },
        {
          ...detalle({ id: 2 }),
          inscripciones: [],
          programasComoDocente: [
            { programa: { nombre: 'Clínica Médica' } },
            { programa: { nombre: 'Pediatría' } },
          ],
        },
      ],
    });
    const r = await servicio.listar({ pagina: 1, porPagina: 20, activo: undefined });
    expect(r.items.map((u) => u.especialidad)).toEqual([
      'Fellowship de Nutrición',
      'Clínica Médica, Pediatría',
    ]);
  });

  it('rechaza un documento que ya usa otra persona', async () => {
    const { servicio, repo } = armar();
    repo.idPorDocumento.mockResolvedValue(99);
    await expect(servicio.crear({ persona: datos, inscripcion: null }, actorAdmin)).rejects.toMatchObject({
      status: 409,
    });
    expect(repo.crear).not.toHaveBeenCalled();
  });

  it('permite guardar sin cambiar el propio documento', async () => {
    const { servicio, repo } = armar();
    repo.idPorDocumento.mockResolvedValue(7);
    await servicio.actualizar(7, datos, actorAdmin);
    expect(repo.actualizar).toHaveBeenCalled();
  });

  it('no quita el rol Residente si tiene una inscripción activa', async () => {
    const { servicio, repo } = armar();
    repo.tieneInscripcionActiva.mockResolvedValue(true);
    const sinResidente = { ...datos, roles: ['DOCENTE' as const], rolPrincipal: 'DOCENTE' as const };
    await expect(servicio.actualizar(7, sinResidente, actorAdmin)).rejects.toMatchObject({ status: 422 });
  });

  it('no deja que un admin se quite su propio rol de admin', async () => {
    const { servicio, repo } = armar();
    repo.detalle.mockResolvedValue(detalle({ id: 1, roles: [{ rol: 'ADMIN', esPrincipal: true }] }));
    const sinAdmin = { ...datos, roles: ['DOCENTE' as const], rolPrincipal: 'DOCENTE' as const };
    await expect(servicio.actualizar(1, sinAdmin, actorAdmin)).rejects.toMatchObject({ status: 422 });
  });

  it('no reenvía la activación a quien ya activó su cuenta', async () => {
    const { servicio, repo, activacion } = armar();
    repo.detalle.mockResolvedValue(detalle({ activadoEn: new Date() }));
    await expect(servicio.reenviarActivacion(7, actorAdmin)).rejects.toMatchObject({ status: 422 });
    expect(activacion.enviarActivacion).not.toHaveBeenCalled();
  });
});
