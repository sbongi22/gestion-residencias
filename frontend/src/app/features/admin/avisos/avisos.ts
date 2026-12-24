import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AdminApi } from '../../../core/api/admin-api';
import { mensajeDeError } from '../../../core/api/errores';
import type { TipoAviso } from '../../../core/api/modelos';
import { FechaHoraPipe } from '../../../shared/pipes/fecha.pipe';

const DESCRIPCION: Record<TipoAviso, string> = {
  ACTIVACION: 'Residentes que nunca ingresaron. Reciben un enlace nuevo para activar la cuenta.',
  EVALUACIONES: 'Residentes con evaluaciones enviadas por el docente que esperan su conformidad.',
  PRIVILEGIOS: 'Residentes con la ficha de privilegios del año sin firmar.',
  DOCENTE_EVALUACIONES: 'Docentes con evaluaciones de desempeño de los turnos abiertos sin cargar.',
  DOCENTE_REGISTROS:
    'Docentes con registros de procedimientos a validar (el JR no recibe este aviso).',
  DOCENTE_PRIVILEGIOS:
    'Docentes con los privilegios generales de su programa sin firmar (el JR no recibe este aviso).',
};

const ETIQUETA_TIPO: Record<TipoAviso, string> = {
  ACTIVACION: 'Activar cuenta',
  EVALUACIONES: 'Evaluaciones',
  PRIVILEGIOS: 'Privilegios',
  DOCENTE_EVALUACIONES: 'Docentes: evaluaciones sin cargar',
  DOCENTE_REGISTROS: 'Docentes: registros a validar',
  DOCENTE_PRIVILEGIOS: 'Docentes: privilegios generales sin firmar',
};

