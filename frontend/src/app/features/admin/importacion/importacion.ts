import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AdminApi } from '../../../core/api/admin-api';
import { mensajeDeError } from '../../../core/api/errores';
import type {
  AnalisisImportacion,
  EspecialidadPendiente,
  FilaImportacion,
  Programa,
} from '../../../core/api/modelos';
import { FechaPipe } from '../../../shared/pipes/fecha.pipe';
import { descargarPlantilla, ENCABEZADOS, leerArchivoComoTexto } from './archivo';

type Filtro = 'TODAS' | 'LISTA' | 'ERROR' | 'EXISTENTE';

/** Importación de la nómina de residentes: archivo → vista previa → confirmar. */
@Component({
  selector: 'app-importacion',
  imports: [RouterLink, FechaPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './importacion.html',
  styleUrl: './importacion.css',
})
export class Importacion {
  private readonly api = inject(AdminApi);

  protected readonly encabezados = ENCABEZADOS;
  protected readonly descargarPlantilla = descargarPlantilla;
  protected readonly programas = toSignal(this.api.programas({ activo: true }), {
    initialValue: [] as Programa[],
  });

  protected readonly nombreArchivo = signal('');
  private readonly contenido = signal('');
  protected readonly mapeo = signal<Record<string, number>>({});
  protected readonly analisis = signal<AnalisisImportacion | null>(null);
  protected readonly filtro = signal<Filtro>('TODAS');
  protected readonly ocupado = signal(false);
  protected readonly error = signal('');
  protected readonly resultado = signal<{ creados: number } | null>(null);

  protected readonly filasVisibles = computed(() => {
    const filas = this.analisis()?.filas ?? [];
    return this.filtro() === 'TODAS' ? filas : filas.filter((f) => f.estado === this.filtro());
  });

  protected async elegirArchivo(evento: Event): Promise<void> {
    const archivo = (evento.target as HTMLInputElement).files?.[0];
    if (!archivo) return;
    this.nombreArchivo.set(archivo.name);
    this.contenido.set(await leerArchivoComoTexto(archivo));
    this.mapeo.set({});
    this.resultado.set(null);
    this.analizar();
  }

  /** Para pegar directamente desde Excel. */
  protected pegar(texto: string): void {
    if (!texto.trim()) return;
    this.nombreArchivo.set('Texto pegado');
    this.contenido.set(texto);
    this.mapeo.set({});
    this.resultado.set(null);
    this.analizar();
  }

  /** Programas que se pueden elegir para una especialidad no reconocida (según sea residencia o fellowship). */
  protected opciones(p: EspecialidadPendiente): { id: number; nombre: string }[] {
    if (p.candidatos.length > 1) {
      return p.candidatos.map((c) => ({
        id: c.id,
        nombre: `${c.nombre} (${etiquetaTipo(c.tipo)})`,
      }));
    }
    const fellow = p.clave.startsWith('F:');
    return this.programas()
      .filter((x) => (x.tipo === 'FELLOWSHIP') === fellow)
      .map((x) => ({
        id: x.id,
        nombre: `${x.nombre}${x.tipo === 'RESIDENCIA_POSTBASICA' ? ' (postbásica)' : ''}`,
      }));
  }

  protected asignar(clave: string, valor: string): void {
    this.mapeo.update((m) => {
      const nuevo = { ...m };
      if (valor) nuevo[clave] = Number(valor);
      else delete nuevo[clave];
      return nuevo;
    });
    this.analizar();
  }

  protected importar(): void {
    this.ocupado.set(true);
    this.error.set('');
    this.api.importar(this.contenido(), this.mapeo()).subscribe({
      next: (r) => {
        this.ocupado.set(false);
        this.resultado.set(r);
        this.analisis.set(null);
      },
      error: (e) => {
        this.ocupado.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }

  protected reiniciar(): void {
    this.analisis.set(null);
    this.resultado.set(null);
    this.nombreArchivo.set('');
    this.contenido.set('');
    this.mapeo.set({});
  }

  protected clase(f: FilaImportacion): string {
    return {
      LISTA: 'estado estado-ok',
      ERROR: 'estado estado-peligro',
      EXISTENTE: 'estado estado-inactivo',
    }[f.estado];
  }

  protected etiquetaEstado(f: FilaImportacion): string {
    return { LISTA: 'Lista', ERROR: 'Con error', EXISTENTE: 'Ya existe' }[f.estado];
  }

  private analizar(): void {
    this.ocupado.set(true);
    this.error.set('');
    this.api.analizarImportacion(this.contenido(), this.mapeo()).subscribe({
      next: (a) => {
        this.ocupado.set(false);
        this.analisis.set(a);
        this.filtro.set(a.resumen.conError > 0 ? 'ERROR' : 'TODAS');
      },
      error: (e) => {
        this.ocupado.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }
}

function etiquetaTipo(tipo: Programa['tipo']): string {
  return {
    RESIDENCIA_BASICA: 'básica',
    RESIDENCIA_POSTBASICA: 'postbásica',
    FELLOWSHIP: 'fellowship',
  }[tipo];
}
