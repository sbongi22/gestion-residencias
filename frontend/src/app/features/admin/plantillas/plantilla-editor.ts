import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApi } from '../../../core/api/admin-api';
import { mensajeDeError } from '../../../core/api/errores';
import { RegistrosApi } from '../../../core/api/registros-api';
import {
  ETIQUETA_TIPO_CAMPO,
  type PlantillaEditor as PlantillaApi,
  type TipoCampo,
} from '../../../core/api/registros-modelos';
import { FormularioDinamico } from '../../../shared/formulario-registro/formulario-dinamico';
import {
  aApi,
  campoNuevo,
  claveDesdeEtiqueta,
  desdeApi,
  type CampoLocal,
  type EstadoEditor,
  mover,
  type SeccionLocal,
  seccionNueva,
  valoresPosibles,
  vistaPrevia,
} from './editor-modelo';

type Pestania = 'estructura' | 'vista' | 'programas';
const TIPOS = Object.keys(ETIQUETA_TIPO_CAMPO) as TipoCampo[];

/**
 * Editor visual de una plantilla: secciones y campos (tipo, obligatoriedad, opciones, ayuda,
 * condiciones), vista previa tal como la ve el residente y asignación a programas.
 */
@Component({
  selector: 'app-plantilla-editor',
  imports: [FormsModule, RouterLink, FormularioDinamico],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './plantilla-editor.html',
  styleUrl: './plantilla-editor.css',
})
export class PlantillaEditor {
  private readonly api = inject(RegistrosApi);
  private readonly adminApi = inject(AdminApi);

  readonly id = input.required<string>();

  protected readonly tipos = TIPOS;
  protected readonly etiquetaTipo = ETIQUETA_TIPO_CAMPO;
  protected readonly valoresPosibles = valoresPosibles;

  protected readonly pestania = signal<Pestania>('estructura');
  protected readonly original = signal<PlantillaApi | null>(null);
  protected readonly estado = signal<EstadoEditor | null>(null);
  protected readonly expandido = signal<number | null>(null);
  protected readonly sinGuardar = signal(false);
  protected readonly guardando = signal(false);
  protected readonly mensaje = signal('');
  protected readonly errores = signal<string[]>([]);
  protected readonly valoresPrueba = signal<Record<string, string>>({});
  /** Claves editadas a mano: dejan de seguir a la etiqueta. */
  private readonly clavesManuales = new Set<number>();

  private readonly carga = rxResource({
    params: () => Number(this.id()),
    stream: ({ params }) => this.api.plantilla(params),
  });
  protected readonly errorCarga = computed(() => mensajeDeError(this.carga.error()));
  protected readonly vista = computed(() => {
    const e = this.estado();
    return e ? vistaPrevia(e) : null;
  });
  protected readonly todosLosCampos = computed(
    () => this.estado()?.secciones.flatMap((s) => s.campos) ?? [],
  );

  // Programas
  private readonly programas = rxResource({ stream: () => this.adminApi.programas() });
  protected readonly filtroPrograma = signal('');
  protected readonly elegidos = signal<Set<number>>(new Set());
  protected readonly programasFiltrados = computed(() => {
    const texto = this.filtroPrograma().trim().toLowerCase();
    const lista = this.programas.hasValue() ? this.programas.value() : [];
    return lista.filter((p) => p.activo && (!texto || p.nombre.toLowerCase().includes(texto)));
  });

  constructor() {
    effect(() => {
      if (!this.carga.hasValue()) return;
      const p = this.carga.value();
      untracked(() => this.cargar(p));
    });
  }

  private cargar(p: PlantillaApi): void {
    this.original.set(p);
    this.estado.set(desdeApi(p));
    this.elegidos.set(new Set(p.programas.map((x) => x.id)));
    this.sinGuardar.set(false);
    this.clavesManuales.clear();
  }

  /** Aplica un cambio sobre una copia del estado (así la vista previa se recalcula). */
  protected cambiar(fn: (e: EstadoEditor) => void): void {
    const e = structuredClone(this.estado()!);
    fn(e);
    this.estado.set(e);
    this.sinGuardar.set(true);
    this.mensaje.set('');
  }