function sinAcentos(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

const TIPOS: TipoAviso[] = Object.keys(ETIQUETA_TIPO) as TipoAviso[];

/**
 * Recordatorios a residentes y a docentes. Cada persona recibe como máximo un aviso por tipo y por día.
 * Desde el tablero se llega con ?tipo=...&usuario=... para avisarle a un docente puntual.
 */
@Component({
  selector: 'app-avisos',
  imports: [RouterLink, FechaHoraPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './avisos.html',
  styleUrl: './avisos.css',
})
export class Avisos {
  private readonly api = inject(AdminApi);
  /** Query params opcionales (desde el tablero de seguimiento). */
  private readonly consulta = inject(ActivatedRoute).snapshot.queryParamMap;

  protected readonly descripcion = DESCRIPCION;
  protected readonly etiquetaTipo = ETIQUETA_TIPO;
  protected readonly tipo = signal<TipoAviso | null>(null);
  protected readonly seleccion = signal<Set<number>>(new Set());
  protected readonly enviando = signal(false);
  protected readonly resultado = signal('');
  protected readonly error = signal('');

  protected readonly resumen = rxResource({ stream: () => this.api.resumenAvisos() });
  protected readonly grupos = computed(() => {
    const lista = this.resumen.hasValue() ? this.resumen.value() : [];
    return [
      { titulo: 'Residentes', tipos: lista.filter((r) => r.destinatarios === 'RESIDENTES') },
      { titulo: 'Docentes', tipos: lista.filter((r) => r.destinatarios === 'DOCENTES') },
    ].filter((g) => g.tipos.length > 0);
  });
  protected readonly paraDocentes = computed(() => this.tipo()?.startsWith('DOCENTE_') ?? false);
  /** Usuario que llegó elegido desde el tablero: solo él queda tildado. */
  private soloUsuario: number | null = null;
  protected readonly historial = rxResource({ stream: () => this.api.historialAvisos() });
  protected readonly destinatarios = rxResource({
    params: () => this.tipo() ?? undefined,
    stream: ({ params }) => this.api.destinatarios(params),
  });

  // Buscador y filtro por especialidad (o programa, en los avisos a docentes)
  protected readonly buscar = signal('');
  protected readonly especialidad = signal('');
  protected readonly especialidades = computed(() => {
    const lista = this.destinatarios.hasValue() ? this.destinatarios.value() : [];
    const nombres = lista.flatMap((d) => (d.especialidad ? d.especialidad.split(', ') : []));
    return [...new Set(nombres)].sort((a, b) => a.localeCompare(b, 'es'));
  });
  /** Los que se ven con el buscador y el filtro puestos. */
  protected readonly visibles = computed(() => {
    const lista = this.destinatarios.hasValue() ? this.destinatarios.value() : [];
    const texto = sinAcentos(this.buscar().trim());
    const especialidad = this.especialidad();
    return lista.filter(
      (d) =>
        (!especialidad || (d.especialidad ?? '').split(', ').includes(especialidad)) &&
        (!texto || sinAcentos(`${d.apellidos} ${d.nombres} ${d.email}`).includes(texto)),
    );
  });
  protected readonly seleccionables = computed(() => this.visibles().filter((d) => !d.avisadoHoy));
  /** Solo se envía a los tildados que se ven: así, filtrando por especialidad, se avisa solo a esos. */
  protected readonly elegidos = computed(() =>
    this.seleccionables()
      .filter((d) => this.seleccion().has(d.usuarioId))
      .map((d) => d.usuarioId),
  );
  protected readonly todosElegidos = computed(
    () =>
      this.seleccionables().length > 0 &&
      this.seleccionables().every((d) => this.seleccion().has(d.usuarioId)),
  );

  constructor() {
    // Cada vez que llega la lista, quedan elegidos todos los que todavía no recibieron el aviso hoy
    // (o solo el docente que vino elegido desde el tablero).
    effect(() => {
      const lista = this.destinatarios.hasValue() ? this.destinatarios.value() : [];
      untracked(() => {
        const disponibles = lista.filter((d) => !d.avisadoHoy).map((d) => d.usuarioId);
        const solo = this.soloUsuario;
        this.seleccion.set(
          new Set(solo !== null ? disponibles.filter((id) => id === solo) : disponibles),
        );
      });
    });
    const tipo = this.consulta.get('tipo');
    if (tipo && TIPOS.includes(tipo as TipoAviso)) {
      const usuario = Number(this.consulta.get('usuario'));
      this.elegirTipo(tipo as TipoAviso);
      this.soloUsuario = Number.isInteger(usuario) && usuario > 0 ? usuario : null;
    }
  }

  protected elegirTipo(tipo: TipoAviso): void {
    this.soloUsuario = null;
    this.buscar.set('');
    this.especialidad.set('');
    this.tipo.set(tipo);
    this.resultado.set('');
    this.error.set('');
    this.seleccion.set(new Set());
  }

  protected alternar(id: number): void {
    this.seleccion.update((s) => {
      const nueva = new Set(s);
      if (nueva.has(id)) nueva.delete(id);
      else nueva.add(id);
      return nueva;
    });
  }

  /** Tilda o destilda a todos los que se ven (los ocultos por el filtro no cambian). */
  protected alternarTodos(): void {
    const quitar = this.todosElegidos();
    this.seleccion.update((s) => {
      const nueva = new Set(s);
      for (const d of this.seleccionables()) {
        if (quitar) nueva.delete(d.usuarioId);
        else nueva.add(d.usuarioId);
      }
      return nueva;
    });
  }

  protected enviar(): void {
    const tipo = this.tipo();
    if (!tipo || this.elegidos().length === 0) return;
    this.enviando.set(true);
    this.error.set('');
    this.api.enviarAviso(tipo, this.elegidos()).subscribe({
      next: (r) => {
        this.enviando.set(false);
        const omitidos =
          r.omitidos.length > 0
            ? ` ${r.omitidos.length} se omitieron (${r.omitidos[0].motivo.toLowerCase()}).`
            : '';
        this.resultado.set(
          `Se ${r.enviados === 1 ? 'envió 1 aviso' : `enviaron ${r.enviados} avisos`}.${omitidos}`,
        );
        this.soloUsuario = null;
        this.destinatarios.reload();
        this.historial.reload();
        this.resumen.reload();
      },
      error: (e) => {
        this.enviando.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }
}
