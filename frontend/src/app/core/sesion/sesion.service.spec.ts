import { TestBed } from '@angular/core/testing';
import { modulosDe } from '../navegacion/modulos';
import type { UsuarioSesion } from './rol';
import { SesionService } from './sesion.service';

const jefeResidentes: UsuarioSesion = {
  id: 5,
  apellidos: 'Aguirre',
  nombres: 'Tomás',
  tratamiento: 'Dr.',
  roles: ['RESIDENTE', 'DOCENTE'],
  rolPrincipal: 'RESIDENTE',
};

describe('SesionService', () => {
  let sesion: SesionService;

  beforeEach(() => {
    localStorage.clear();
    sesion = TestBed.inject(SesionService);
  });

  it('arranca sin usuario ni rol activo', () => {
    expect(sesion.autenticado()).toBe(false);
    expect(sesion.rolActivo()).toBeNull();
  });

  it('al iniciar entra con el rol principal', () => {
    sesion.iniciar(jefeResidentes);
    expect(sesion.rolActivo()).toBe('RESIDENTE');
    expect(sesion.tieneVariosRoles()).toBe(true);
    expect(sesion.nombreVisible()).toBe('Dr. Tomás Aguirre');
  });

  it('el JR (residente en curso y docente) no ve la validación de registros', () => {
    sesion.iniciar({
      ...jefeResidentes,
      programas: [{ inscripcionId: 1, etiqueta: 'Clínica Médica — JR', activa: true }],
    });
    expect(sesion.esJefeDeResidentes()).toBe(true);
    expect(modulosDe('DOCENTE', sesion.esJefeDeResidentes()).map((m) => m.ruta)).not.toContain(
      'validacion',
    );
    expect(modulosDe('DOCENTE').map((m) => m.ruta)).toContain('validacion');
  });

  it('cambia de perfil sin cerrar sesión', () => {
    sesion.iniciar(jefeResidentes);
    sesion.cambiarRol('DOCENTE');
    expect(sesion.rolActivo()).toBe('DOCENTE');
  });

  it('no permite cambiar a un rol que el usuario no tiene', () => {
    sesion.iniciar(jefeResidentes);
    expect(() => sesion.cambiarRol('ADMIN')).toThrow();
    expect(sesion.rolActivo()).toBe('RESIDENTE');
  });

  describe('selector de programa', () => {
    const conTrayectoria: UsuarioSesion = {
      id: 11,
      apellidos: 'Giménez',
      nombres: 'Martina',
      tratamiento: 'Dra.',
      roles: ['RESIDENTE'],
      rolPrincipal: 'RESIDENTE',
      programas: [
        { inscripcionId: 8, etiqueta: 'Oncología Clínica — R1', activa: true },
        { inscripcionId: 7, etiqueta: 'Clínica Médica (2022–2026)', activa: false },
      ],
    };

    it('arranca en el programa activo, sin solo lectura', () => {
      sesion.iniciar(conTrayectoria);
      expect(sesion.programaActual()?.inscripcionId).toBe(8);
      expect(sesion.puedeCambiarPrograma()).toBe(true);
      expect(sesion.soloLectura()).toBe(false);
    });

    it('al elegir un programa finalizado queda en solo lectura', () => {
      sesion.iniciar(conTrayectoria);
      sesion.seleccionarPrograma(7);
      expect(sesion.programaActual()?.etiqueta).toBe('Clínica Médica (2022–2026)');
      expect(sesion.soloLectura()).toBe(true);
    });

    it('no muestra el selector si cursó un solo programa', () => {
      sesion.iniciar({ ...conTrayectoria, programas: [conTrayectoria.programas![0]] });
      expect(sesion.puedeCambiarPrograma()).toBe(false);
    });

    it('rechaza una inscripción que no es del usuario', () => {
      sesion.iniciar(conTrayectoria);
      expect(() => sesion.seleccionarPrograma(99)).toThrow();
    });

    it('al volver a iniciar sesión vuelve al programa activo', () => {
      sesion.iniciar(conTrayectoria);
      sesion.seleccionarPrograma(7);
      sesion.iniciar(conTrayectoria);
      expect(sesion.programaActual()?.activa).toBe(true);
    });
  });

  it('arranca con el último perfil que eligió (rolInicial que manda el backend)', () => {
    sesion.iniciar({ ...jefeResidentes, rolInicial: 'DOCENTE' });
    expect(sesion.rolActivo()).toBe('DOCENTE');
  });

  it('si ya no tiene el último perfil elegido, arranca con el principal', () => {
    sesion.iniciar({ ...jefeResidentes, roles: ['RESIDENTE'], rolInicial: 'DOCENTE' });
    expect(sesion.rolActivo()).toBe('RESIDENTE');
  });

  it('al cerrar limpia la sesión y el token guardado', () => {
    sesion.establecerToken('abc');
    sesion.iniciar(jefeResidentes);
    sesion.cerrar();
    expect(sesion.autenticado()).toBe(false);
    expect(localStorage.getItem('residencias.token')).toBeNull();
  });
});