  private campo(e: EstadoEditor, uid: number): CampoLocal {
    return e.secciones.flatMap((s) => s.campos).find((c) => c.uid === uid)!;
  }

  // -------------------------------------------------------------- datos generales

  protected cambiarDato(prop: 'nombre' | 'descripcion', valor: string): void {
    this.cambiar((e) => Object.assign(e, { [prop]: valor }));
  }

  // -------------------------------------------------------------- secciones

  protected agregarSeccion(): void {
    this.cambiar((e) => e.secciones.push(seccionNueva()));
  }

  protected tituloSeccion(i: number, titulo: string): void {
    this.cambiar((e) => (e.secciones[i].titulo = titulo));
  }

  protected moverSeccion(i: number, delta: -1 | 1): void {
    this.cambiar((e) => (e.secciones = mover(e.secciones, i, delta)));
  }

  protected seccionQuitable(s: SeccionLocal): boolean {
    return s.campos.every((c) => !c.tieneValores);
  }

  protected quitarSeccion(i: number): void {
    this.cambiar((e) => e.secciones.splice(i, 1));
  }

  // -------------------------------------------------------------- campos

  /** Tipo elegido para el próximo campo de cada sección. */
  private readonly tiposNuevos = signal<Record<number, TipoCampo>>({});

  /** Por defecto, en una sección de cantidades (sus campos cortos son numéricos) se propone otro número. */
  protected tipoNuevo(seccionUid: number): TipoCampo {
    const campos = this.estado()?.secciones.find((s) => s.uid === seccionUid)?.campos ?? [];
    const deCantidades =
      campos.some((c) => c.tipo === 'NUMERO') &&
      campos.every((c) => c.tipo === 'NUMERO' || c.tipo === 'TEXTO_LARGO');
    return this.tiposNuevos()[seccionUid] ?? (deCantidades ? 'NUMERO' : 'TEXTO');
  }

  protected elegirTipoNuevo(seccionUid: number, tipo: TipoCampo): void {
    this.tiposNuevos.update((t) => ({ ...t, [seccionUid]: tipo }));
  }

  protected agregarCampo(i: number, tipo: TipoCampo): void {
    const claves = new Set(this.todosLosCampos().map((c) => c.clave));
    const nuevo = campoNuevo(tipo, claves);
    this.cambiar((e) => e.secciones[i].campos.push(nuevo));
    this.expandido.set(nuevo.uid);
  }

  protected moverCampo(i: number, j: number, delta: -1 | 1): void {
    this.cambiar((e) => (e.secciones[i].campos = mover(e.secciones[i].campos, j, delta)));
  }

  /** Un campo con registros no se borra: se desactiva (sigue en los registros viejos). */
  protected quitarCampo(i: number, j: number): void {
    this.cambiar((e) => {
      const c = e.secciones[i].campos[j];
      if (c.tieneValores) c.activo = false;
      else e.secciones[i].campos.splice(j, 1);
      // Las condiciones que dependían de ese campo quedan sin efecto
      for (const otro of e.secciones.flatMap((s) => s.campos)) {
        if (otro.condicionClave === c.clave && !c.tieneValores) {
          otro.condicionClave = null;
          otro.condicionValores = [];
        }
      }
    });
  }

  protected reactivar(uid: number): void {
    this.cambiar((e) => (this.campo(e, uid).activo = true));
  }

  protected alternarExpandido(uid: number): void {
    this.expandido.update((x) => (x === uid ? null : uid));
  }

  protected cambiarCampo(uid: number, prop: keyof CampoLocal, valor: unknown): void {
    this.cambiar((e) => {
      const c = this.campo(e, uid);
      Object.assign(c, { [prop]: valor });
      if (prop === 'etiqueta' && !c.id && !this.clavesManuales.has(uid)) {
        const otras = new Set(
          this.todosLosCampos()
            .filter((x) => x.uid !== uid)
            .map((x) => x.clave),
        );
        c.clave = claveDesdeEtiqueta(String(valor), otras);
      }
      if (prop === 'clave') this.clavesManuales.add(uid);
      if (prop === 'tipo' && valor === 'DESPLEGABLE' && c.opciones.length === 0)
        c.opciones = ['Opción 1'];
    });
  }

