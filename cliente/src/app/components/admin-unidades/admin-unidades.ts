import { Component, ElementRef, Injector, OnDestroy, OnInit, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { AdministracionService } from '../../services/administracion.service';
import { ESTADOS_ASIGNABLES, ESTADOS_UNIDAD, UnidadAdmin } from '../../models/administracion';
import { ETIQUETA_ESTADO, EstadoUnidad } from '../../models/unidad';

// Alta y edición de unidades. El formulario no valida: los mensajes son los del servicio.
@Component({
  selector: 'app-admin-unidades',
  imports: [ReactiveFormsModule],
  styles: [`
    button, select, input { min-height: 44px; padding: 0 0.75rem; }
    textarea { padding: 0.5rem 0.75rem; min-height: 4rem; }
    form { display: grid; gap: 0.75rem; max-width: 32rem; margin: 1rem 0; padding: 1rem; border: 1px solid #ddd; }
    label { display: flex; flex-direction: column; gap: 0.25rem; }
    .filtros { display: flex; flex-wrap: wrap; gap: 1rem; margin: 1rem 0; }
    .error { color: #a30000; margin: 0.25rem 0 0; }
    .acciones, .paginacion { display: flex; gap: 0.75rem; align-items: center; }
    .paginacion { margin-top: 1rem; }
    .tabla { overflow-x: auto; }
    table { border-collapse: collapse; width: 100%; }
    th, td { text-align: left; padding: 0.4rem 0.6rem; border-bottom: 1px solid #ddd; }
    .solo-lector { position: absolute; width: 1px; height: 1px; overflow: hidden;
                   clip: rect(0 0 0 0); white-space: nowrap; }
  `],
  template: `
    <section>
      <h2 #encabezado tabindex="-1">Unidades</h2>

      <!-- Regiones siempre presentes para que el lector de pantalla anuncie los cambios -->
      <p role="status" aria-live="polite">
        @if (admin.confirmacion()) {
          {{ admin.confirmacion() }}
        } @else if (admin.cargandoUnidades()) {
          Cargando unidades…
        }
      </p>
      <div role="alert">
        @if (admin.errorTipos()) {
          <p class="error">No se cargaron los tipos. {{ admin.errorTipos() }}</p>
        }
        @if (admin.errorUnidades()) {
          <p class="error">{{ admin.errorUnidades() }}</p>
        }
      </div>
      @if (admin.errorUnidades() || admin.errorTipos()) {
        <button type="button" (click)="reintentar()">Reintentar</button>
      }

      @if (!abierto()) {
        <button type="button" [disabled]="admin.guardando()" (click)="abrirNueva()">Nueva unidad</button>
      } @else {
        <form [formGroup]="formulario" (ngSubmit)="guardar()">
          <h3>{{ editando() ? 'Editar ' + editando()!.numeroInventario : 'Nueva unidad' }}</h3>
          <div role="alert">
            @if (admin.errorGuardar()) {
              <p class="error">{{ admin.errorGuardar() }}</p>
            }
          </div>

          <div>
            <label>Tipo
              <select #primero formControlName="tipoEquipoId" aria-describedby="error-tipoEquipoId"
                      [attr.aria-invalid]="!!admin.errorDe('tipoEquipoId')">
                <option [ngValue]="null">Elige un tipo</option>
                @for (tipo of admin.tipos(); track tipo.id) {
                  <option [ngValue]="tipo.id">{{ tipo.nombre }}</option>
                }
              </select>
            </label>
            <p class="error" id="error-tipoEquipoId">{{ admin.errorDe('tipoEquipoId') }}</p>
          </div>
          <div>
            <label>Número de inventario
              <input type="text" formControlName="numeroInventario" aria-describedby="error-numeroInventario"
                     [attr.aria-invalid]="!!admin.errorDe('numeroInventario')" />
            </label>
            <p class="error" id="error-numeroInventario">{{ admin.errorDe('numeroInventario') }}</p>
          </div>
          <div>
            <!-- PRESTADA solo la fija el evento: se muestra, pero no se elige (CA-5) -->
            @if (editando()?.estado === 'PRESTADA') {
              <p id="estado-fijo">Estado: {{ etiquetaEstado['PRESTADA'] }}. Cambia cuando se recibe el préstamo.</p>
            } @else {
              <label>Estado
                <select formControlName="estado" aria-describedby="error-estado"
                        [attr.aria-invalid]="!!admin.errorDe('estado')">
                  @for (estado of estadosAsignables; track estado) {
                    <option [ngValue]="estado">{{ etiquetaEstado[estado] }}</option>
                  }
                </select>
              </label>
            }
            <p class="error" id="error-estado">{{ admin.errorDe('estado') }}</p>
          </div>
          <div>
            <label>Observaciones
              <textarea formControlName="observaciones" aria-describedby="error-observaciones"
                        [attr.aria-invalid]="!!admin.errorDe('observaciones')"></textarea>
            </label>
            <p class="error" id="error-observaciones">{{ admin.errorDe('observaciones') }}</p>
          </div>

          <div class="acciones">
            <button type="submit" [disabled]="admin.guardando()">{{ admin.guardando() ? 'Guardando…' : 'Guardar' }}</button>
            <button type="button" [disabled]="admin.guardando()" (click)="cerrar()">Cancelar</button>
          </div>
        </form>
      }

      <div class="filtros">
        <label>Filtrar por tipo
          <select (change)="alFiltrarTipo($event)">
            <option value="" [selected]="admin.filtroTipo() === null">Todos</option>
            @for (tipo of admin.tipos(); track tipo.id) {
              <option [value]="tipo.id" [selected]="admin.filtroTipo() === tipo.id">{{ tipo.nombre }}</option>
            }
          </select>
        </label>
        <label>Filtrar por estado
          <select (change)="alFiltrarEstado($event)">
            <option value="" [selected]="admin.filtroEstado() === null">Todos</option>
            @for (estado of estadosUnidad; track estado) {
              <option [value]="estado" [selected]="admin.filtroEstado() === estado">{{ etiquetaEstado[estado] }}</option>
            }
          </select>
        </label>
      </div>

      @if (admin.unidades().length > 0) {
        <div class="tabla">
          <table>
            <caption class="solo-lector">Unidades del inventario</caption>
            <thead>
              <tr>
                <th scope="col">N.º de inventario</th>
                <th scope="col">Tipo</th>
                <th scope="col">Estado</th>
                <th scope="col">Observaciones</th>
                <th scope="col">Acción</th>
              </tr>
            </thead>
            <tbody>
              @for (unidad of admin.unidades(); track unidad.id) {
                <tr>
                  <td>{{ unidad.numeroInventario }}</td>
                  <td>{{ unidad.tipo.nombre }}</td>
                  <td>{{ etiquetaEstado[unidad.estado] ?? unidad.estado }}</td>
                  <td>{{ unidad.observaciones }}</td>
                  <td>
                    <button type="button" [attr.aria-label]="'Editar ' + unidad.numeroInventario"
                            [disabled]="admin.guardando()" (click)="abrirExistente(unidad.id)">Editar</button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else if (!admin.cargandoUnidades() && !admin.errorUnidades()) {
        <p>No hay unidades que coincidan con los filtros.</p>
      }

      <nav class="paginacion" aria-label="Paginación de unidades">
        <button type="button" [disabled]="admin.anteriorDeshabilitado()" (click)="admin.anterior()">Anterior</button>
        <span aria-live="polite">
          @if (admin.totalPaginas() > 0) {
            Página {{ admin.pagina() + 1 }} de {{ admin.totalPaginas() }}
          }
        </span>
        <button type="button" [disabled]="admin.siguienteDeshabilitado()" (click)="admin.siguiente()">Siguiente</button>
      </nav>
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

  protected alFiltrarEstado(evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.admin.cambiarFiltroEstado(valor === '' ? null : (valor as EstadoUnidad));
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
