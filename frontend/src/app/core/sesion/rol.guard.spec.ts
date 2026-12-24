import { TestBed } from '@angular/core/testing';
import {
  type ActivatedRouteSnapshot,
  provideRouter,
  Router,
  type RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import type { Rol } from './rol';
import { rolGuard } from './rol.guard';
import { SesionService } from './sesion.service';

function ejecutarGuard(roles: Rol[]) {
  const ruta = { data: { roles } } as unknown as ActivatedRouteSnapshot;
  return TestBed.runInInjectionContext(() => rolGuard(ruta, {} as RouterStateSnapshot));
}

describe('rolGuard', () => {
  let sesion: SesionService;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    sesion = TestBed.inject(SesionService);
    router = TestBed.inject(Router);
    sesion.iniciar({
      id: 5,
      apellidos: 'Aguirre',
      nombres: 'Tomás',
      tratamiento: 'Dr.',
      roles: ['RESIDENTE', 'DOCENTE'],
      rolPrincipal: 'RESIDENTE',
    });
  });

  it('deja pasar si el rol activo está permitido', () => {
    expect(ejecutarGuard(['RESIDENTE'])).toBe(true);
  });

  it('redirige al inicio si el rol activo no está permitido', () => {
    const resultado = ejecutarGuard(['DOCENTE']);
    expect(resultado).toBeInstanceOf(UrlTree);
    expect(router.serializeUrl(resultado as UrlTree)).toBe('/inicio');
  });

  it('usa el rol activo, no todos los roles del usuario', () => {
    sesion.cambiarRol('DOCENTE');
    expect(ejecutarGuard(['DOCENTE'])).toBe(true);
    expect(ejecutarGuard(['RESIDENTE'])).toBeInstanceOf(UrlTree);
  });

  it('sin sesión redirige a la raíz', () => {
    sesion.cerrar();
    const resultado = ejecutarGuard(['RESIDENTE']);
    expect(router.serializeUrl(resultado as UrlTree)).toBe('/');
  });
});
