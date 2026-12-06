import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, OnInit, inject, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PrestamosService } from '../../services/prestamos.service';
import { EtiquetaPrestamo } from '../etiqueta-prestamo/etiqueta-prestamo';
import { formatearFecha } from '../../utils/formato';
import { Icono } from '../icono/icono';

// Frase corta, en lenguaje simple, que dice qué sigue en cada estado.
const AYUDA_ESTADO: Record<string, string | undefined> = {
  PENDIENTE_AUTORIZACION: 'Esperando que el auxiliar apruebe tu solicitud.',
  SOLICITADO: 'Tu solicitud está lista. Pasa por el laboratorio a recoger el equipo.',
  ENTREGADO: 'Ya tienes el equipo contigo.',
  DEVUELTO: 'Ya lo devolviste. ¡Gracias!',
  RECHAZADO: 'No se aprobó esta solicitud.',
};

// Este componente SOLO muestra lo que dice el servicio y le avisa lo que la persona hace.
// La fecha de devolución y el estado salen de la respuesta: aquí no se calcula nada (SCRUM-35 CA-6).
@Component({
  selector: 'app-mis-prestamos',
  imports: [NgTemplateOutlet, RouterLink, Icono, EtiquetaPrestamo],
  styles: [`
    .resumen { color: var(--c-tinta-suave); margin: 0 0 var(--s-4); }
    .prestamo { display: flex; flex-direction: column; gap: var(--s-3); padding: var(--s-4) var(--s-5); }
    .ayuda { margin: 0; color: var(--c-tinta-suave); font-size: var(--t-sm); }
    .plazo { display: flex; align-items: center; gap: var(--s-3); margin: 0; padding: var(--s-3) var(--s-4); border-radius: var(--r-md); background: var(--c-marca-suave); color: var(--c-marca-texto); font-size: var(--t-sm); }
    .plazo .icono { width: 1.4rem; height: 1.4rem; }
    .plazo strong { font-size: var(--t-base); white-space: nowrap; }
    .plazo--previsto { background: var(--c-superficie-2); color: var(--c-tinta-suave); }
  `],
  template: `
    <section aria-labelledby="titulo-mis-prestamos">
      <div class="pagina-cabecera">
        <h2 id="titulo-mis-prestamos" #encabezado tabindex="-1">Mis préstamos</h2>
        <p>Mira cómo va cada equipo que pediste y cuándo debes devolverlo.</p>
      </div>

      <!-- Región siempre presente para que el lector de pantalla anuncie los cambios (SCRUM-35 CA-5) -->
      <div role="status" aria-live="polite">
        @if (prestamos.cargando()) {
          <p class="texto-estado">Cargando tus préstamos…</p>
        } @else if (prestamos.sinPrestamos()) {
          <div class="tarjeta estado-vacio">
            <app-icono nombre="i-prestamos" />
            <h3>No tienes préstamos</h3>
            <p>Aún no tienes préstamos. Cuando solicites un equipo, aparecerá aquí.</p>
            <a class="boton principal" routerLink="/catalogo"><app-icono nombre="i-catalogo" />Ir al catálogo</a>
          </div>
        } @else if (!prestamos.error()) {
          <p class="resumen">Tienes {{ prestamos.misPrestamos().length }} {{ prestamos.misPrestamos().length === 1 ? 'préstamo' : 'préstamos' }}</p>
        }
      </div>

      <!-- Error y reintento (SCRUM-35 CA-5) -->
      <div role="alert">
        @if (prestamos.error()) {
          <p class="aviso aviso--error"><app-icono nombre="i-alerta" />{{ prestamos.error() }}</p>
        }
      </div>
      @if (prestamos.error()) {
        <div class="acciones-error">
          <button type="button" (click)="reintentar()"><app-icono nombre="i-refrescar" />Reintentar</button>
        </div>
      }

      @if (prestamos.cargando() && !prestamos.mostrarLista()) {
        <div class="rejilla-tarjetas" aria-hidden="true">
          <div class="esqueleto"></div><div class="esqueleto"></div><div class="esqueleto"></div>
        </div>
      }

      <!-- Lista (SCRUM-35 CA-4) -->
      @if (prestamos.mostrarLista()) {
        <ul class="rejilla-tarjetas" aria-label="Mis préstamos">
          @for (prestamo of prestamos.misPrestamos(); track prestamo.id) {
            <li class="tarjeta prestamo">
              <div class="tarjeta-cabecera">
                <span class="insignia" aria-hidden="true"><app-icono nombre="i-equipo" /></span>
                <div class="tarjeta-titulos">
                  <app-etiqueta-prestamo [estado]="prestamo.estado" />
                  <h3>Unidad {{ prestamos.numerosDeUnidad()[prestamo.unidadId] ?? prestamo.unidadId }}</h3>
                </div>
              </div>
              @if (ayuda(prestamo.estado); as frase) {
                <p class="ayuda">{{ frase }}</p>
              }
              @switch (prestamo.estado) {
                @case ('SOLICITADO') { <ng-container *ngTemplateOutlet="plazoActivo; context: { fecha: prestamo.fechaDevolucionPrevista }" /> }
                @case ('ENTREGADO') { <ng-container *ngTemplateOutlet="plazoActivo; context: { fecha: prestamo.fechaDevolucionPrevista }" /> }
                @case ('RECHAZADO') { }
                @case ('DEVUELTO') { }
                @default {
                  <p class="plazo plazo--previsto">
                    <app-icono nombre="i-retrasos" />
                    <span>Devolución prevista: <strong><time [attr.datetime]="prestamo.fechaDevolucionPrevista">{{ formatearFecha(prestamo.fechaDevolucionPrevista) }}</time></strong></span>
                  </p>
                }
              }
            </li>
          }
        </ul>
      }
    </section>

    <!-- El plazo que importa: va grande y con ícono para que no se pase -->
    <ng-template #plazoActivo let-fecha="fecha">
      <p class="plazo">
        <app-icono nombre="i-retrasos" />
        <span>Devuelve el equipo antes del <strong><time [attr.datetime]="fecha">{{ formatearFecha(fecha) }}</time></strong></span>
      </p>
    </ng-template>
  `,
})
export class MisPrestamos implements OnInit {

  protected readonly prestamos = inject(PrestamosService);
  protected readonly formatearFecha = formatearFecha;

  // El encabezado de la pantalla: a donde se manda el foco cuando el botón Reintentar desaparece.
  private readonly encabezado = viewChild<ElementRef<HTMLElement>>('encabezado');

  // Un estado que el cliente aún no conoce no lleva frase de ayuda: la etiqueta ya lo muestra tal cual.
  protected ayuda(estado: string): string | undefined {
    return AYUDA_ESTADO[estado];
  }

  ngOnInit(): void {
    this.prestamos.cargarMisPrestamos();
  }

  // Al pulsar Reintentar el error se limpia y el botón sale de la pantalla. Sin esto, quien usa
  // teclado o lector de pantalla se quedaría con el foco perdido: se pasa al encabezado.
  protected reintentar(): void {
    this.prestamos.reintentar();
    this.encabezado()?.nativeElement.focus();
  }
}
