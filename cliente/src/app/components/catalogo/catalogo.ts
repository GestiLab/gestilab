import { Component, ElementRef, OnDestroy, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, filter, map } from 'rxjs';
import { CatalogoService } from '../../services/catalogo.service';
import { PrestamosService } from '../../services/prestamos.service';
import { AuthService } from '../../auth/auth-service';
import { ROLES_SOLICITAR } from '../../auth/roles';
import { EstadoUnidad, Unidad, estadosFiltrables } from '../../models/unidad';
import { Icono } from '../icono/icono';
import { EtiquetaUnidad, aspectoDeEstado } from '../etiqueta-unidad/etiqueta-unidad';
import { iconoDeTipo } from '../../utils/equipo';
import { formatearFecha } from '../../utils/formato';

// Texto de cada píldora de estado (en plural, porque filtra una lista). Los permisos NO van aquí:
// qué estados ve cada rol sale de `estadosFiltrables` (models/unidad.ts).
const TEXTO_FILTRO_ESTADO: Record<EstadoUnidad, string> = {
  DISPONIBLE: 'Disponibles',
  PRESTADA: 'Prestados',
  EN_REVISION: 'En revisión',
  FUERA_DE_SERVICIO: 'Fuera de servicio',
  NO_DISPONIBLE: 'No disponibles',
};

