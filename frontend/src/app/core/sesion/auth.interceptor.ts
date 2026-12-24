import type { HttpInterceptorFn } from '@angular/common/http';
import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { SesionService } from './sesion.service';

/**
 * Agrega el JWT y el rol activo a los pedidos a la API.
 * Si la API responde 401 (sesión vencida o usuario desactivado), cierra la sesión y lleva al login.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const sesion = inject(SesionService);
  const router = inject(Router);
  const token = sesion.token();
  const esApi = req.url.startsWith('/api/');
  const esAuth = req.url.startsWith('/api/auth/');

  let pedido = req;
  if (esApi && !esAuth && token) {
    const rol = sesion.rolActivo();
    pedido = req.clone({
      setHeaders: { Authorization: `Bearer ${token}`, ...(rol ? { 'X-Rol-Activo': rol } : {}) },
    });
  }

  return next(pedido).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        esApi &&
        !esAuth &&
        sesion.autenticado()
      ) {
        sesion.cerrar();
        void router.navigate(['/login'], { queryParams: { vencida: 1 } });
      }
      return throwError(() => error);
    }),
  );
};
