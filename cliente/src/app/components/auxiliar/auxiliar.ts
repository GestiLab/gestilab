import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, OnDestroy, OnInit, afterRenderEffect, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { PrestamosAuxiliarService } from '../../services/prestamos-auxiliar.service';
import { EtiquetaPrestamo } from '../etiqueta-prestamo/etiqueta-prestamo';
import { MAXIMO_OBSERVACION } from '../../models/prestamo';
import { formatearFecha } from '../../utils/formato';
import { Icono } from '../icono/icono';

type Accion = 'autorizar' | 'rechazar' | 'entregar' | 'recibir';
type Clave = 'autorizar' | 'entregar' | 'recibir' | 'cerrados';

// Foto que la persona eligió y todavía no se ha enviado: solo para mostrarla (nombre y miniatura).
interface Vista { nombre: string; url: string | null; }

// Este componente SOLO muestra lo que dice el servicio y le avisa lo que el auxiliar hace.
// Lo único propio son los archivos elegidos que todavía no se han enviado y la pestaña que se está viendo.
@Component({
  selector: 'app-auxiliar',
  imports: [NgTemplateOutlet, Icono, EtiquetaPrestamo],
  styles: [`

    /* Pestañas por estado: un vistazo y se sabe cuánto hay en cada una */
    .pestanas { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--s-2); margin: 0 0 var(--s-5); }
    .pestana { justify-content: space-between; padding: .5rem .5rem .5rem 1rem; border-color: var(--c-linea-fuerte); background: var(--c-superficie); color: var(--c-tinta); }
    .pestana[aria-selected='true'] { background: var(--c-marca); border-color: var(--c-marca); color: var(--c-fondo); }
    .pestana .cuenta { display: inline-grid; place-items: center; min-width: 1.75rem; height: 1.75rem; padding: 0 .45rem; border-radius: var(--r-pill); background: var(--c-marca-media); color: var(--c-marca-texto); font-size: var(--t-xs); font-weight: 700; }
    .pestana[aria-selected='true'] .cuenta { background: var(--c-fondo); color: var(--c-marca-texto); }
    .ayuda-pestana { color: var(--c-tinta-suave); margin: 0 0 var(--s-4); font-size: var(--t-sm); }

    .prestamo { display: flex; flex-direction: column; gap: var(--s-4); padding: var(--s-4) var(--s-5); min-width: 0; }
    .persona { display: flex; align-items: center; gap: var(--s-1); margin: 0; font-size: var(--t-xs); color: var(--c-tinta-suave); max-width: 100%; }
    .persona span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .fechas { display: flex; flex-wrap: wrap; gap: var(--s-1) var(--s-5); margin: 0; font-size: var(--t-sm); }
    .fechas div { display: flex; gap: var(--s-2); align-items: baseline; }
    .fechas dt { color: var(--c-tinta-suave); }
    .fechas dd { margin: 0; font-weight: 650; }

    .acciones { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-3); padding-top: var(--s-4); border-top: 1px solid var(--c-linea); }
    .acciones button { flex: 1 1 8rem; }
    .foto { flex: 1 1 100%; display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-3); min-width: 0; }
    .elegir { position: relative; flex: none; overflow: hidden; }
    .elegir input { position: absolute; inset: 0; width: 100%; height: 100%; min-height: 0; margin: 0; padding: 0; opacity: 0; cursor: pointer; }
    .elegir:focus-within { box-shadow: var(--anillo-foco); }
    .elegir--bloqueada { opacity: .6; }
    .elegir--bloqueada, .elegir--bloqueada input { cursor: not-allowed; }
    .seleccion { display: flex; align-items: center; gap: var(--s-2); flex: 1 1 8rem; min-width: 0; font-size: var(--t-sm); }
    .seleccion .mini { width: 2.75rem; height: 2.75rem; flex: none; object-fit: cover; border-radius: var(--r-sm); border: 1px solid var(--c-linea); }
    .seleccion .nombre-archivo { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; min-width: 0; }
    .seleccion .sin-foto { color: var(--c-tinta-suave); }
    .devolucion { flex: 1 1 100%; display: grid; gap: var(--s-3); min-width: 0; }
    .devolucion .casilla { display: flex; align-items: center; gap: var(--s-2); font-weight: 600; }
    .devolucion .casilla input { width: auto; min-height: 0; margin: 0; }
    .devolucion textarea { width: 100%; resize: vertical; }
    .observacion { margin: 0; font-size: var(--t-sm); overflow-wrap: anywhere; }
    .observacion dt { display: inline; color: var(--c-tinta-suave); }
    .observacion dd { display: inline; margin: 0; font-weight: 650; }
    .prestamo .aviso, .fotos .aviso { margin: 0; overflow-wrap: anywhere; }

    .fotos { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: var(--s-3); }
    .fotos figure { margin: 0; min-width: 0; }
    .fotos figcaption { font-size: var(--t-xs); font-weight: 650; color: var(--c-tinta-suave); }
    .fotos img { display: block; width: 100%; height: auto; max-height: 16rem; object-fit: cover; border-radius: var(--r-md); border: 1px solid var(--c-linea); background: var(--c-superficie-2); }
    .fotos .esqueleto { min-height: 7rem; display: grid; place-items: center; color: var(--c-tinta-suave); font-size: var(--t-sm); }

    .rejilla-tarjetas .esqueleto { min-height: 11rem; }
    .barra-panel { display: flex; justify-content: flex-end; margin-bottom: var(--s-3); }

    @media (min-width: 720px) {
      .pestanas { display: flex; flex-wrap: wrap; }
      .pestana { gap: var(--s-3); padding-left: 1.1rem; }
    }
  `],
  template: `
    <section aria-labelledby="titulo-auxiliar">
      <div class="cabecera-fila">
        <div class="pagina-cabecera">
          <h2 id="titulo-auxiliar" #encabezado tabindex="-1">Atender préstamos</h2>
          <p>Elige una pestaña y atiende cada solicitud, entrega o devolución.</p>
        </div>
        <button type="button" (click)="servicio.cargar()" [disabled]="servicio.cargando()">
          <app-icono nombre="i-refrescar" />Actualizar
        </button>
      </div>

      <!-- Regiones siempre presentes para que el lector de pantalla anuncie los cambios -->
      <div role="status" aria-live="polite">
        @if (servicio.cargando()) {
          <p class="texto-estado">Cargando préstamos…</p>
        } @else if (servicio.cargandoCerrados()) {
          <p class="texto-estado">Cargando devueltos…</p>
        } @else if (servicio.confirmacion()) {
          <p class="aviso aviso--exito"><app-icono nombre="i-ok" />{{ servicio.confirmacion() }}</p>
        }
      </div>
      <div role="alert">
        @if (servicio.error()) {
          <p class="aviso aviso--error"><app-icono nombre="i-alerta" />{{ servicio.error() }}</p>
        }
      </div>
      @if (servicio.error()) {
        <div class="acciones-error">
          <button type="button" (click)="servicio.cargar()" [disabled]="servicio.cargando()"><app-icono nombre="i-refrescar" />Reintentar</button>
        </div>
      }

      @if (servicio.cargando() && !servicio.mostrarListas()) {
        <div class="rejilla-tarjetas" aria-hidden="true">
          <div class="esqueleto"></div><div class="esqueleto"></div>
        </div>
      }

      @if (servicio.mostrarListas()) {
        <div class="pestanas" role="tablist" aria-label="Préstamos por estado">
          @for (pestana of pestanas; track pestana.clave; let i = $index) {
            <button type="button" role="tab" class="pestana pildora"
                    [id]="'pestana-' + pestana.clave"
                    [attr.aria-selected]="activa() === pestana.clave"
                    [attr.aria-controls]="'panel-' + pestana.clave"
                    [attr.tabindex]="activa() === pestana.clave ? 0 : -1"
                    (click)="elegir(pestana.clave)"
                    (keydown)="alTeclear($event, i)">
              <span>{{ pestana.texto }}</span>{{ ' ' }}
              @if (cuenta(pestana.clave); as n) {
                <span class="cuenta">{{ n.valor }}</span>
              }
            </button>
          }
        </div>
      }

      @if (servicio.mostrarListas()) {
        <div role="tabpanel" [id]="'panel-' + activa()" [attr.aria-labelledby]="'pestana-' + activa()">
          <p class="ayuda-pestana">{{ pestanaActiva().ayuda }}</p>

          @if (activa() === 'cerrados') {
            <div role="alert">
              @if (servicio.errorCerrados()) {
                <p class="aviso aviso--error"><app-icono nombre="i-alerta" />{{ servicio.errorCerrados() }}</p>
              }
            </div>
            @if (servicio.errorCerrados()) {
              <div class="acciones-error">
                <button type="button" (click)="servicio.cargarCerrados()" [disabled]="servicio.cargandoCerrados()"><app-icono nombre="i-refrescar" />Reintentar</button>
              </div>
            }
            @if (servicio.cargandoCerrados() && !servicio.cerradosVisibles()) {
              <div class="rejilla-tarjetas" aria-hidden="true"><div class="esqueleto"></div><div class="esqueleto"></div></div>
            }
            @if (servicio.cerradosVisibles()) {
              <div class="barra-panel">
                <button type="button" class="sutil" (click)="servicio.cargarCerrados()" [disabled]="servicio.cargandoCerrados()">
                  <app-icono nombre="i-refrescar" />Actualizar cerrados
                </button>
              </div>
              @if (servicio.cerrados().length === 0) {
                <div class="tarjeta estado-vacio">
                  <app-icono nombre="i-devuelto" />
                  <h3>Aún no hay devoluciones</h3>
                  <p>No hay préstamos cerrados. Los equipos que recibas de vuelta aparecerán aquí, con sus fotos.</p>
                </div>
              } @else {
                <ul class="rejilla-tarjetas" data-lista="cerrados" aria-label="Préstamos devueltos">
                  @for (prestamo of servicio.cerrados(); track prestamo.id) {
                    <li class="tarjeta prestamo">
                      <ng-container *ngTemplateOutlet="encabezadoTarjeta; context: { prestamo }" />
                      <dl class="fechas">
                        <div><dt>Solicitado el</dt><dd><time [attr.datetime]="prestamo.fechaSolicitud">{{ formatearFecha(prestamo.fechaSolicitud) }}</time></dd></div>
                        <div><dt>Devolución prevista el</dt><dd><time [attr.datetime]="prestamo.fechaDevolucionPrevista">{{ formatearFecha(prestamo.fechaDevolucionPrevista) }}</time></dd></div>
                        @if (prestamo.fechaEntrega) {
                          <div><dt>Entregado el</dt><dd><time [attr.datetime]="prestamo.fechaEntrega">{{ formatearFecha(prestamo.fechaEntrega) }}</time></dd></div>
                        }
                        @if (prestamo.fechaDevolucion) {
                          <div><dt>Devuelto el</dt><dd><time [attr.datetime]="prestamo.fechaDevolucion">{{ formatearFecha(prestamo.fechaDevolucion) }}</time></dd></div>
                        }
                      </dl>
                      @if (prestamo.observacionDevolucion) {
                        <dl class="observacion"><dt>Observación al recibir: </dt><dd>{{ prestamo.observacionDevolucion }}</dd></dl>
                      }
                      <div class="acciones">
                        <button type="button"
                                [attr.aria-expanded]="servicio.abierto() === prestamo.id"
                                [attr.aria-label]="(servicio.abierto() === prestamo.id ? 'Ocultar fotos' : 'Ver fotos') + ' del préstamo ' + prestamo.id"
                                (click)="alternarFotos(prestamo.id)">
                          <app-icono nombre="i-camara" />{{ servicio.abierto() === prestamo.id ? 'Ocultar fotos' : 'Ver fotos' }}
                        </button>
                      </div>
                      @if (servicio.abierto() === prestamo.id) {
                        <div class="fotos">
                          @for (foto of fotos; track foto.titulo) {
                            <figure>
                              <figcaption>{{ foto.titulo }}</figcaption>
                              @if (foto.datos().url; as url) {
                                <img [src]="url" [alt]="foto.titulo + ' del préstamo ' + prestamo.id" />
                              } @else if (foto.datos().error) {
                                <p class="aviso aviso--error" role="alert"><app-icono nombre="i-alerta" />{{ foto.datos().error }}</p>
                              } @else {
                                <div class="esqueleto">Cargando foto…</div>
                              }
                            </figure>
                          }
                        </div>
                      }
                    </li>
                  }
                </ul>
              }
            }
          } @else {
            @if (pestanaActiva().prestamos().length === 0) {
              <div class="tarjeta estado-vacio">
                <app-icono [nombre]="pestanaActiva().icono" />
                <h3>{{ pestanaActiva().vacioTitulo }}</h3>
                <p>{{ pestanaActiva().vacioTexto }}</p>
              </div>
            } @else {
              <ul class="rejilla-tarjetas" [attr.data-lista]="activa()" [attr.aria-label]="pestanaActiva().texto">
                @for (prestamo of pestanaActiva().prestamos(); track prestamo.id) {
                  <li class="tarjeta prestamo">
                    <ng-container *ngTemplateOutlet="encabezadoTarjeta; context: { prestamo }" />
                    <dl class="fechas">
                      <div><dt>Solicitado el</dt><dd><time [attr.datetime]="prestamo.fechaSolicitud">{{ formatearFecha(prestamo.fechaSolicitud) }}</time></dd></div>
                      <div><dt>Devolver el</dt><dd><time [attr.datetime]="prestamo.fechaDevolucionPrevista">{{ formatearFecha(prestamo.fechaDevolucionPrevista) }}</time></dd></div>
                    </dl>
                    <div class="acciones">
                      @if (pestanaActiva().accion !== 'autorizar') {
                        @let vista = vistaDe(pestanaActiva().accion, prestamo.id);
                        <div class="foto">
                          <label class="boton elegir" [class.elegir--bloqueada]="servicio.enProceso(prestamo.id)">
                            <app-icono nombre="i-camara" />{{ vista ? 'Cambiar foto' : 'Elegir foto' }}
                            <input type="file" accept="image/png,image/jpeg"
                                   [attr.aria-label]="(vista ? 'Cambiar foto para ' : 'Elegir foto para ') + pestanaActiva().accion + ' el préstamo ' + prestamo.id"
                                   [attr.aria-describedby]="servicio.aviso(prestamo.id) ? 'aviso-' + prestamo.id : null"
                                   [disabled]="servicio.enProceso(prestamo.id)"
                                   (change)="alElegirFoto(pestanaActiva().accion, prestamo.id, $event)" />
                          </label>
                          <div class="seleccion">
                            @if (vista) {
                              @if (vista.url) { <img class="mini" [src]="vista.url" alt="" /> }
                              <span class="nombre-archivo">{{ vista.nombre }}</span>
                            } @else {
                              <span class="sin-foto">Sin foto todavía</span>
                            }
                          </div>
                        </div>
                        @if (pestanaActiva().accion === 'recibir') {
                          <div class="devolucion">
                            <label class="casilla">
                              <input type="checkbox"
                                     [checked]="hayDanio(prestamo.id)"
                                     [disabled]="servicio.enProceso(prestamo.id)"
                                     (change)="alMarcarDanio(prestamo.id, $event)" />
                              Llegó con daño: queda en revisión
                            </label>
                            <label>
                              Observación {{ hayDanio(prestamo.id) ? '(obligatoria)' : '(opcional)' }}
                              <textarea rows="2"
                                        [attr.maxlength]="maximoObservacion"
                                        [attr.aria-label]="'Observación de la devolución del préstamo ' + prestamo.id"
                                        [value]="observacionDe(prestamo.id)"
                                        [disabled]="servicio.enProceso(prestamo.id)"
                                        (input)="alEscribirObservacion(prestamo.id, $event)"></textarea>
                            </label>
                          </div>
                        }
                      }
                      <button type="button"
                              class="principal"
                              [attr.aria-label]="pestanaActiva().boton + ' préstamo ' + prestamo.id"
                              [disabled]="servicio.enProceso(prestamo.id)"
                              (click)="actuar(pestanaActiva().accion, prestamo.id)">
                        {{ servicio.accionEnProceso(prestamo.id) === pestanaActiva().accion ? 'Enviando…' : pestanaActiva().boton }}
                      </button>
                      @if (pestanaActiva().accion === 'autorizar') {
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
                        <p class="aviso aviso--error"><app-icono nombre="i-alerta" />{{ aviso }}</p>
                      }
                    </div>
                  </li>
                }
              </ul>
            }
          }
        </div>
      }
    </section>

    <!-- Parte de arriba de cada tarjeta: equipo, persona y estado -->
    <ng-template #encabezadoTarjeta let-prestamo="prestamo">
      <div class="tarjeta-cabecera">
        <span class="insignia" aria-hidden="true"><app-icono nombre="i-equipo" /></span>
        <div class="tarjeta-titulos">
          <app-etiqueta-prestamo [estado]="prestamo.estado" />
          <h3>Préstamo {{ prestamo.id }} · Unidad {{ servicio.numerosDeUnidad()[prestamo.unidadId] ?? prestamo.unidadId }}</h3>
          <p class="persona"><app-icono nombre="i-usuario" /><span>Solicitante: {{ prestamo.solicitanteId }}</span></p>
        </div>
      </div>
    </ng-template>
  `,
})
export class Auxiliar implements OnInit, OnDestroy {