// Este componente SOLO muestra lo que dice el servicio y le avisa lo que el
// usuario hace. No guarda copias del estado ni decide reglas de negocio (CA-6).
@Component({
  selector: 'app-catalogo',
  imports: [Icono, EtiquetaUnidad, NgTemplateOutlet],
  styles: [`
    button[aria-disabled='true'] { opacity: 0.6; cursor: not-allowed; }

    /* Panel de filtros */
    .filtros { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--s-4); padding: var(--s-4) var(--s-5); margin-bottom: var(--s-4); }
    .filtros > div { min-width: 0; }
    .grupo-titulo { margin: 0 0 var(--s-1); font-size: var(--t-xs); font-weight: 650; letter-spacing: .06em;
                    text-transform: uppercase; color: var(--c-tinta-suave); }
    .filtros .pildoras { margin-bottom: 0; padding-bottom: var(--s-1); }
    .busqueda label { margin-bottom: var(--s-1); }
    .campo-busqueda { position: relative; max-width: 30rem; }
    .campo-busqueda app-icono { position: absolute; left: var(--s-4); top: 50%; transform: translateY(-50%);
                             color: var(--c-tinta-suave); pointer-events: none; z-index: 1; }
    .campo-busqueda input { width: 100%; padding-left: 2.9rem; border-radius: var(--r-pill); }

    /* Cuántos resultados hay, qué filtros y cómo verlos */
    .barra-resultados { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-2) var(--s-4);
                        margin-bottom: var(--s-4); min-height: var(--objetivo-min); }
    .conteo { margin: 0; flex: 1 1 14rem; color: var(--c-tinta-suave); font-size: var(--t-sm); }
    .vista { display: flex; gap: var(--s-2); }
    .vista .pildora { padding: .5rem .9rem; }

    /* Aviso de la solicitud: se queda a la vista aunque la persona haya bajado por la lista */
    .solicitud { position: sticky; top: var(--s-3); z-index: 5; }
    .solicitud .aviso { box-shadow: var(--sombra-2); }
    .aviso .acciones { margin-top: var(--s-2); }

    /* Rejilla de tarjetas: 1, 2 o 3 columnas según el ancho que tenga el contenido (no la pantalla) */
    .resultados { container-type: inline-size; }
    .rejilla { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--s-4); margin: 0; padding: 0; list-style: none; }
    @container (min-width: 36rem) { .rejilla { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @container (min-width: 56rem) { .rejilla { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
    .equipo { display: flex; flex-direction: column; justify-content: space-between; gap: var(--s-4);
              padding: var(--s-4) var(--s-5); min-height: 9.5rem; }
    .equipo-cabecera { display: flex; align-items: center; gap: var(--s-3); min-width: 0; }
    .equipo-icono { display: grid; place-items: center; flex: none; width: 3.25rem; height: 3.25rem;
                    border-radius: var(--r-md); background: var(--c-marca-suave); color: var(--c-marca-texto); }
    .equipo-icono .icono { width: 2rem; height: 2rem; }
    .equipo-texto { display: grid; gap: .1rem; min-width: 0; }
    .equipo-tipo { font-size: var(--t-base); font-weight: 650; color: var(--c-titulo); overflow-wrap: anywhere; }
    .equipo-inv { font-size: var(--t-sm); color: var(--c-tinta-suave); }
    .equipo-pie { min-height: var(--objetivo-min); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--s-3); }
    .esqueleto-tarjeta { min-height: 9.5rem; border-radius: var(--r-lg); }

    /* Vista de lista (auxiliar): tabla accesible para comparar con calma */
    .tipo-celda { display: inline-flex; align-items: center; line-height: 1.2; gap: var(--s-2); font-weight: 600; color: var(--c-titulo); }
    .tipo-celda .icono { width: 1.6rem; height: 1.6rem; color: var(--c-marca-texto); }

    /* Paginación */
    /* En pantallas anchas las píldoras se acomodan en varias líneas; en el celular se desplazan en horizontal */
    @media (min-width: 600px) { .filtros .pildoras { flex-wrap: wrap; overflow: visible; } }
    @media (max-width: 599px) {
      .filtros { padding: var(--s-4); }
      .paginacion { display: grid; grid-template-columns: 1fr 1fr; }
      .paginacion .pagina { grid-column: 1 / -1; grid-row: 1; }
      .solicitud { top: 4.75rem; }   /* debajo de la barra superior fija del móvil */
    }
  `],
  template: `
    <section aria-labelledby="titulo-catalogo">
      <div class="pagina-cabecera">
        <h2 id="titulo-catalogo">Catálogo de equipos</h2>
        <p>Encuentra el equipo que necesitas: elige un estado o un tipo, o busca por nombre.</p>
      </div>

      <!-- Filtros (CA-7, CA-8): píldoras de estado y de tipo, y búsqueda por nombre -->
      <div class="filtros tarjeta">
        <div class="busqueda">
          <label for="buscar-equipo">Buscar por nombre</label>
          <div class="campo-busqueda">
            <app-icono nombre="i-lupa" />
            <input #cajaBusqueda id="buscar-equipo" type="search" placeholder="Ej. multi" (input)="alEscribir($event)" />
          </div>
        </div>

        <div>
          <p class="grupo-titulo" id="grupo-estado">Estado</p>
          <div class="pildoras" role="group" aria-labelledby="grupo-estado">
            <button type="button" class="pildora" [attr.aria-pressed]="catalogo.estado() === null"
                    (click)="elegirEstado(null)">
              <app-icono nombre="i-lista" />Todos
            </button>
            @for (estado of estadosOfrecidos(); track estado) {
              <button type="button" class="pildora" [attr.aria-pressed]="catalogo.estado() === estado"
                      (click)="elegirEstado(estado)">
                <app-icono [nombre]="icono(estado)" />{{ textoFiltro[estado] }}
              </button>
            }
          </div>
        </div>

        <div>
          <p class="grupo-titulo" id="grupo-tipo">Tipo de equipo</p>
          <div class="pildoras" role="group" aria-labelledby="grupo-tipo">
            <button type="button" class="pildora" [attr.aria-pressed]="catalogo.tipoId() === null"
                    (click)="elegirTipo(null)">
              <app-icono nombre="i-catalogo" />Todos
            </button>
            @for (tipo of catalogo.tipos(); track tipo.id) {
              <button type="button" class="pildora" [attr.aria-pressed]="catalogo.tipoId() === tipo.id"
                      (click)="elegirTipo(tipo.id)">
                <app-icono [nombre]="iconoTipo(tipo.nombre)" />{{ tipo.nombre }}
              </button>
            }
          </div>
        </div>
      </div>

      <div class="barra-resultados">
        <!-- Región que siempre está en pantalla, para que el lector de pantalla anuncie los cambios (CA-4, CA-10) -->
        <p class="conteo" role="status" aria-live="polite">
          @if (catalogo.cargando()) {
            Cargando catálogo…
          } @else if (catalogo.sinResultados()) {
            Mostrando 0 de 0 equipos
          } @else if (!catalogo.error()) {
            Mostrando {{ catalogo.unidades().length }} de {{ catalogo.totalElementos() }} equipos
          }
        </p>
        @if (catalogo.hayFiltros() && !catalogo.sinResultados()) {
          <button type="button" class="sutil" (click)="quitarFiltros()"><app-icono nombre="i-x" />Quitar filtros</button>
        }
        @if (puedeElegirVista()) {
          <div class="vista" role="group" aria-label="Forma de ver los equipos">
            <button type="button" class="pildora" [attr.aria-pressed]="vista() === 'tarjetas'" (click)="vista.set('tarjetas')">
              <app-icono nombre="i-unidades" />Tarjetas
            </button>
            <button type="button" class="pildora" [attr.aria-pressed]="vista() === 'lista'" (click)="vista.set('lista')">
              <app-icono nombre="i-lista" />Lista
            </button>
          </div>
        }
      </div>

      <!-- Error y reintento (CA-5) -->
      <div role="alert">
        @if (catalogo.error()) {
          <div class="aviso aviso--error">
            <app-icono nombre="i-alerta" />
            <p>{{ catalogo.error() }}</p>
          </div>
        }
      </div>
      @if (catalogo.error()) {
        <button type="button" (click)="catalogo.reintentar()"><app-icono nombre="i-refrescar" />Reintentar</button>
      }

      <!-- Resultado de solicitar una unidad (SCRUM-35 CA-1, CA-3, CA-5): lo que responde el servicio -->
      <div class="solicitud">
        <div role="status" aria-live="polite">
          @if (prestamos.solicitando()) {
            <div class="aviso"><app-icono nombre="i-info" /><p>Enviando solicitud…</p></div>
          } @else if (prestamos.pendienteDeAutorizacion()) {
            <div class="aviso aviso--atencion">
              <app-icono nombre="i-arena" />
              <p>Tu solicitud de {{ prestamos.unidadSolicitada() }} espera la autorización del auxiliar. Fecha de devolución prevista: {{ fecha(prestamos.solicitado()?.fechaDevolucionPrevista) }}.</p>
            </div>
          } @else if (prestamos.solicitado()) {
            <div class="aviso aviso--exito">
              <app-icono nombre="i-ok" />
              <p>Solicitud de {{ prestamos.unidadSolicitada() }} registrada. Devuelve la unidad antes del {{ fecha(prestamos.solicitado()?.fechaDevolucionPrevista) }}.</p>
            </div>
          }
        </div>
        <div role="alert">
          @if (prestamos.errorSolicitud()) {
            <div class="aviso aviso--error"><app-icono nombre="i-alerta" /><p>{{ prestamos.errorSolicitud() }}</p></div>
          }
        </div>
      </div>

      <div class="resultados">
        <!-- Cargando: esqueletos con la misma forma que las tarjetas, para que nada salte al llegar los datos -->
        @if (catalogo.cargando()) {
          <div class="rejilla" aria-hidden="true">
            @for (n of esqueletos; track n) {
              <div class="esqueleto esqueleto-tarjeta"></div>
            }
          </div>
        }

        <!-- Vacío -->
        @if (catalogo.sinResultados()) {
          <div class="estado-vacio tarjeta">
            <svg class="arte" viewBox="0 0 160 130" aria-hidden="true" focusable="false"><use href="#arte-vacio" /></svg>
            @if (catalogo.hayFiltros()) {
              <h3>No encontramos equipos con esos filtros.</h3>
              <p>Prueba con otro estado o tipo, o busca con otras palabras.</p>
              <button type="button" (click)="quitarFiltros()"><app-icono nombre="i-x" />Quitar filtros</button>
            } @else {
              <h3>Aún no hay equipos en el catálogo.</h3>
              <p>Cuando se registren equipos en el laboratorio, aparecerán aquí.</p>
            }
          </div>
        }

        <!-- Lista (CA-1) -->
        @if (catalogo.mostrarLista()) {
          @if (vista() === 'tarjetas' || !puedeElegirVista()) {
            <ul class="rejilla" aria-label="Equipos del catálogo">
              @for (unidad of catalogo.unidades(); track unidad.id) {
                <li class="tarjeta equipo">
                  <div class="equipo-cabecera">
                    <span class="equipo-icono"><app-icono [nombre]="iconoTipo(unidad.tipo.nombre)" /></span>
                    <div class="equipo-texto">
                      <strong class="equipo-tipo">{{ unidad.tipo.nombre }}</strong>
                      <span class="equipo-inv mono">{{ unidad.numeroInventario }}</span>
                    </div>
                  </div>
                  <div class="equipo-pie">
                    <app-etiqueta-unidad [estado]="unidad.estado" />
                    <ng-container *ngTemplateOutlet="botonSolicitar; context: { $implicit: unidad }" />
                  </div>
                </li>
              }
            </ul>
          } @else {
            <div class="tabla">
              <table>
                <caption class="solo-lector">Equipos del catálogo</caption>
                <thead>
                  <tr>
                    <th scope="col">Tipo</th>
                    <th scope="col">N.º de inventario</th>
                    <th scope="col">Estado</th>
                    @if (puedeSolicitar()) {
                      <th scope="col">Acción</th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (unidad of catalogo.unidades(); track unidad.id) {
                    <tr>
                      <td><span class="tipo-celda"><app-icono [nombre]="iconoTipo(unidad.tipo.nombre)" />{{ unidad.tipo.nombre }}</span></td>
                      <td class="mono">{{ unidad.numeroInventario }}</td>
                      <td><app-etiqueta-unidad [estado]="unidad.estado" /></td>
                      @if (puedeSolicitar()) {
                        <td><ng-container *ngTemplateOutlet="botonSolicitar; context: { $implicit: unidad }" /></td>
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        }
      </div>

      <!-- Solo el usuario puede solicitar, y solo una unidad Disponible. -->
      <ng-template #botonSolicitar let-unidad>
        @if (puedeSolicitar() && unidad.estado === 'DISPONIBLE') {
          <!-- aria-disabled y no disabled: así el botón no pierde el foco mientras se envía.
               El servicio ignora un segundo clic mientras hay una solicitud en curso. -->
          <button type="button" class="principal" [attr.aria-label]="'Solicitar ' + unidad.numeroInventario"
                  [attr.aria-disabled]="prestamos.solicitando() ? 'true' : null" (click)="solicitar(unidad)">
            Solicitar
          </button>
        }
      </ng-template>

      <!-- Paginación (CA-2, CA-3, CA-9) -->
      <nav class="paginacion" aria-label="Paginación del catálogo">
        <button type="button" (click)="catalogo.anterior()" [disabled]="catalogo.anteriorDeshabilitado()">
          <app-icono nombre="i-anterior" />Anterior
        </button>
        <span class="pagina" aria-live="polite">
          @if (catalogo.totalPaginas() > 0) {
            Página {{ catalogo.paginaActual() + 1 }} de {{ catalogo.totalPaginas() }}
          }
        </span>
        <button type="button" (click)="catalogo.siguiente()" [disabled]="catalogo.siguienteDeshabilitado()">
          Siguiente<app-icono nombre="i-siguiente" />
        </button>
      </nav>
    </section>
  `,
})
export class Catalogo implements OnInit, OnDestroy {

