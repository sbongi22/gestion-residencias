import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { authInterceptor } from './auth.interceptor';
import { SesionService } from './sesion.service';

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let sesion: SesionService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    sesion = TestBed.inject(SesionService);
    sesion.establecerToken('token-de-prueba');
    sesion.iniciar({
      id: 5,
      apellidos: 'Aguirre',
      nombres: 'Tomás',
      tratamiento: 'Dr.',
      roles: ['RESIDENTE', 'DOCENTE'],
      rolPrincipal: 'RESIDENTE',
    });
  });

  afterEach(() => backend.verify());

  it('agrega el token y el rol activo a los pedidos a la API', () => {
    sesion.cambiarRol('DOCENTE');
    http.get('/api/me/pendientes').subscribe();
    const pedido = backend.expectOne('/api/me/pendientes');
    expect(pedido.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');
    expect(pedido.request.headers.get('X-Rol-Activo')).toBe('DOCENTE');
    pedido.flush({});
  });

  it('no envía el token a los endpoints de autenticación', () => {
    http.post('/api/auth/login', {}).subscribe();
    const pedido = backend.expectOne('/api/auth/login');
    expect(pedido.request.headers.has('Authorization')).toBe(false);
    pedido.flush({});
  });

  it('ante un 401 cierra la sesión y lleva al login', () => {
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    http.get('/api/me').subscribe({ error: () => undefined });
    backend.expectOne('/api/me').flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(sesion.autenticado()).toBe(false);
    expect(sesion.token()).toBeNull();
    expect(navegar).toHaveBeenCalledWith(['/login'], { queryParams: { vencida: 1 } });
  });
});