  protected readonly servicio = inject(PrestamosAuxiliarService);

  // Cada pestaña es un estado: los préstamos salen tal cual del servicio, sin reglas propias.
  protected readonly pestanas = [
    { clave: 'autorizar' as Clave, texto: 'Por autorizar', boton: 'Autorizar', accion: 'autorizar' as Accion,
      prestamos: this.servicio.pendientes, icono: 'i-arena',
      ayuda: 'Estas solicitudes esperan tu visto bueno antes de entregar el equipo.',
      vacioTitulo: 'No hay solicitudes por autorizar',
      vacioTexto: 'Cuando alguien pida un equipo que necesita tu visto bueno, aparecerá aquí.' },
    { clave: 'entregar' as Clave, texto: 'Por entregar', boton: 'Entregar', accion: 'entregar' as Accion,
      prestamos: this.servicio.solicitados, icono: 'i-lista',
      ayuda: 'Entrega el equipo y toma una foto de cómo queda en manos de la persona.',
      vacioTitulo: 'No hay equipos por entregar',
      vacioTexto: 'Las solicitudes listas para entregar aparecerán aquí.' },
    { clave: 'recibir' as Clave, texto: 'En préstamo', boton: 'Recibir', accion: 'recibir' as Accion,
      prestamos: this.servicio.entregados, icono: 'i-salida',
      ayuda: 'Cuando devuelvan un equipo, recíbelo y toma una foto de cómo llega.',
      vacioTitulo: 'No hay equipos en préstamo',
      vacioTexto: 'Los equipos que entregues aparecerán aquí hasta que los devuelvan.' },
    { clave: 'cerrados' as Clave, texto: 'Devueltos', boton: '', accion: 'recibir' as Accion,
      prestamos: this.servicio.cerrados, icono: 'i-devuelto',
      ayuda: 'Préstamos ya cerrados. Abre las fotos para ver cómo salió y cómo volvió cada equipo.',
      vacioTitulo: '', vacioTexto: '' },
  ];
  protected readonly fotos = [
    { titulo: 'Foto de entrega', datos: this.servicio.fotoEntrega },
    { titulo: 'Foto de devolución', datos: this.servicio.fotoDevolucion },
  ];
  protected readonly formatearFecha = formatearFecha;

