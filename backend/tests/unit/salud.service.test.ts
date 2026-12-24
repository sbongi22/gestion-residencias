import type { SaludRepository } from '../../src/modules/salud/salud.repository';
import { SaludService } from '../../src/modules/salud/salud.service';

describe('SaludService', () => {
  it('informa "ok" cuando la base responde', async () => {
    // Arrange
    const repositorio: SaludRepository = { baseDisponible: jest.fn().mockResolvedValue(true) };
    const servicio = new SaludService(repositorio, '0.1.0');
    // Act
    const salud = await servicio.consultar();
    // Assert
    expect(salud).toMatchObject({ estado: 'ok', baseDeDatos: 'ok', version: '0.1.0' });
  });

  it('informa "degradado" cuando la base no responde', async () => {
    const repositorio: SaludRepository = { baseDisponible: jest.fn().mockResolvedValue(false) };
    const salud = await new SaludService(repositorio, '0.1.0').consultar();
    expect(salud.estado).toBe('degradado');
    expect(salud.baseDeDatos).toBe('sin conexión');
  });
});
