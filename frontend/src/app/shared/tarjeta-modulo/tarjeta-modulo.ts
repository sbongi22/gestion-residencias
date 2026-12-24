import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Modulo } from '../../core/navegacion/modulos';
import { Icono } from '../icono/icono';

/** Tarjeta grande de la pantalla de inicio, con badge rojo si hay pendientes. */
@Component({
  selector: 'app-tarjeta-modulo',
  imports: [RouterLink, Icono],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a class="tarjeta" [routerLink]="['/', modulo().ruta]">
      @if (pendientes() > 0) {
        <span class="badge" [attr.aria-label]="pendientes() + ' pendientes'">{{
          pendientes()
        }}</span>
      }
      <span class="icono"><app-icono [nombre]="modulo().icono" [tamanio]="28" /></span>
      <span class="titulo">{{ modulo().titulo }}</span>
      <span class="descripcion">{{ modulo().descripcion }}</span>
    </a>
  `,
  styles: `
    .tarjeta {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
      height: 100%;
      padding: 1.25rem;
      background: var(--superficie);
      border: 1px solid var(--borde);
      border-radius: var(--radio);
      color: inherit;
      text-decoration: none;
      transition:
        border-color 0.15s,
        box-shadow 0.15s;
    }
    .tarjeta:hover,
    .tarjeta:focus-visible {
      border-color: var(--acento);
      box-shadow: 0 2px 10px rgb(0 0 0 / 0.06);
    }
    .icono {
      color: var(--acento);
    }
    .titulo {
      font-weight: 600;
      font-size: 1.05rem;
    }
    .descripcion {
      color: var(--texto-suave);
      font-size: 0.9rem;
    }
    .badge {
      position: absolute;
      top: -0.5rem;
      right: -0.5rem;
      min-width: 1.6rem;
      height: 1.6rem;
      padding: 0 0.4rem;
      display: grid;
      place-items: center;
      border-radius: 999px;
      background: var(--peligro);
      color: #fff;
      font-size: 0.8rem;
      font-weight: 700;
    }
  `,
})
export class TarjetaModulo {
  readonly modulo = input.required<Modulo>();
  readonly pendientes = input(0);
}
