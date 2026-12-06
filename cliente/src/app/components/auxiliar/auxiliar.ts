import { Component, ElementRef, OnDestroy, OnInit, afterRenderEffect, inject, viewChild } from '@angular/core';
import { PrestamosAuxiliarService } from '../../services/prestamos-auxiliar.service';

type Accion = 'autorizar' | 'rechazar' | 'entregar' | 'recibir';

// Este componente SOLO muestra lo que dice el servicio y le avisa lo que el auxiliar hace.
// Lo único propio son los archivos elegidos que todavía no se han enviado.
@Component({
  selector: 'app-auxiliar',
  styles: [`
    button { min-height: 44px; padding: 0 0.75rem; }
    input[type='file'] { min-height: 44px; max-width: 100%; }
    .tabla { overflow-x: auto; }
    table { border-collapse: collapse; width: 100%; }
    th, td { text-align: left; padding: 0.4rem 0.6rem; border-bottom: 1px solid #ddd; vertical-align: top; }
    .accion { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; }
    .aviso { color: #a30000; margin: 0.4rem 0 0; }
    .fotos { display: flex; flex-wrap: wrap; gap: 1rem; }
    .fotos figure { margin: 0; }
    .fotos img { display: block; max-width: min(100%, 320px); height: auto; }
    .solo-lector { position: absolute; width: 1px; height: 1px; overflow: hidden;
                   clip: rect(0 0 0 0); white-space: nowrap; }
  `],
  template: `
    <section>
      <h2 #encabezado tabindex="-1">Atender préstamos</h2>

      <button type="button" (click)="servicio.cargar()" [disabled]="servicio.cargando()">Actualizar</button>

      <!-- Regiones siempre presentes para que el lector de pantalla anuncie los cambios -->
      <p role="status" aria-live="polite">
        @if (servicio.cargando()) {
          Cargando préstamos…
        } @else if (servicio.confirmacion()) {
          {{ servicio.confirmacion() }}
        }
      </p>
      <div role="alert">
        @if (servicio.error()) {
          <p class="aviso">{{ servicio.error() }}</p>
        }
      </div>

      @if (servicio.mostrarListas()) {
        @for (seccion of secciones; track seccion.accion) {
          <h3>{{ seccion.titulo }} ({{ seccion.prestamos().length }})</h3>
          @if (seccion.prestamos().length === 0) {
            <p>No hay préstamos en esta lista.</p>
          } @else {
            <div class="tabla">
              <table [attr.data-lista]="seccion.accion">
                <caption class="solo-lector">{{ seccion.titulo }}</caption>
                <thead>
                  <tr>
                    <th scope="col">Préstamo</th>
                    <th scope="col">Unidad</th>
                    <th scope="col">Persona</th>
                    <th scope="col">Solicitado</th>
                    <th scope="col">Devolución prevista</th>
                    <th scope="col">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  @for (prestamo of seccion.prestamos(); track prestamo.id) {
                    <tr>
                      <td>{{ prestamo.id }}</td>
                      <td>{{ prestamo.unidadId }}</td>
                      <td>{{ prestamo.solicitanteId }}</td>
                      <td>{{ formatearFecha(prestamo.fechaSolicitud) }}</td>
                      <td>{{ formatearFecha(prestamo.fechaDevolucionPrevista) }}</td>
                      <td>
                        <div class="accion">
                          @if (seccion.accion !== 'autorizar') {
                            <input type="file" accept="image/png,image/jpeg"
                                   [attr.aria-label]="'Foto para ' + seccion.accion + ' el préstamo ' + prestamo.id"
                                   [attr.aria-describedby]="servicio.aviso(prestamo.id) ? 'aviso-' + prestamo.id : null"
                                   [disabled]="servicio.enProceso(prestamo.id)"
                                   (change)="alElegirFoto(seccion.accion, prestamo.id, $event)" />
                          }
                          <button type="button"
                                  [attr.aria-label]="seccion.boton + ' préstamo ' + prestamo.id"
                                  [disabled]="servicio.enProceso(prestamo.id)"
                                  (click)="actuar(seccion.accion, prestamo.id)">
                            {{ servicio.accionEnProceso(prestamo.id) === seccion.accion ? 'Enviando…' : seccion.boton }}
                          </button>
                          @if (seccion.accion === 'autorizar') {
                            <button type="button"
                                    [attr.aria-label]="'Rechazar préstamo ' + prestamo.id"
                                    [disabled]="servicio.enProceso(prestamo.id)"
                                    (click)="actuar('rechazar', prestamo.id)">
                              {{ servicio.accionEnProceso(prestamo.id) === 'rechazar' ? 'Enviando…' : 'Rechazar' }}
                            </button>
                          }
                        </div>
                        <div role="alert" [id]="'aviso-' + prestamo.id">
                          @if (servicio.aviso(prestamo.id); as aviso) {
                            <p class="aviso">{{ aviso }}</p>
                          }
                        </div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        }
      }

      <!-- Préstamos cerrados y sus fotos (CA-5) -->
      <h3>Cerrados</h3>
      <button type="button" (click)="servicio.cargarCerrados()" [disabled]="servicio.cargandoCerrados()">
        {{ servicio.cerradosVisibles() ? 'Actualizar cerrados' : 'Ver cerrados' }}
      </button>
      <div role="alert">
        @if (servicio.errorCerrados()) {
          <p class="aviso">{{ servicio.errorCerrados() }}</p>
        }
      </div>
      @if (servicio.cerradosVisibles()) {
        @if (servicio.cerrados().length === 0) {
          <p>No hay préstamos cerrados.</p>
        } @else {
          <div class="tabla">
            <table data-lista="cerrados">
              <caption class="solo-lector">Préstamos cerrados</caption>
              <thead>
                <tr>
                  <th scope="col">Préstamo</th>
                  <th scope="col">Unidad</th>
                  <th scope="col">Persona</th>
                  <th scope="col">Fotos</th>
                </tr>
              </thead>
              <tbody>
                @for (prestamo of servicio.cerrados(); track prestamo.id) {
                  <tr>
                    <td>{{ prestamo.id }}</td>
                    <td>{{ prestamo.unidadId }}</td>
                    <td>{{ prestamo.solicitanteId }}</td>
                    <td>
                      <button type="button"
                              [attr.aria-expanded]="servicio.abierto() === prestamo.id"
                              [attr.aria-label]="(servicio.abierto() === prestamo.id ? 'Ocultar fotos' : 'Ver fotos') + ' del préstamo ' + prestamo.id"
                              (click)="alternarFotos(prestamo.id)">
                        {{ servicio.abierto() === prestamo.id ? 'Ocultar fotos' : 'Ver fotos' }}
                      </button>
                      @if (servicio.abierto() === prestamo.id) {
                        <div class="fotos">
                          @for (foto of fotos; track foto.titulo) {
                            <figure>
                              <figcaption>{{ foto.titulo }}</figcaption>
                              @if (foto.datos().url; as url) {
                                <img [src]="url" [alt]="foto.titulo + ' del préstamo ' + prestamo.id" />
                              } @else if (foto.datos().error) {
                                <p class="aviso" role="alert">{{ foto.datos().error }}</p>
                              } @else {
                                <p>Cargando foto…</p>
                              }
                            </figure>
                          }
                        </div>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      }
    </section>
  `,
})
export class Auxiliar implements OnInit, OnDestroy {