  protected readonly catalogo = inject(CatalogoService);
  protected readonly prestamos = inject(PrestamosService);
  private readonly auth = inject(AuthService);

  // Solo se ofrece solicitar a los roles que el servicio deja (el usuario). Se recalcula sola al cambiar la sesión.
  protected readonly puedeSolicitar = computed(() => {
    const rol = this.auth.rol();
    return rol !== null && ROLES_SOLICITAR.includes(rol);
  });
  // Estados que este rol puede filtrar: el usuario nunca pide EN_REVISION ni FUERA_DE_SERVICIO (el servicio respondería 400).
  protected readonly estadosOfrecidos = computed(() => estadosFiltrables(this.auth.rol()));
  protected readonly textoFiltro = TEXTO_FILTRO_ESTADO;
  protected readonly esqueletos = [1, 2, 3, 4, 5, 6];
  protected readonly iconoTipo = iconoDeTipo;
  protected readonly fecha = formatearFecha;
  protected icono(estado: EstadoUnidad): string { return aspectoDeEstado(estado).icono; }

  // La vista de lista es para el auxiliar, que compara muchos equipos; el usuario siempre ve tarjetas.
  protected readonly vista = signal<'tarjetas' | 'lista'>('tarjetas');
  protected readonly puedeElegirVista = computed(() => this.auth.rol() === 'auxiliar');