  // Pestaña que la persona eligió. Mientras no elija, se muestra la primera que tenga préstamos.
  private readonly elegida = signal<Clave | null>(null);
  protected readonly activa = computed<Clave>(() => this.elegida() ?? 'autorizar');
  protected readonly pestanaActiva = computed(() => this.pestanas.find((p) => p.clave === this.activa())!);

  // Fotos elegidas, para mostrar su nombre y miniatura. La clave lleva la acción, igual que `elegidas`.
  private readonly vistas = signal<Readonly<Record<string, Vista>>>({});

  // RF-10: lo que el auxiliar escribe al recibir cada préstamo (daño y observación), por id de préstamo.
  private readonly danios = signal<Readonly<Record<number, boolean>>>({});
  private readonly observaciones = signal<Readonly<Record<number, string>>>({});
  protected readonly maximoObservacion = MAXIMO_OBSERVACION;

  private readonly encabezado = viewChild<ElementRef<HTMLElement>>('encabezado');

  // La clave lleva la acción: la foto de la entrega no debe servir después para la devolución.
  private readonly elegidas = new Map<string, File>();

  constructor() {
    // La pestaña inicial se decide una sola vez, cuando llegan las listas. Después no se mueve sola:
    // si la persona atiende el último préstamo de una pestaña, se queda ahí y ve que quedó vacía.
    effect(() => {
      if (!this.servicio.mostrarListas()) return;
      untracked(() => {
        if (this.elegida() !== null) return;
        this.elegida.set(this.pestanas.find((p) => p.clave !== 'cerrados' && p.prestamos().length > 0)?.clave ?? 'autorizar');
      });
    });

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
    for (const vista of Object.values(this.vistas())) {
      if (vista.url) URL.revokeObjectURL(vista.url);
    }
  }

