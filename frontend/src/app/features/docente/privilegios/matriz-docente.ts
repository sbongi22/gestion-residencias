import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { mensajeDeError } from '../../../core/api/errores';
import { PrivilegiosApi } from '../../../core/api/privilegios-api';
import { FechaPipe } from '../../../shared/pipes/fecha.pipe';
import { TablaMatriz } from '../../../shared/privilegios/tabla-matriz';

/** El docente revisa la matriz que cargó Docencia y la valida (no la puede editar). */
@Component({
  selector: 'app-matriz-docente',
  imports: [RouterLink, TablaMatriz, FechaPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a routerLink="/privilegios" class="volver">← Privilegios</a>

    @if (matriz.hasValue()) {
      @let m = matriz.value();
      <div class="encabezado-pagina">
        <h1>{{ m.programa.nombre }}</h1>
        @if (m.estado === 'BORRADOR' && m.esUltimaVersion) {
          <button class="boton" (click)="dialogo().nativeElement.showModal()">
            Validar matriz
          </button>
        }
      </div>
      <p class="texto-suave">Privilegios generales</p>
      @if (mensaje()) {
        <p class="exito" role="status">{{ mensaje() }}</p>
      }
      @if (error()) {
        <p class="mensaje-error" role="alert">{{ error() }}</p>
      }
      @if (m.estado === 'VALIDADA') {
        <p class="exito">Validada por {{ m.validadaPor }} el {{ m.fechaValidacion | fecha }}.</p>
      } @else {
        <p class="aviso">
          En caso de querer realizar una modificación, solicitar a Docencia que la realice antes de
          validar.
        </p>
      }
      <app-tabla-matriz [matriz]="m" />

      <dialog #dialogoRef>
        <h2>¿Validar la matriz?</h2>
        <p>
          Al validarla se generan las fichas de privilegios de los residentes del programa, y cada
          uno tiene que firmar su conformidad.
        </p>
        <div class="acciones">
          <button class="boton" (click)="validar(m.id)" [disabled]="trabajando()">Validar</button>
          <button class="boton-secundario" (click)="dialogo().nativeElement.close()">Volver</button>
        </div>
      </dialog>
    } @else if (matriz.error()) {
      <p class="mensaje-error">{{ errorCarga() }}</p>
    } @else {
      <p class="texto-suave">Cargando…</p>
    }
  `,
})
export class MatrizDocente {
  private readonly api = inject(PrivilegiosApi);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  protected readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogoRef');

  protected readonly trabajando = signal(false);
  protected readonly mensaje = signal('');
  protected readonly error = signal('');
  protected readonly matriz = rxResource({ stream: () => this.api.matrizDocente(this.id) });
  protected readonly errorCarga = computed(() => mensajeDeError(this.matriz.error()));

  protected validar(id: number): void {
    this.trabajando.set(true);
    this.error.set('');
    this.api.validar(id).subscribe({
      next: (r) => {
        this.trabajando.set(false);
        this.dialogo().nativeElement.close();
        this.mensaje.set(
          r.fichasGeneradas === 1
            ? 'Matriz validada. Se generó 1 ficha de privilegios.'
            : `Matriz validada. Se generaron ${r.fichasGeneradas} fichas de privilegios.`,
        );
        this.matriz.reload();
      },
      error: (e) => {
        this.trabajando.set(false);
        this.dialogo().nativeElement.close();
        this.error.set(mensajeDeError(e));
      },
    });
  }
}
