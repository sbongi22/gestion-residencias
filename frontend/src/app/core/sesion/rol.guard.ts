import { inject } from '@angular/core';
import type { CanActivateFn, CanMatchFn } from '@angular/router';
import { Router } from '@angular/router';
import type { Rol } from './rol';
import { SesionService } from './sesion.service';

/**
 * Permite entrar solo si el rol activo está entre los indicados en `data.roles`.
 * La autorización real la hace siempre el backend; esto solo ordena la navegación.
 */
export const rolGuard: CanActivateFn = (ruta) => {
  const sesion = inject(SesionService);
  const router = inject(Router);
  const permitidos = (ruta.data['roles'] as Rol[] | undefined) ?? [];
  const rol = sesion.rolActivo();

  if (!rol) return router.createUrlTree(['/']);
  if (permitidos.length === 0 || permitidos.includes(rol)) return true;
  return router.createUrlTree(['/inicio']);
};

/**
 * Para rutas con la misma dirección en dos perfiles (ej. "evaluaciones" del residente y del docente):
 * la ruta solo coincide con el rol activo indicado.
 */
export function coincideConRol(rol: Rol): CanMatchFn {
  return () => inject(SesionService).rolActivo() === rol;
}
