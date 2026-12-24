import { inject } from '@angular/core';
import type { CanActivateFn } from '@angular/router';
import { Router } from '@angular/router';
import { SesionService } from './sesion.service';

/** Solo con sesión iniciada; si no, al login (recordando a dónde quería ir). */
export const authGuard: CanActivateFn = (_ruta, estado) => {
  const sesion = inject(SesionService);
  if (sesion.autenticado()) return true;
  return inject(Router).createUrlTree(['/login'], { queryParams: { volver: estado.url } });
};

/** Pantallas para quien no inició sesión (login, recuperar): si ya está logueado, al inicio. */
export const invitadoGuard: CanActivateFn = () => {
  const sesion = inject(SesionService);
  return sesion.autenticado() ? inject(Router).createUrlTree(['/inicio']) : true;
};