  private readonly cajaBusqueda = viewChild<ElementRef<HTMLInputElement>>('cajaBusqueda');

  // Cada tecla entra aquí; solo pasa el último texto tras 300 ms de silencio (CA-8).
  private readonly texto$ = new Subject<string>();

  constructor() {
    this.texto$
      .pipe(
        map((texto) => texto.trim()),
        debounceTime(300),
        // Solo cuenta lo que cambia el filtro que ya tiene el servicio: así escribir solo espacios
        // o un espacio al final no repite la búsqueda, y tras "Quitar filtros" se puede volver a escribir lo mismo.
        filter((texto) => texto !== this.catalogo.busqueda()),
        takeUntilDestroyed(),
      )
      .subscribe((texto) => {
        this.prestamos.limpiarSolicitud();                    // la persona ya pasó a otra búsqueda
        this.catalogo.buscar(texto);
      });
  }

  ngOnInit(): void {
    this.prestamos.limpiarSolicitud();   // no mostrar la confirmación de una visita anterior
    this.catalogo.cargarTipos();
    this.catalogo.limpiarFiltros();
    this.catalogo.cargarPagina();
    this.catalogo.iniciarActualizacion();   // mientras la pantalla esté abierta, se actualiza sola
  }

  // Al salir de la pantalla dejan de hacerse consultas periódicas (SCRUM-39 CA-4).
  ngOnDestroy(): void {
    this.catalogo.detenerActualizacion();
  }

