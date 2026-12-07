import { Component, ElementRef, OnInit, inject, viewChild } from '@angular/core';
import { RetrasosService } from '../../services/retrasos.service';
import { Icono } from '../icono/icono';
import { formatearFecha } from '../../utils/formato';

// Este componente SOLO muestra lo que dice el servicio y le avisa lo que la persona hace.
// Los días de retraso salen de la respuesta: aquí no se calcula nada con la fecha del navegador.
@Component({
  selector: 'app-retrasos',
  imports: [Icono],
  styles: [`
    .cifra-tarjeta { display: flex; align-items: center; gap: var(--s-4); margin-bottom: var(--s-5); background: var(--e-retraso-bg); color: var(--e-retraso-fg); border-color: var(--e-error-borde); }
    .cifra { font-size: clamp(2.6rem, 2rem + 3vw, 3.6rem); font-weight: 700; line-height: 1; letter-spacing: -0.03em; min-width: 1.2ch; }
    .cifra-texto { display: flex; flex-direction: column; gap: var(--s-1); }
    .cifra-texto strong { font-size: var(--t-lg); line-height: 1.25; }
    .cifra-texto span { font-size: var(--t-sm); }
    .retraso { display: flex; flex-direction: column; gap: var(--s-4); padding: var(--s-4) var(--s-5); }
    .retraso .tarjeta-cabecera { align-items: center; }
    .tarjeta-titulos p { margin: 0; font-size: var(--t-xs); color: var(--c-tinta-suave); }
    .datos { display: grid; gap: var(--s-2); margin: 0; font-size: var(--t-sm); }
    .datos div { display: flex; gap: var(--s-2); align-items: baseline; min-width: 0; }
    .datos dt { flex: none; color: var(--c-tinta-suave); }
    .datos dd { margin: 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
  `],
  template: `
    <section aria-labelledby="titulo-retrasos">
      <div class="pagina-cabecera">
        <h2 id="titulo-retrasos" #encabezado tabindex="-1">Préstamos retrasados</h2>
        <p>Equipos que ya pasaron su fecha de devolución.</p>
      </div>

      <!-- Región siempre presente para que el lector de pantalla anuncie los cambios -->
      <div role="status" aria-live="polite">
        @if (retrasos.cargando()) {
          <p class="texto-estado">Cargando retrasos…</p>
        } @else if (retrasos.sinRetrasos()) {
          <div class="tarjeta estado-vacio">
            <app-icono nombre="i-ok" />
            <h3>¡Todo al día!</h3>
            <p>No hay préstamos retrasados.</p>
          </div>
        } @else if (!retrasos.error()) {
          <div class="tarjeta cifra-tarjeta">
            <span class="cifra">{{ retrasos.retrasos().length }}</span>{{ ' ' }}
            <p class="cifra-texto">
              <strong>{{ retrasos.retrasos().length === 1 ? 'préstamo con retraso' : 'préstamos con retraso' }}</strong>
              <span>Recuérdales devolver el equipo cuanto antes.</span>
            </p>
          </div>
        }
      </div>

      <!-- Error y reintento (CA-3) -->
      <div role="alert">
        @if (retrasos.error()) {
          <p class="aviso aviso--error"><app-icono nombre="i-alerta" />{{ retrasos.error() }}</p>
        }
      </div>
      @if (retrasos.error()) {
        <div class="acciones-error">
          <button type="button" (click)="reintentar()"><app-icono nombre="i-refrescar" />Reintentar</button>
        </div>
      }

      @if (retrasos.cargando() && !retrasos.mostrarLista()) {
        <div class="rejilla-tarjetas" aria-hidden="true">
          <div class="esqueleto"></div><div class="esqueleto"></div>
        </div>
      }

      <!-- Lista (CA-1): una tarjeta por préstamo, en el orden en que lo entrega el servicio -->
      @if (retrasos.mostrarLista()) {
        <ul class="rejilla-tarjetas" aria-label="Préstamos retrasados">
          @for (retraso of retrasos.retrasos(); track retraso.prestamoId) {
            <li class="tarjeta retraso">
              <div class="tarjeta-cabecera">
                <span class="insignia" aria-hidden="true"><app-icono nombre="i-equipo" /></span>
                <div class="tarjeta-titulos">
                  <h3>Unidad {{ retrasos.numerosDeUnidad()[retraso.unidadId] ?? retraso.unidadId }}</h3>
                  <p>Préstamo {{ retraso.prestamoId }}</p>
                </div>
                <span class="etiqueta etiqueta--retraso">
                  <app-icono nombre="i-alerta" />{{ retraso.diasRetraso }} {{ retraso.diasRetraso === 1 ? 'día' : 'días' }} de retraso
                </span>
              </div>
              <dl class="datos">
                <div><dt>Persona</dt><dd>{{ retraso.solicitanteId }}</dd></div>
                <div><dt>Debía devolverlo el</dt><dd><time [attr.datetime]="retraso.fechaDevolucionPrevista">{{ formatearFecha(retraso.fechaDevolucionPrevista) }}</time></dd></div>
              </dl>
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class Retrasos implements OnInit {

  protected readonly retrasos = inject(RetrasosService);

  // El encabezado de la pantalla: a donde se manda el foco cuando el botón Reintentar desaparece.
  private readonly encabezado = viewChild<ElementRef<HTMLElement>>('encabezado');

  ngOnInit(): void {
    this.retrasos.cargar();
  }

  // Al pulsar Reintentar el error se limpia y el botón sale de la pantalla. Sin esto, quien usa
  // teclado o lector de pantalla se quedaría con el foco perdido. Se pasa al encabezado, y la
  // región de estado anuncia "Cargando retrasos…".
  protected reintentar(): void {
    this.retrasos.reintentar();
    this.encabezado()?.nativeElement.focus();
  }

  protected readonly formatearFecha = formatearFecha;
}
