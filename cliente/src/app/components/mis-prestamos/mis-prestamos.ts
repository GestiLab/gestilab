import { Component, ElementRef, OnInit, inject, viewChild } from '@angular/core';
import { PrestamosService } from '../../services/prestamos.service';
import { ETIQUETA_ESTADO_PRESTAMO } from '../../models/prestamo';

// Este componente SOLO muestra lo que dice el servicio y le avisa lo que la persona hace.
// La fecha de devolución y el estado salen de la respuesta: aquí no se calcula nada (SCRUM-35 CA-6).
@Component({
  selector: 'app-mis-prestamos',
  styles: [`
    button { min-height: 44px; padding: 0 0.75rem; }
    .tabla { overflow-x: auto; }
    table { border-collapse: collapse; width: 100%; }
    th, td { text-align: left; padding: 0.4rem 0.6rem; border-bottom: 1px solid #ddd; }
    .solo-lector { position: absolute; width: 1px; height: 1px; overflow: hidden;
                   clip: rect(0 0 0 0); white-space: nowrap; }
  `],
  template: `
    <section>
      <h2 #encabezado tabindex="-1">Mis préstamos</h2>

      <!-- Región siempre presente para que el lector de pantalla anuncie los cambios (SCRUM-35 CA-5) -->
      <p role="status" aria-live="polite">
        @if (prestamos.cargando()) {
          Cargando tus préstamos…
        } @else if (prestamos.sinPrestamos()) {
          No tienes préstamos.
        } @else if (!prestamos.error()) {
          Tienes {{ prestamos.misPrestamos().length }} {{ prestamos.misPrestamos().length === 1 ? 'préstamo' : 'préstamos' }}
        }
      </p>

      <!-- Error y reintento (SCRUM-35 CA-5) -->
      <div role="alert">
        @if (prestamos.error()) {
          <p>{{ prestamos.error() }}</p>
        }
      </div>
      @if (prestamos.error()) {
        <button type="button" (click)="reintentar()">Reintentar</button>
      }

      <!-- Lista (SCRUM-35 CA-4) -->
      @if (prestamos.mostrarLista()) {
        <!-- tabindex y role: con teclado se puede desplazar la tabla cuando no cabe en pantallas angostas -->
        <div class="tabla" role="region" aria-label="Tabla de mis préstamos" tabindex="0">
          <table>
            <caption class="solo-lector">Mis préstamos</caption>
            <thead>
              <tr>
                <th scope="col">Unidad</th>
                <th scope="col">Estado</th>
                <th scope="col">Fecha de devolución</th>
              </tr>
            </thead>
            <tbody>
              @for (prestamo of prestamos.misPrestamos(); track prestamo.id) {
                <tr>
                  <td>{{ prestamos.numerosDeUnidad()[prestamo.unidadId] ?? prestamo.unidadId }}</td>
                  <td>{{ etiqueta(prestamo.estado) }}</td>
                  <td>{{ prestamo.estado === 'RECHAZADO' ? '—' : formatearFecha(prestamo.fechaDevolucionPrevista) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </section>
  `,
})
export class MisPrestamos implements OnInit {

  protected readonly prestamos = inject(PrestamosService);
  // Se tipa como parcial porque el servicio puede traer un estado que el cliente aún no conoce.
  protected readonly etiquetaEstado: Record<string, string | undefined> = ETIQUETA_ESTADO_PRESTAMO;

  // El encabezado de la pantalla: a donde se manda el foco cuando el botón Reintentar desaparece.
  private readonly encabezado = viewChild<ElementRef<HTMLElement>>('encabezado');

  // El modelo guarda los estados en minúscula (para usarlos dentro de una frase): en la tabla va con mayúscula inicial.
  protected etiqueta(estado: string): string {
    const texto = this.etiquetaEstado[estado] ?? estado;
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  // "2026-11-20" → "20/11/2026". Solo reordena el texto: no usa Date, porque Date interpretaría
  // la fecha en otra zona horaria y podría mostrar el día anterior.
  protected formatearFecha(fecha: string): string {
    const partes = fecha.split('-');
    return partes.length === 3 ? partes.reverse().join('/') : fecha;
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
