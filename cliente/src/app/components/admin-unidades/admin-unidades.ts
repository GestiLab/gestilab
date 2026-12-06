import { Component, ElementRef, Injector, OnDestroy, OnInit, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { AdministracionService } from '../../services/administracion.service';
import { ESTADOS_ASIGNABLES, ESTADOS_UNIDAD, UnidadAdmin } from '../../models/administracion';
import { ETIQUETA_ESTADO, EstadoUnidad } from '../../models/unidad';
import { Icono } from '../icono/icono';
import { MensajeCampo } from '../mensaje-campo/mensaje-campo';
import { iconoDeTipo } from '../../utils/equipo';
import { EtiquetaUnidad, aspectoDeEstado } from '../etiqueta-unidad/etiqueta-unidad';

// Alta y edición de unidades. El formulario no valida: los mensajes son los del servicio.
@Component({
  selector: 'app-admin-unidades',
  imports: [ReactiveFormsModule, Icono, MensajeCampo, EtiquetaUnidad],
  styles: [`
    .barra { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--s-3); margin-bottom: var(--s-4); }
    .barra > div { min-width: 0; }
    .filtros { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-3); }
    .filtros label { display: flex; align-items: center; gap: var(--s-3); white-space: nowrap; }
    .filtros select { margin: 0; width: auto; min-width: 11rem; max-width: 100%; }
    /* Como en el catálogo: en pantallas anchas las píldoras pasan a otra línea en vez de quedar cortadas. */
    @media (min-width: 600px) { .barra .pildoras { flex-wrap: wrap; overflow: visible; } }
    .rotulo-pildoras { margin: 0 0 var(--s-1); font-size: var(--t-xs); font-weight: 650; color: var(--c-tinta-suave); }

    .unidades { display: grid; gap: var(--s-3); margin: 0; padding: 0; list-style: none; transition: opacity var(--mov); }
    .unidades.cargando { opacity: .55; }
    .unidad { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: var(--s-1) var(--s-4); align-items: center; padding: var(--s-4) var(--s-5); }
    .unidad--editando { border-color: var(--c-marca); box-shadow: 0 0 0 2px var(--c-marca-media), var(--sombra-1); }
    .medalla { display: grid; place-items: center; width: 3rem; height: 3rem; border-radius: var(--r-md);
               background: var(--c-marca-suave); color: var(--c-marca-texto); grid-row: span 2; align-self: start; }
    .medalla .icono { width: 1.75rem; height: 1.75rem; }
    .principal-linea { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-2) var(--s-3); min-width: 0; }
    .inventario { font-size: var(--t-base); font-weight: 650; color: var(--c-titulo); }
    .tipo-nombre { color: var(--c-tinta-suave); font-size: var(--t-sm); }
    .observaciones { grid-column: 2; margin: 0; color: var(--c-tinta); font-size: var(--t-sm); overflow-wrap: anywhere; }
    .observaciones--vacia { color: var(--c-tinta-suave); font-style: italic; }
    .unidad .acciones-fila { grid-column: 3; grid-row: 1 / span 2; align-self: center; }

    .estado-fijo { display: flex; flex-wrap: wrap; align-items: center; gap: var(--s-2) var(--s-3); padding: var(--s-3) var(--s-4);
                   border-radius: var(--r-md); background: var(--c-superficie-2); border: 1px dashed var(--c-linea-fuerte); font-size: var(--t-sm); margin: 0; }
    .estado-fijo .texto { color: var(--c-tinta-suave); }
    .rotulo { display: block; font-size: var(--t-sm); font-weight: 600; margin-bottom: var(--s-2); }


    @media (max-width: 599px) {
      .unidad { grid-template-columns: auto minmax(0, 1fr); padding: var(--s-4); }
      .unidad .acciones-fila { grid-column: 1 / -1; grid-row: auto; justify-self: end; }
      .observaciones { grid-column: 1 / -1; }
      .medalla { grid-row: auto; }
      .filtros label { flex-direction: column; align-items: stretch; gap: var(--s-1); width: 100%; }
      .filtros select { width: 100%; }
    }
  `],
  template: `
    <section aria-labelledby="titulo-unidades">
      <div class="cabecera-fila">
        <div class="pagina-cabecera">
          <h2 id="titulo-unidades" #encabezado tabindex="-1">Unidades</h2>
          <p>Cada unidad es un equipo concreto del inventario. Registra las nuevas y mantén al día su estado.</p>
        </div>
        @if (!abierto() && !mostrarVacio()) {
          <button type="button" class="principal" [disabled]="admin.guardando()" (click)="abrirNueva()">
            <app-icono nombre="i-mas" />Nueva unidad
          </button>
        }
      </div>

      <!-- Regiones siempre presentes para que el lector de pantalla anuncie los cambios -->
      <div role="status" aria-live="polite">
        @if (admin.confirmacion()) {
          <div class="aviso aviso--exito"><app-icono nombre="i-ok" /><p>{{ admin.confirmacion() }}</p></div>
        } @else if (admin.cargandoUnidades()) {
          <span class="solo-lector">Cargando unidades…</span>
        }
      </div>
      <div role="alert">
        @if (admin.errorTipos() || admin.errorUnidades()) {
          <div class="aviso aviso--error">
            <app-icono nombre="i-alerta" />
            <div class="aviso-cuerpo">
              @if (admin.errorTipos()) {
                <p>No se cargaron los tipos. {{ admin.errorTipos() }}</p>
              }
              @if (admin.errorUnidades()) {
                <p>{{ admin.errorUnidades() }}</p>
              }
              <button type="button" (click)="reintentar()"><app-icono nombre="i-refrescar" />Reintentar</button>
            </div>
          </div>
        }
      </div>

      <div class="disposicion" [class.con-panel]="abierto()">
        @if (abierto()) {
          <form class="tarjeta panel" [formGroup]="formulario" (ngSubmit)="guardar()" aria-labelledby="titulo-formulario">
            <div class="panel-cabecera">
              <h3 id="titulo-formulario">{{ editando() ? 'Editar ' + editando()!.numeroInventario : 'Nueva unidad' }}</h3>
              <p>{{ editando() ? 'Cambia lo que necesites y guarda.' : 'Completa los datos de la nueva unidad.' }}</p>
            </div>
            <div role="alert" class="aviso-panel">
              @if (admin.errorGuardar()) {
                <div class="aviso aviso--error"><app-icono nombre="i-alerta" /><p>{{ admin.errorGuardar() }}</p></div>
              }
            </div>

            <div class="campos">
              <div class="campo">
                <label for="unidad-tipo">Tipo de equipo</label>
                <p class="campo-ayuda" id="ayuda-tipoEquipoId">¿Qué clase de equipo es?</p>
                <select #primero id="unidad-tipo" formControlName="tipoEquipoId"
                        aria-describedby="ayuda-tipoEquipoId error-tipoEquipoId"
                        [attr.aria-invalid]="!!admin.errorDe('tipoEquipoId')">
                  <option [ngValue]="null">Elige un tipo</option>
                  @for (tipo of admin.tipos(); track tipo.id) {
                    <option [ngValue]="tipo.id">{{ tipo.nombre }}</option>
                  }
                </select>
                <p appMensajeCampo id="error-tipoEquipoId" [mensaje]="admin.errorDe('tipoEquipoId')"></p>
              </div>
              <div class="campo">
                <label for="unidad-inventario">Número de inventario</label>
                <p class="campo-ayuda" id="ayuda-numeroInventario">El código de la etiqueta pegada al equipo. No se puede repetir.</p>
                <input id="unidad-inventario" class="mono" type="text" formControlName="numeroInventario" autocomplete="off"
                       aria-describedby="ayuda-numeroInventario error-numeroInventario"
                       [attr.aria-invalid]="!!admin.errorDe('numeroInventario')" />
                <p appMensajeCampo id="error-numeroInventario" [mensaje]="admin.errorDe('numeroInventario')"></p>
              </div>
              <div class="campo">
                <!-- PRESTADA solo la fija el evento: se muestra, pero no se elige (CA-5) -->
                @if (editando()?.estado === 'PRESTADA') {
                  <span class="rotulo">Estado</span>
                  <p class="estado-fijo" id="estado-fijo">
                    <app-etiqueta-unidad estado="PRESTADA" />
                    <span class="texto">Cambia cuando se recibe el préstamo.</span>
                  </p>
                } @else {
                  <label for="unidad-estado">Estado</label>
                  <p class="campo-ayuda" id="ayuda-estado">Solo las unidades disponibles pueden prestarse.</p>
                  <select id="unidad-estado" formControlName="estado" aria-describedby="ayuda-estado error-estado"
                          [attr.aria-invalid]="!!admin.errorDe('estado')">
                    @for (estado of estadosAsignables; track estado) {
                      <option [ngValue]="estado">{{ etiquetaEstado[estado] }}</option>
                    }
                  </select>
                }
                <p appMensajeCampo id="error-estado" [mensaje]="admin.errorDe('estado')"></p>
              </div>
              <div class="campo">
                <label for="unidad-observaciones">Observaciones <span class="opcional">(opcional)</span></label>
                <p class="campo-ayuda" id="ayuda-observaciones">Cualquier detalle útil: rayones, accesorios que faltan, calibración pendiente.</p>
                <textarea id="unidad-observaciones" formControlName="observaciones"
                          aria-describedby="ayuda-observaciones error-observaciones"
                          [attr.aria-invalid]="!!admin.errorDe('observaciones')"></textarea>
                <p appMensajeCampo id="error-observaciones" [mensaje]="admin.errorDe('observaciones')"></p>
              </div>
            </div>

            <div class="acciones-panel">
              <button type="submit" class="principal" [disabled]="admin.guardando()">{{ admin.guardando() ? 'Guardando…' : 'Guardar' }}</button>
              <button type="button" class="sutil" [disabled]="admin.guardando()" (click)="cerrar()">Cancelar</button>
            </div>
          </form>
        }

        <div class="zona-lista">
          <div class="barra">
            <div>
              <p class="rotulo-pildoras" id="rotulo-estado">Estado</p>
              <div class="pildoras" role="group" aria-labelledby="rotulo-estado">
                <button type="button" class="pildora" [attr.aria-pressed]="admin.filtroEstado() === null"
                        (click)="elegirEstado(null)">Todas</button>
                @for (estado of estadosUnidad; track estado) {
                  <button type="button" class="pildora" [attr.aria-pressed]="admin.filtroEstado() === estado"
                          (click)="elegirEstado(estado)"><app-icono [nombre]="aspecto(estado).icono" />{{ pildoras[estado] }}</button>
                }
              </div>
            </div>
            <div class="filtros">
              <label>Tipo de equipo
                <select (change)="alFiltrarTipo($event)">
                  <option value="" [selected]="admin.filtroTipo() === null">Todos</option>
                  @for (tipo of admin.tipos(); track tipo.id) {
                    <option [value]="tipo.id" [selected]="admin.filtroTipo() === tipo.id">{{ tipo.nombre }}</option>
                  }
                </select>
              </label>
            </div>
          </div>

          @if (admin.unidades().length > 0) {
            <ul class="unidades" [class.cargando]="admin.cargandoUnidades()" aria-label="Unidades del inventario">
              @for (unidad of admin.unidades(); track unidad.id) {
                <li class="tarjeta unidad" [class.unidad--editando]="editando()?.id === unidad.id">
                  <span class="medalla"><app-icono [nombre]="icono(unidad.tipo.nombre)" /></span>
                  <div class="principal-linea">
                    <span class="inventario mono">{{ unidad.numeroInventario }}</span>
                    <app-etiqueta-unidad [estado]="unidad.estado" />
                    <span class="tipo-nombre">{{ unidad.tipo.nombre }}</span>
                  </div>
                  <div class="acciones-fila">
                    <button type="button" class="sutil" [attr.aria-label]="'Editar ' + unidad.numeroInventario"
                            [disabled]="admin.guardando()" (click)="abrirExistente(unidad.id)"><app-icono nombre="i-editar" />Editar</button>
                  </div>
                  @if (unidad.observaciones) {
                    <p class="observaciones">{{ unidad.observaciones }}</p>
                  }
                </li>
              }
            </ul>
          } @else if (admin.cargandoUnidades()) {
            <div class="esqueletos" aria-hidden="true">
              <div class="esqueleto"></div><div class="esqueleto"></div><div class="esqueleto"></div><div class="esqueleto"></div>
            </div>
          } @else if (!admin.errorUnidades()) {
            <div class="tarjeta estado-vacio">
              <svg class="arte" viewBox="0 0 160 130" aria-hidden="true" focusable="false"><use href="#arte-vacio" /></svg>
              @if (hayFiltros()) {
                <h3>Nada con esos filtros</h3>
                <p>No hay unidades que coincidan con los filtros. Prueba con otro estado o tipo.</p>
                <button type="button" (click)="quitarFiltros()"><app-icono nombre="i-refrescar" />Ver todas</button>
              } @else {
                <h3>Aún no hay unidades</h3>
                <p>Registra la primera para que se pueda prestar.</p>
                @if (!abierto()) {
                  <button type="button" class="principal" [disabled]="admin.guardando()" (click)="abrirNueva()">
                    <app-icono nombre="i-mas" />Registrar la primera unidad
                  </button>
                }
              }
            </div>
          }

          @if (admin.totalPaginas() > 0) {
          <nav class="paginacion" aria-label="Paginación de unidades">
            <button type="button" [disabled]="admin.anteriorDeshabilitado()" (click)="admin.anterior()"><app-icono nombre="i-anterior" />Anterior</button>
            <span class="pagina" aria-live="polite">
              @if (admin.totalPaginas() > 0) {
                Página {{ admin.pagina() + 1 }} de {{ admin.totalPaginas() }}
              }
            </span>
            <button type="button" [disabled]="admin.siguienteDeshabilitado()" (click)="admin.siguiente()">Siguiente<app-icono nombre="i-siguiente" /></button>
          </nav>
          }
        </div>
      </div>
    </section>
  `,
})
export class AdminUnidades implements OnInit, OnDestroy {

  protected readonly admin = inject(AdministracionService);
  private readonly injector = inject(Injector);

  protected readonly estadosAsignables = ESTADOS_ASIGNABLES;
  protected readonly estadosUnidad = ESTADOS_UNIDAD;
  // Se tipa como parcial porque el backend puede traer un estado que el cliente aún no conoce.
  protected readonly etiquetaEstado: Record<string, string | undefined> = ETIQUETA_ESTADO;

  // Texto corto en plural para las píldoras de filtro.
  protected readonly pildoras: Record<EstadoUnidad, string> = {
    DISPONIBLE: 'Disponibles', PRESTADA: 'Prestadas', EN_REVISION: 'En revisión',
    FUERA_DE_SERVICIO: 'Fuera de servicio', NO_DISPONIBLE: 'No disponibles',
  };
  protected readonly aspecto = aspectoDeEstado;
  protected readonly icono = iconoDeTipo;

  protected readonly abierto = signal(false);
  protected readonly editando = signal<UnidadAdmin | null>(null);   // null = unidad nueva

  protected readonly formulario = new FormGroup({
    tipoEquipoId: new FormControl<number | null>(null),
    numeroInventario: new FormControl('', { nonNullable: true }),
    estado: new FormControl<EstadoUnidad>('DISPONIBLE', { nonNullable: true }),
    observaciones: new FormControl('', { nonNullable: true }),
  });

  private readonly encabezado = viewChild<ElementRef<HTMLElement>>('encabezado');
  private readonly primero = viewChild<ElementRef<HTMLElement>>('primero');

  ngOnInit(): void {
    this.admin.limpiarMensajes();
    this.admin.limpiarFiltros();
    this.admin.cargarTipos();
    this.admin.cargarUnidades();
  }

  ngOnDestroy(): void {
    this.admin.cancelarApertura();
  }

  protected abrirNueva(): void {
    this.admin.cancelarApertura();
    this.abrir(null);
  }

  protected abrirExistente(id: number): void {
    this.admin.abrirUnidad(id, (unidad) => this.abrir(unidad));
  }

  protected guardar(): void {
    this.admin.cancelarApertura();
    const unidad = this.editando();
    const valores = this.formulario.getRawValue();
    this.admin.guardarUnidad(
      unidad?.id ?? null,
      { ...valores, observaciones: valores.observaciones || null },
      () => this.ocultar(),
      () => { if (unidad) this.revisarPrestamo(unidad); },
    );
  }

  protected cerrar(): void {
    this.admin.cancelarApertura();
    this.admin.limpiarMensajes();
    this.ocultar();
  }

  protected reintentar(): void {
    this.admin.cargarTipos();
    this.admin.cargarUnidades(this.admin.pagina());
  }

  protected alFiltrarTipo(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.admin.cambiarFiltroTipo(valor === '' ? null : Number(valor));
  }

  // Las píldoras usan el mismo filtro de estado del servicio; volver a pulsar la activa no cambia nada.
  protected elegirEstado(estado: EstadoUnidad | null): void {
    if (this.admin.filtroEstado() !== estado) this.admin.cambiarFiltroEstado(estado);
  }

  protected hayFiltros(): boolean {
    return this.admin.filtroTipo() !== null || this.admin.filtroEstado() !== null;
  }

  protected quitarFiltros(): void {
    this.admin.limpiarFiltros();
    this.admin.cargarUnidades();
  }

  // Lista vacía de verdad (sin filtros): ya hay una invitación a crear en el estado vacío.
  protected mostrarVacio(): boolean {
    return !this.abierto() && !this.hayFiltros() && !this.admin.cargandoUnidades()
      && !this.admin.errorUnidades() && this.admin.unidades().length === 0;
  }

  // Si el guardado falló porque la unidad se entregó o se devolvió con el formulario abierto,
  // se pone al día el estado sin perder lo escrito. Cualquier otro fallo conserva su mensaje.
  private revisarPrestamo(anterior: UnidadAdmin): void {
    this.admin.abrirUnidad(anterior.id, (actual) => {
      if ((actual.estado === 'PRESTADA') === (anterior.estado === 'PRESTADA')) return;
      this.formulario.controls.estado.setValue(actual.estado);
      this.editando.set(actual);
      this.admin.avisarCambioDeEstado();
    });
  }

  private abrir(unidad: UnidadAdmin | null): void {
    this.admin.limpiarMensajes();
    this.formulario.reset({
      tipoEquipoId: unidad?.tipo.id ?? null,
      numeroInventario: unidad?.numeroInventario ?? '',
      estado: unidad?.estado ?? 'DISPONIBLE',
      observaciones: unidad?.observaciones ?? '',
    });
    this.editando.set(unidad);
    this.abierto.set(true);
    afterNextRender(() => this.primero()?.nativeElement.focus(), { injector: this.injector });
  }

  // El formulario sale de la pantalla: el foco pasa al encabezado para no perderse.
  private ocultar(): void {
    this.abierto.set(false);
    this.editando.set(null);
    this.encabezado()?.nativeElement.focus();
  }
}
