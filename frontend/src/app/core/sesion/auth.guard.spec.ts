import { TestBed } from '@angular/core/testing';
import {
  type ActivatedRouteSnapshot,
  provideRouter,
  Router,
  type RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { authGuard, invitadoGuard } from './auth.guard';
import { SesionService } from './sesion.service';

const ruta = {} as ActivatedRouteSnapshot;
const estado = { url: '/usuarios/3' } as RouterStateSnapshot;

describe('authGuard e invitadoGuard', () => {
  let sesion: SesionService;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    sesion = TestBed.inject(SesionService);
    router = TestBed.inject(Router);
  });

  it('sin sesión manda al login recordando a dónde quería ir', () => {
    const r = TestBed.runInInjectionContext(() => authGuard(ruta, estado)) as UrlTree;
    expect(router.serializeUrl(r)).toBe('/login?volver=%2Fusuarios%2F3');
  });

  it('con sesión deja pasar y el login redirige al inicio', () => {
    sesion.iniciar({
      id: 1,
      apellidos: 'Méndez',
      nombres: 'Laura',
      tratamiento: 'Lic.',
      roles: ['ADMIN'],
      rolPrincipal: 'ADMIN',
    });
    expect(TestBed.runInInjectionContext(() => authGuard(ruta, estado))).toBe(true);
    const r = TestBed.runInInjectionContext(() => invitadoGuard(ruta, estado));
    expect(r).toBeInstanceOf(UrlTree);
  });
});