  // Número que va en la pestaña. Los devueltos solo se cuentan cuando ya se pidieron: no se inventa el dato.
  protected cuenta(clave: Clave): { valor: number } | null {
    const pestana = this.pestanas.find((p) => p.clave === clave)!;
    if (clave === 'cerrados' && !this.servicio.cerradosVisibles()) return null;
    return { valor: pestana.prestamos().length };
  }

  protected elegir(clave: Clave): void {
    this.elegida.set(clave);
    // Los cerrados pueden ser muchos: solo se piden la primera vez que la persona abre su pestaña.
    if (clave === 'cerrados' && !this.servicio.cerradosVisibles() && !this.servicio.cargandoCerrados()) {
      this.servicio.cargarCerrados();
    }
  }

  // Flechas, Inicio y Fin cambian de pestaña y llevan el foco, como en cualquier barra de pestañas.
  protected alTeclear(evento: KeyboardEvent, indice: number): void {
    const total = this.pestanas.length;
    const destino = evento.key === 'ArrowRight' ? (indice + 1) % total
      : evento.key === 'ArrowLeft' ? (indice - 1 + total) % total
      : evento.key === 'Home' ? 0
      : evento.key === 'End' ? total - 1
      : null;
    if (destino === null) return;
    evento.preventDefault();
    const clave = this.pestanas[destino].clave;
    this.elegir(clave);
    document.getElementById(`pestana-${clave}`)?.focus();
  }