  protected textoOpciones(c: CampoLocal): string {
    return c.opciones.join('\n');
  }

  protected cambiarOpciones(uid: number, texto: string): void {
    const opciones = texto
      .split('\n')
      .map((o) => o.trim())
      .filter((o) => o !== '');
    this.cambiar((e) => {
      const c = this.campo(e, uid);
      c.opciones = opciones;
      // Si se quitó una opción usada en una condición, se saca de esa condición
      for (const otro of e.secciones.flatMap((s) => s.campos)) {
        if (otro.condicionClave === c.clave) {
          otro.condicionValores = otro.condicionValores.filter((v) => opciones.includes(v));
        }
      }
    });
  }

  protected candidatosCondicion(c: CampoLocal): CampoLocal[] {
    return this.todosLosCampos().filter(
      (x) => x.uid !== c.uid && x.activo && (x.tipo === 'DESPLEGABLE' || x.tipo === 'SI_NO'),
    );
  }

  protected campoPorClave(clave: string | null): CampoLocal | undefined {
    return this.todosLosCampos().find((x) => x.clave === clave);
  }

  protected cambiarCondicion(uid: number, clave: string): void {
    this.cambiar((e) => {
      const c = this.campo(e, uid);
      c.condicionClave = clave || null;
      c.condicionValores = [];
    });
  }

  protected alternarValorCondicion(uid: number, valor: string): void {
    this.cambiar((e) => {
      const c = this.campo(e, uid);
      c.condicionValores = c.condicionValores.includes(valor)
        ? c.condicionValores.filter((v) => v !== valor)
        : [...c.condicionValores, valor];
    });
  }

  protected descripcionCondicion(c: CampoLocal): string {
    const padre = this.campoPorClave(c.condicionClave);
    if (!padre) return '';
    const valores = c.condicionValores.map((v) => (v === 'SI' ? 'Sí' : v === 'NO' ? 'No' : v));
    return `si "${padre.etiqueta}" es ${valores.join(' o ') || '…'}`;
  }

  // -------------------------------------------------------------- guardar

  protected guardar(): void {
    const e = this.estado();
    if (!e) return;
    this.guardando.set(true);
    this.mensaje.set('');
    this.errores.set([]);
    this.api.guardarPlantilla(Number(this.id()), aApi(e)).subscribe({
      next: (p) => {
        this.guardando.set(false);
        this.cargar(p);
        this.mensaje.set('Plantilla guardada.');
      },
      error: (err: unknown) => {
        this.guardando.set(false);
        const lista =
          err instanceof HttpErrorResponse
            ? (err.error as { error?: { detalles?: { errores?: string[] } } })?.error?.detalles
                ?.errores
            : undefined;
        this.errores.set(lista?.length ? lista : [mensajeDeError(err)]);
      },
    });
  }

  protected descartar(): void {
    const p = this.original();
    if (p) this.cargar(p);
  }

  // -------------------------------------------------------------- programas

  protected alternarPrograma(id: number): void {
    this.elegidos.update((s) => {
      const nueva = new Set(s);
      if (nueva.has(id)) nueva.delete(id);
      else nueva.add(id);
      return nueva;
    });
  }

  protected plantillaActualDe(programaId: number): string | null {
    const p = this.programas.hasValue()
      ? this.programas.value().find((x) => x.id === programaId)
      : undefined;
    return p?.plantillaRegistro && p.plantillaRegistro.id !== Number(this.id())
      ? p.plantillaRegistro.nombre
      : null;
  }

  protected guardarProgramas(): void {
    this.guardando.set(true);
    this.mensaje.set('');
    this.errores.set([]);
    this.api.asignarProgramas(Number(this.id()), [...this.elegidos()]).subscribe({
      next: (p) => {
        this.guardando.set(false);
        this.original.set(p);
        this.elegidos.set(new Set(p.programas.map((x) => x.id)));
        this.programas.reload();
        this.mensaje.set('Programas asignados.');
      },
      error: (err) => {
        this.guardando.set(false);
        this.errores.set([mensajeDeError(err)]);
      },
    });
  }
}