  // El servicio decide si se puede; la pantalla solo le avisa qué unidad eligió la persona.
  solicitar(unidad: Unidad): void {
    this.prestamos.solicitar(unidad.id, unidad.numeroInventario);
  }

  alEscribir(evento: Event): void {
    this.texto$.next((evento.target as HTMLInputElement).value);
  }

  // Elegir otra píldora vuelve a la página 1 (lo hace el servicio). Volver a pulsar la activa no pide nada.
  elegirEstado(estado: EstadoUnidad | null): void {
    if (estado === this.catalogo.estado()) return;
    if (estado !== null && !this.estadosOfrecidos().includes(estado)) return;   // defensa extra: este rol no puede pedirlo
    this.prestamos.limpiarSolicitud();                        // la confirmación de una solicitud vieja no sigue a otro filtro
    this.catalogo.cambiarEstado(estado);
  }

  elegirTipo(tipoId: number | null): void {
    if (tipoId === this.catalogo.tipoId()) return;
    this.prestamos.limpiarSolicitud();
    this.catalogo.cambiarTipo(tipoId);
  }

  // Limpia estado, tipo y también el texto de la caja, que vive en el navegador y no en el servicio.
  quitarFiltros(): void {
    const caja = this.cajaBusqueda()?.nativeElement;
    if (caja) caja.value = '';
    this.texto$.next('');                                     // cancela una búsqueda que estuviera esperando la pausa
    this.prestamos.limpiarSolicitud();
    this.catalogo.quitarFiltros();
  }
}