  protected vistaDe(accion: Accion, id: number): Vista | null {
    return this.vistas()[`${accion}-${id}`] ?? null;
  }

  protected alElegirFoto(accion: Accion, id: number, evento: Event): void {
    const foto = (evento.target as HTMLInputElement).files?.[0];
    const clave = `${accion}-${id}`;
    this.soltarVista(clave);
    if (foto) {
      this.elegidas.set(clave, foto);
      this.vistas.update((vistas) => ({ ...vistas, [clave]: { nombre: foto.name, url: this.crearMiniatura(foto) } }));
      this.servicio.quitarAviso(id);
    } else {
      this.elegidas.delete(clave);      // canceló la selección
    }
  }

  // La miniatura es solo un adorno: si el navegador no puede crearla, se muestra únicamente el nombre.
  private crearMiniatura(foto: File): string | null {
    try {
      return URL.createObjectURL(foto);
    } catch {
      return null;
    }
  }

  private soltarVista(clave: string): void {
    const anterior = this.vistas()[clave];
    if (anterior?.url) URL.revokeObjectURL(anterior.url);
    this.vistas.update(({ [clave]: _, ...resto }) => resto);
  }

  protected hayDanio(id: number): boolean {
    return this.danios()[id] ?? false;
  }

  protected observacionDe(id: number): string {
    return this.observaciones()[id] ?? '';
  }

  protected alMarcarDanio(id: number, evento: Event): void {
    this.danios.update((actuales) => ({ ...actuales, [id]: (evento.target as HTMLInputElement).checked }));
    this.servicio.quitarAviso(id);
  }

  protected alEscribirObservacion(id: number, evento: Event): void {
    this.observaciones.update((actuales) => ({ ...actuales, [id]: (evento.target as HTMLTextAreaElement).value }));
    this.servicio.quitarAviso(id);
  }

  protected actuar(accion: Accion, id: number): void {
    const foto = this.elegidas.get(`${accion}-${id}`) ?? null;
    switch (accion) {
      case 'autorizar': return this.servicio.autorizar(id);
      case 'rechazar':  return this.servicio.rechazar(id);
      case 'entregar':  return this.servicio.entregar(id, foto);
      case 'recibir':   return this.servicio.recibir(id, foto, { conDanio: this.hayDanio(id), observacion: this.observacionDe(id) });
    }
  }

  protected alternarFotos(id: number): void {
    if (this.servicio.abierto() === id) this.servicio.cerrarFotos();
    else this.servicio.abrirFotos(id);
  }
}