  protected readonly servicio = inject(PrestamosAuxiliarService);

  protected readonly secciones = [
    { titulo: 'Pendientes de autorización', boton: 'Autorizar', accion: 'autorizar' as Accion, prestamos: this.servicio.pendientes },
    { titulo: 'Solicitados, esperan entrega', boton: 'Entregar', accion: 'entregar' as Accion, prestamos: this.servicio.solicitados },
    { titulo: 'Entregados, esperan devolución', boton: 'Recibir', accion: 'recibir' as Accion, prestamos: this.servicio.entregados },
  ];
  protected readonly fotos = [
    { titulo: 'Foto de entrega', datos: this.servicio.fotoEntrega },
    { titulo: 'Foto de devolución', datos: this.servicio.fotoDevolucion },
  ];

  private readonly encabezado = viewChild<ElementRef<HTMLElement>>('encabezado');

  // La clave lleva la acción: la foto de la entrega no debe servir después para la devolución.
  private readonly elegidas = new Map<string, File>();

  constructor() {
    // Al terminar una acción la fila sale de su lista y el foco del teclado se perdería.
    afterRenderEffect(() => {
      if (this.servicio.confirmacion() && document.activeElement === document.body) {
        this.encabezado()?.nativeElement.focus();
      }
    });
  }

  ngOnInit(): void {
    this.servicio.limpiarMensajes();
    this.servicio.cargar();
  }

  ngOnDestroy(): void {
    this.servicio.cerrarFotos();
  }

  protected alElegirFoto(accion: Accion, id: number, evento: Event): void {
    const foto = (evento.target as HTMLInputElement).files?.[0];
    const clave = `${accion}-${id}`;
    if (foto) {
      this.elegidas.set(clave, foto);
      this.servicio.quitarAviso(id);
    } else {
      this.elegidas.delete(clave);      // canceló la selección
    }
  }

  protected actuar(accion: Accion, id: number): void {
    const foto = this.elegidas.get(`${accion}-${id}`) ?? null;
    switch (accion) {
      case 'autorizar': return this.servicio.autorizar(id);
      case 'rechazar':  return this.servicio.rechazar(id);
      case 'entregar':  return this.servicio.entregar(id, foto);
      case 'recibir':   return this.servicio.recibir(id, foto);
    }
  }

  protected alternarFotos(id: number): void {
    if (this.servicio.abierto() === id) this.servicio.cerrarFotos();
    else this.servicio.abrirFotos(id);
  }

  // "2026-11-20" → "20/11/2026". Solo reordena el texto: Date podría mostrar el día anterior.
  protected formatearFecha(fecha: string): string {
    const partes = fecha.split('-');
    return partes.length === 3 ? partes.reverse().join('/') : fecha;
  }
}
