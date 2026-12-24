import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  type ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ConstanciasApi, type DatosConfiguracion } from '../../../core/api/constancias-api';
import { mensajeDeError, mensajeDeErrorBlob } from '../../../core/api/errores';
import { guardarArchivo } from '../../../core/api/registros-api';

const AYUDA_VARIABLES: Record<string, string> = {
  tratamientoConArticulo: '"el Dr." / "la Dra." según tratamiento y género',
  apellidos: 'Apellidos',
  nombres: 'Nombres',
  documento: 'DNI con puntos',
  matricula: '", M.N.: …" (vacío si no tiene)',
  verbo: '"se encuentra llevando a cabo" o "llevó a cabo"',
  denominacion: 'Denominación del programa (se edita en cada programa)',
  fechaInicio: 'Inicio del programa',
  fechaFin: 'Fin previsto (en curso) o fecha de egreso',
};

/** Configuración de la constancia: texto con variables, firmante, ciudad, formato de fecha, pie y firma. */
@Component({
  selector: 'app-configuracion-constancia',
  imports: [FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/constancias" class="volver">← Constancias</a>
    <h1>Configuración de la constancia</h1>

    @if (config.hasValue()) {
      @let c = config.value();
      <section class="panel seccion">
        <div class="grilla">
          <div class="campo">
            <label for="jefe">Jefe/a del Departamento (firma)</label>
            <input
              id="jefe"
              [ngModel]="datos().nombreJefeDocencia"
              (ngModelChange)="cambiarDato('nombreJefeDocencia', $event)"
              maxlength="120"
            />
          </div>
          <div class="campo">
            <label for="cargo">Cargo</label>
            <input
              id="cargo"
              [ngModel]="datos().cargoJefeDocencia"
              (ngModelChange)="cambiarDato('cargoJefeDocencia', $event)"
              maxlength="120"
            />
          </div>
          <div class="campo">
            <label for="ciudad">Ciudad (encabezado de la fecha)</label>
            <input
              id="ciudad"
              [ngModel]="datos().ciudadEmision"
              (ngModelChange)="cambiarDato('ciudadEmision', $event)"
              maxlength="60"
            />
          </div>
          <fieldset class="campo formato">
            <legend>Fechas en el texto</legend>
            <label class="casilla">
              <input
                type="radio"
                name="formato"
                value="LETRAS"
                [ngModel]="datos().formatoFechaConstancia"
                (ngModelChange)="cambiarDato('formatoFechaConstancia', $event)"
              />
              1° de septiembre de 2026
            </label>
            <label class="casilla">
              <input
                type="radio"
                name="formato"
                value="NUMERICO"
                [ngModel]="datos().formatoFechaConstancia"
                (ngModelChange)="cambiarDato('formatoFechaConstancia', $event)"
              />
              01/09/2026
            </label>
          </fieldset>
        </div>

        <div class="campo">
          <label for="plantilla">Texto de la constancia</label>
          <textarea
            #plantillaRef
            id="plantilla"
            rows="9"
            maxlength="4000"
            [ngModel]="datos().plantillaConstancia"
            (ngModelChange)="cambiarDato('plantillaConstancia', $event)"
          ></textarea>
          <span class="ayuda-campo"
            >Separá los párrafos con una línea en blanco. Tocá una variable para insertarla donde
            está el cursor.</span
          >
        </div>
        <ul class="variables">
          @for (v of c.variables; track v) {
            <li>
              <button type="button" class="chip" (click)="insertar(v)">{{ '{' + v + '}' }}</button>
              <span class="ayuda-campo">{{ ayuda[v] }}</span>
            </li>
          }
        </ul>

        <div class="campo">
          <label for="pie">Pie de página (datos de contacto)</label>
          <textarea
            id="pie"
            rows="2"
            maxlength="400"
            [ngModel]="datos().piePaginaTexto"
            (ngModelChange)="cambiarDato('piePaginaTexto', $event)"
          ></textarea>
        </div>

        <div class="firma">
          <span class="etiqueta">Firma</span>
          @if (urlFirma()) {
            <img [src]="urlFirma()" alt="Firma vigente del jefe/a del Departamento" />
          } @else {
            <span class="texto-suave">Sin firma cargada.</span>
          }
          <label class="boton-secundario subir">
            Cambiar firma (PNG o JPG)
            <input type="file" accept="image/png,image/jpeg" (change)="subirFirma($event)" />
          </label>
        </div>

        @if (mensaje()) {
          <p class="exito" role="status">{{ mensaje() }}</p>
        }
        @if (error()) {
          <p class="mensaje-error" role="alert">{{ error() }}</p>
        }
        <div class="acciones">
          <button class="boton" (click)="guardar()" [disabled]="trabajando()">Guardar</button>
          <button class="boton-secundario" (click)="vistaPrevia()" [disabled]="trabajando()">
            Vista previa (PDF)
          </button>
        </div>
        <p class="ayuda-campo">
          Las constancias ya emitidas conservan su texto y su firmante; los cambios valen para las
          nuevas.
        </p>
      </section>
    } @else if (config.error()) {
      <p class="mensaje-error">{{ errorCarga() }}</p>
    } @else {
      <p class="texto-suave">Cargando…</p>
    }
  `,
  styles: `
    .seccion {
      margin-bottom: 1.5rem;
    }
    h2 {
      margin-top: 0;
      font-size: 1.1rem;
    }
    .grilla {
      display: grid;
      gap: 0 1rem;
    }
    .formato {
      border: none;
      padding: 0;
      margin: 0;
    }
    .formato legend {
      font-weight: 600;
      margin-bottom: 0.25rem;
    }
    textarea {
      width: 100%;
      font-family: inherit;
    }
    .variables {
      display: grid;
      gap: 0.35rem;
      margin: 0 0 1rem;
      padding: 0;
      list-style: none;
    }
    .variables li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }
    .firma {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
      margin-bottom: 1rem;
    }
    .firma img {
      max-height: 60px;
      max-width: 200px;
      padding: 0.25rem;
      border: 1px solid var(--borde);
      background: #fff;
    }
    .etiqueta {
      font-weight: 600;
    }
    .subir input {
      position: absolute;
      width: 1px;
      height: 1px;
      opacity: 0;
    }
    @media (min-width: 768px) {
      .grilla {
        grid-template-columns: 1fr 1fr;
      }
    }
  `,
})
export class ConfiguracionConstancia {
  private readonly api = inject(ConstanciasApi);
  private readonly plantilla = viewChild<ElementRef<HTMLTextAreaElement>>('plantillaRef');

  protected readonly ayuda = AYUDA_VARIABLES;

  protected readonly datos = signal<DatosConfiguracion>({
    nombreJefeDocencia: '',
    cargoJefeDocencia: '',
    ciudadEmision: '',
    piePaginaTexto: '',
    formatoFechaConstancia: 'LETRAS',
    plantillaConstancia: '',
  });
  protected readonly trabajando = signal(false);
  protected readonly mensaje = signal('');
  protected readonly error = signal('');
  protected readonly urlFirma = signal<string | null>(null);

  protected readonly config = rxResource({ stream: () => this.api.configuracion() });
  protected readonly errorCarga = computed(() => mensajeDeError(this.config.error()));

  constructor() {
    effect(() => {
      if (!this.config.hasValue()) return;
      const c = this.config.value();
      this.datos.set({
        nombreJefeDocencia: c.nombreJefeDocencia,
        cargoJefeDocencia: c.cargoJefeDocencia,
        ciudadEmision: c.ciudadEmision,
        piePaginaTexto: c.piePaginaTexto,
        formatoFechaConstancia: c.formatoFechaConstancia,
        plantillaConstancia: c.plantillaConstancia,
      });
      if (c.tieneFirma) untracked(() => this.cargarFirma());
    });
    inject(DestroyRef).onDestroy(() => this.liberarFirma());
  }

  /** Inserta la variable en la posición del cursor del texto. */
  protected insertar(variable: string): void {
    const area = this.plantilla()?.nativeElement;
    const texto = `{${variable}}`;
    const actual = this.datos().plantillaConstancia;
    const desde = area?.selectionStart ?? actual.length;
    const hasta = area?.selectionEnd ?? actual.length;
    this.cambiarDato('plantillaConstancia', actual.slice(0, desde) + texto + actual.slice(hasta));
    if (area) {
      area.value = this.datos().plantillaConstancia;
      area.focus();
      area.setSelectionRange(desde + texto.length, desde + texto.length);
    }
  }

  protected cambiarDato<K extends keyof DatosConfiguracion>(
    campo: K,
    valor: DatosConfiguracion[K],
  ): void {
    this.datos.update((d) => ({ ...d, [campo]: valor }));
  }

  protected guardar(): void {
    this.iniciar();
    this.api.guardarConfiguracion(this.datos()).subscribe({
      next: () => {
        this.trabajando.set(false);
        this.mensaje.set('Configuración guardada.');
      },
      error: (e) => this.fallo(mensajeDeError(e)),
    });
  }

  protected vistaPrevia(): void {
    this.iniciar();
    this.api.vistaPrevia(this.datos()).subscribe({
      next: (a) => {
        this.trabajando.set(false);
        guardarArchivo(a);
      },
      error: async (e: unknown) => this.fallo(await mensajeDeErrorBlob(e)),
    });
  }

  protected subirFirma(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = '';
    if (!archivo) return;
    if (archivo.size > 500 * 1024) {
      this.fallo('La imagen de la firma puede pesar hasta 500 KB.');
      return;
    }
    this.iniciar();
    const lector = new FileReader();
    lector.onload = () =>
      this.api.guardarFirma(String(lector.result)).subscribe({
        next: () => {
          this.trabajando.set(false);
          this.mensaje.set('Firma actualizada.');
          this.cargarFirma();
        },
        error: (e) => this.fallo(mensajeDeError(e)),
      });
    lector.readAsDataURL(archivo);
  }

  private cargarFirma(): void {
    this.api.firma().subscribe({
      next: (blob) => {
        this.liberarFirma();
        this.urlFirma.set(URL.createObjectURL(blob));
      },
      error: () => this.urlFirma.set(null),
    });
  }

  private liberarFirma(): void {
    const url = this.urlFirma();
    if (url) URL.revokeObjectURL(url);
  }

  private iniciar(): void {
    this.trabajando.set(true);
    this.mensaje.set('');
    this.error.set('');
  }

  private fallo(mensaje: string): void {
    this.trabajando.set(false);
    this.error.set(mensaje);
  }
}
