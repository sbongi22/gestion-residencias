import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ConstanciasService } from '../../src/modules/constancias/constancias.service';
import type { ConstanciasRepository } from '../../src/modules/constancias/constancias.repository';
import { BusEventos } from '../../src/shared/events/bus-eventos';

const actor = { usuarioId: 1, rolActivo: 'ADMIN' as const };

function inscripcion(estado: 'ACTIVA' | 'EGRESADO' | 'BAJA', fechaFinReal: Date | null = null) {
  return {
    id: 7,
    residenteId: 3,
    estado,
    anioActual: '2',
    fechaInicio: new Date('2024-09-01T00:00:00Z'),
    fechaFinPrevista: new Date('2028-08-31T00:00:00Z'),
    fechaFinReal,
    residente: {
      apellidos: 'Pérez',
      nombres: 'Ana',
      numeroDocumento: '30111222',
      matriculaNacional: null,
      tratamiento: 'Dra.',
      genero: 'FEMENINO' as const,
    },
    programa: {
      id: 1,
      nombre: 'Clínica Médica',
      tipo: 'RESIDENCIA_BASICA' as const,
      programaBaseId: null,
      aniosEnProgramaBase: 1,
      denominacionConstancia: 'el Programa de Residencias Médicas del Servicio de Clínica Médica',
      programaBase: null,
    },
  };
}

function repositorio(ins: ReturnType<typeof inscripcion>) {
  const emitir = jest.fn().mockResolvedValue({ id: 50, numero: 4 });
  const actualizarConfiguracion = jest.fn().mockResolvedValue({});
  const repo = {
    inscripcion: jest.fn().mockResolvedValue(ins),
    emitir,
    actualizarConfiguracion,
    configuracion: jest.fn().mockResolvedValue({
      plantillaConstancia: '{tratamientoConArticulo} {apellidos}{matricula}; {verbo} hasta el {fechaFin}.',
      formatoFechaConstancia: 'LETRAS',
      nombreJefeDocencia: 'Dra. Jefa',
      cargoJefeDocencia: 'Jefa de Docencia',
      firmaJefeDocenciaPath: null,
    }),
  } as unknown as ConstanciasRepository;
  return { repo, emitir, actualizarConfiguracion };
}

describe('ConstanciasService', () => {
  it('no emite constancias de un programa dado de baja', async () => {
    const { repo, emitir } = repositorio(inscripcion('BAJA'));
    await expect(
      new ConstanciasService(repo, new BusEventos()).emitirDesdeAdmin(7, actor),
    ).rejects.toMatchObject({
      status: 422,
    });
    expect(emitir).not.toHaveBeenCalled();
  });

  it('arma el texto sin M.N. si no tiene y guarda la foto del firmante', async () => {
    const { repo, emitir } = repositorio(inscripcion('ACTIVA'));
    const r = await new ConstanciasService(repo, new BusEventos()).emitirDesdeAdmin(7, actor);
    expect(r).toEqual({ id: 50, numero: 4 });
    expect(emitir).toHaveBeenCalledWith(
      expect.objectContaining({
        residenteId: 3,
        emitidaPorId: 1,
        contenido: 'la Dra. Pérez; se encuentra llevando a cabo hasta el 31 de agosto de 2028.',
        firmante: 'Dra. Jefa',
        cargoFirmante: 'Jefa de Docencia',
      }),
    );
  });

  it('egresado sin fecha real de egreso: no la emite', async () => {
    const { repo } = repositorio(inscripcion('EGRESADO'));
    await expect(
      new ConstanciasService(repo, new BusEventos()).emitirDesdeAdmin(7, actor),
    ).rejects.toMatchObject({
      status: 422,
    });
  });

  it('guarda la firma solo si es una imagen PNG/JPG real de hasta 500 KB', async () => {
    const { repo, actualizarConfiguracion } = repositorio(inscripcion('ACTIVA'));
    const s = new ConstanciasService(repo, new BusEventos());
    const carpeta = mkdtempSync(path.join(tmpdir(), 'firma-'));
    const falsa = `data:image/png;base64,${Buffer.from('no es png').toString('base64')}`;
    await expect(s.guardarFirma(falsa, actor, carpeta)).rejects.toMatchObject({ status: 400 });

    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(20),
    ]);
    const grande = Buffer.concat([png, Buffer.alloc(600 * 1024)]);
    await expect(
      s.guardarFirma(`data:image/png;base64,${grande.toString('base64')}`, actor, carpeta),
    ).rejects.toMatchObject({
      status: 400,
    });
    await s
      .guardarFirma(`data:image/png;base64,${png.toString('base64')}`, actor, carpeta)
      .catch(() => undefined);
    expect(readdirSync(carpeta)).toHaveLength(1);
    expect(actualizarConfiguracion).toHaveBeenCalledWith({
      firmaJefeDocenciaPath: expect.stringMatching(/firma-\d+\.png$/),
    });
    rmSync(carpeta, { recursive: true, force: true });
  });
});
