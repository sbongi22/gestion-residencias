import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { mensajeDeError } from '../../../core/api/errores';
import {
  type DocenteTablero,
  type ProgramaTablero,
  SeguimientoApi,
} from '../../../core/api/seguimiento-api';

type Vista = 'programas' | 'docentes';

function pendientesDePrograma(p: ProgramaTablero): number {
  return (
    p.sinCargar +
    p.sinConformidad +
    p.registrosPendientes +
    p.fichasSinFirmar +
    // Sin matriz cargada no cuenta: hay programas que no tienen documento de privilegios
    (p.matriz === 'BORRADOR' ? 1 : 0)
  );
}

function pendientesDeDocente(d: DocenteTablero): number {
  return d.sinCargar + d.registrosPendientes + d.matricesSinValidar;
}

/**
 * Tablero de seguimiento: lo que falta por turno, programa y docente. Sin turno elegido suma todos
 * los turnos abiertos (lo atrasado incluido), igual que el número de la tarjeta de inicio.
 */
@Component({
  selector: 'app-tablero',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tablero.html',
  styleUrl: './tablero.css',
})
export class TableroSeguimiento {
  private readonly api = inject(SeguimientoApi);

  protected readonly turnoId = signal<number | null>(null);
  protected readonly vista = signal<Vista>('programas');
  protected readonly soloPendientes = signal(true);

  protected readonly datos = rxResource({
    params: () => ({ turnoId: this.turnoId() }),
    stream: ({ params }) => this.api.tablero(params.turnoId),
  });
  protected readonly error = computed(() =>
    this.datos.error() ? mensajeDeError(this.datos.error()) : '',
  );

  protected readonly programas = computed(() => {
    if (!this.datos.hasValue()) return [];
    const filas = [...this.datos.value().programas].sort(
      (a, b) =>
        pendientesDePrograma(b) - pendientesDePrograma(a) || a.nombre.localeCompare(b.nombre),
    );
    return this.soloPendientes() ? filas.filter((p) => pendientesDePrograma(p) > 0) : filas;
  });

  protected readonly docentes = computed(() => {
    if (!this.datos.hasValue()) return [];
    const filas = this.datos.value().docentes;
    return this.soloPendientes() ? filas.filter((d) => pendientesDeDocente(d) > 0) : filas;
  });

  protected elegirTurno(valor: string): void {
    this.turnoId.set(valor ? Number(valor) : null);
  }
}
