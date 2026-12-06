import { Component, ElementRef, Injector, OnInit, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { AdministracionService } from '../../services/administracion.service';
import { TipoEquipoAdmin } from '../../models/administracion';
import { Icono } from '../icono/icono';
import { MensajeCampo } from '../mensaje-campo/mensaje-campo';
import { iconoDeTipo } from '../../utils/equipo';

// Alta y edición de tipos de equipo. El formulario no valida: los mensajes son los del servicio.
@Component({
  selector: 'app-admin-tipos',
  imports: [ReactiveFormsModule, Icono, MensajeCampo],
  styles: [`
    .tipos { display: grid; grid-template-columns: repeat(auto-fill, minmax(22rem, 1fr)); gap: var(--s-4); margin: 0; padding: 0; list-style: none; }
    .tipo { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: var(--s-3) var(--s-4); align-items: start; padding: var(--s-4) var(--s-5); }
    .tipo--editando { border-color: var(--c-marca); box-shadow: 0 0 0 2px var(--c-marca-media), var(--sombra-1); }
    .medalla { display: grid; place-items: center; width: 3.25rem; height: 3.25rem; border-radius: var(--r-md);
               background: var(--c-marca-suave); color: var(--c-marca-texto); }
    .medalla .icono { width: 1.9rem; height: 1.9rem; }
    .tipo h3 { margin: 0; font-size: var(--t-lg); overflow-wrap: break-word; }
    .duracion { display: flex; align-items: center; gap: .4rem; margin: .15rem 0 var(--s-2); color: var(--c-tinta-suave); font-size: var(--t-sm); }
    .descripcion { grid-column: 1 / -1; margin: 0; color: var(--c-tinta); font-size: var(--t-sm); overflow-wrap: anywhere; }
    .tipo-accion { margin: calc(var(--s-2) * -1) calc(var(--s-3) * -1) 0 0; }
    @media (max-width: 599px) {
      .tipo { padding: var(--s-4); gap: var(--s-3); }
    }

    .interruptor { display: flex; align-items: center; gap: var(--s-3); padding: var(--s-3) var(--s-4); min-height: var(--objetivo-min);
                   border: 1.5px solid var(--c-linea-fuerte); border-radius: var(--r-md); background: var(--c-superficie); }
    .interruptor label { flex: 1; margin: 0; cursor: pointer; }
    .interruptor:has(input:checked) { border-color: var(--c-marca); background: var(--c-marca-suave); }
    .interruptor + .campo-ayuda { margin: var(--s-2) 0 0; }
  `],
  template: `
    <section aria-labelledby="titulo-tipos">
      <div class="cabecera-fila">
        <div class="pagina-cabecera">
          <h2 id="titulo-tipos" #encabezado tabindex="-1">Tipos de equipo</h2>
          <p>Cada tipo define cuánto tiempo puede quedarse un equipo y si necesita tu autorización.</p>
        </div>
        @if (!abierto() && !mostrarVacio()) {
          <button type="button" class="principal" [disabled]="admin.guardando()" (click)="abrir(null)">
            <app-icono nombre="i-mas" />Nuevo tipo
          </button>
        }
      </div>

      <!-- Regiones siempre presentes para que el lector de pantalla anuncie los cambios -->
      <div role="status" aria-live="polite">
        @if (admin.cargandoTipos()) {
          <span class="solo-lector">Cargando tipos…</span>
        } @else if (admin.confirmacion()) {
          <div class="aviso aviso--exito"><app-icono nombre="i-ok" /><p>{{ admin.confirmacion() }}</p></div>
        }
      </div>
      <div role="alert">
        @if (admin.errorTipos()) {
          <div class="aviso aviso--error">
            <app-icono nombre="i-alerta" />
            <div class="aviso-cuerpo">
              <p>{{ admin.errorTipos() }}</p>
              <button type="button" (click)="admin.cargarTipos()"><app-icono nombre="i-refrescar" />Reintentar</button>
            </div>
          </div>
        }
      </div>

      <div class="disposicion" [class.con-panel]="abierto()">
        @if (abierto()) {
          <form class="tarjeta panel" [formGroup]="formulario" (ngSubmit)="guardar()" aria-labelledby="titulo-formulario">
            <div class="panel-cabecera">
              <h3 id="titulo-formulario">{{ editando() ? 'Editar ' + editando()!.nombre : 'Nuevo tipo' }}</h3>
              <p>{{ editando() ? 'Cambia lo que necesites y guarda.' : 'Completa los datos del nuevo tipo de equipo.' }}</p>
            </div>
            <div role="alert" class="aviso-panel">
              @if (admin.errorGuardar()) {
                <div class="aviso aviso--error"><app-icono nombre="i-alerta" /><p>{{ admin.errorGuardar() }}</p></div>
              }
            </div>

            <div class="campos">
              <div class="campo">
                <label for="tipo-nombre">Nombre</label>
                <p class="campo-ayuda" id="ayuda-nombre">Como lo verá quien pida el equipo. Por ejemplo: Osciloscopio.</p>
                <input #primero id="tipo-nombre" type="text" formControlName="nombre" autocomplete="off"
                       aria-describedby="ayuda-nombre error-nombre" [attr.aria-invalid]="!!admin.errorDe('nombre')" />
                <p appMensajeCampo id="error-nombre" [mensaje]="admin.errorDe('nombre')"></p>
              </div>
              <div class="campo">
                <label for="tipo-descripcion">Descripción <span class="opcional">(opcional)</span></label>
                <p class="campo-ayuda" id="ayuda-descripcion">Una frase corta que ayude a reconocer el equipo.</p>
                <textarea id="tipo-descripcion" formControlName="descripcion"
                          aria-describedby="ayuda-descripcion error-descripcion"
                          [attr.aria-invalid]="!!admin.errorDe('descripcion')"></textarea>
                <p appMensajeCampo id="error-descripcion" [mensaje]="admin.errorDe('descripcion')"></p>
              </div>
              <div class="campo">
                <label for="tipo-duracion">Duración máxima (días)</label>
                <p class="campo-ayuda" id="ayuda-duracion">¿Cuántos días puede quedarse con el equipo?</p>
                <input id="tipo-duracion" type="number" inputmode="numeric" formControlName="duracionMaximaDias"
                       aria-describedby="ayuda-duracion error-duracionMaximaDias"
                       [attr.aria-invalid]="!!admin.errorDe('duracionMaximaDias')" />
                <p appMensajeCampo id="error-duracionMaximaDias" [mensaje]="admin.errorDe('duracionMaximaDias')"></p>
              </div>
              <div class="campo">
                <div class="interruptor">
                  <input id="tipo-autorizacion" type="checkbox" formControlName="requiereAutorizacion"
                         aria-describedby="ayuda-autorizacion error-requiereAutorizacion"
                         [attr.aria-invalid]="!!admin.errorDe('requiereAutorizacion')" />
                  <label for="tipo-autorizacion">Requiere autorización previa</label>
                </div>
                <p class="campo-ayuda" id="ayuda-autorizacion">Si lo activas, cada solicitud debe aprobarse antes de entregar el equipo.</p>
                <p appMensajeCampo id="error-requiereAutorizacion" [mensaje]="admin.errorDe('requiereAutorizacion')"></p>
              </div>
            </div>

            <div class="acciones-panel">
              <button type="submit" class="principal" [disabled]="admin.guardando()">{{ admin.guardando() ? 'Guardando…' : 'Guardar' }}</button>
              <button type="button" class="sutil" [disabled]="admin.guardando()" (click)="cerrar()">Cancelar</button>
            </div>
          </form>
        }

        <div class="zona-lista">
          @if (admin.tipos().length > 0) {
            <ul class="tipos" aria-label="Tipos de equipo">
              @for (tipo of admin.tipos(); track tipo.id) {
                <li class="tarjeta tipo" [class.tipo--editando]="editando()?.id === tipo.id">
                  <span class="medalla"><app-icono [nombre]="icono(tipo.nombre)" /></span>
                  <div>
                    <h3>{{ tipo.nombre }}</h3>
                    <p class="duracion"><app-icono nombre="i-arena" />Hasta {{ tipo.duracionMaximaDias }} {{ tipo.duracionMaximaDias === 1 ? 'día' : 'días' }}</p>
                    @if (tipo.requiereAutorizacion) {
                      <span class="etiqueta etiqueta--pendiente"><app-icono nombre="i-usuario" />Requiere autorización</span>
                    } @else {
                      <span class="etiqueta etiqueta--disponible"><app-icono nombre="i-salida" />Entrega directa</span>
                    }
                  </div>
                  <div class="tipo-accion">
                    <button type="button" class="sutil" [attr.aria-label]="'Editar ' + tipo.nombre"
                            [disabled]="admin.guardando()" (click)="abrir(tipo)"><app-icono nombre="i-editar" />Editar</button>
                  </div>
                  @if (tipo.descripcion) {
                    <p class="descripcion">{{ tipo.descripcion }}</p>
                  }
                </li>
              }
            </ul>
          } @else if (admin.cargandoTipos()) {
            <div class="esqueletos" aria-hidden="true">
              <div class="esqueleto"></div><div class="esqueleto"></div><div class="esqueleto"></div>
            </div>
          } @else if (mostrarVacio()) {
            <div class="tarjeta estado-vacio">
              <svg class="arte" viewBox="0 0 160 130" aria-hidden="true" focusable="false"><use href="#arte-vacio" /></svg>
              <h3>Aún no hay tipos de equipo</h3>
              <p>Crea el primero para poder registrar las unidades del laboratorio.</p>
              <button type="button" class="principal" [disabled]="admin.guardando()" (click)="abrir(null)">
                <app-icono nombre="i-mas" />Crear el primer tipo
              </button>
            </div>
          }
        </div>
      </div>
    </section>
  `,
})
export class AdminTipos implements OnInit {

  protected readonly admin = inject(AdministracionService);
  private readonly injector = inject(Injector);

  protected readonly abierto = signal(false);
  protected readonly editando = signal<TipoEquipoAdmin | null>(null);   // null = tipo nuevo

  protected readonly formulario = new FormGroup({
    nombre: new FormControl('', { nonNullable: true }),
    descripcion: new FormControl('', { nonNullable: true }),
    duracionMaximaDias: new FormControl<number | null>(null),
    requiereAutorizacion: new FormControl(false, { nonNullable: true }),
  });

  private readonly encabezado = viewChild<ElementRef<HTMLElement>>('encabezado');
  private readonly primero = viewChild<ElementRef<HTMLElement>>('primero');

  // Lista vacía de verdad: terminó de cargar, no falló y no hay formulario abierto que ya invite a crear.
  protected mostrarVacio(): boolean {
    return !this.abierto() && !this.admin.cargandoTipos() && !this.admin.errorTipos() && this.admin.tipos().length === 0;
  }

  protected icono(nombre: string): string {
    return iconoDeTipo(nombre);
  }

  ngOnInit(): void {
    this.admin.limpiarMensajes();
    this.admin.cargarTipos();
  }

  protected abrir(tipo: TipoEquipoAdmin | null): void {
    this.admin.limpiarMensajes();
    this.formulario.reset({
      nombre: tipo?.nombre ?? '',
      descripcion: tipo?.descripcion ?? '',
      duracionMaximaDias: tipo?.duracionMaximaDias ?? null,
      requiereAutorizacion: tipo?.requiereAutorizacion ?? false,
    });
    this.editando.set(tipo);
    this.abierto.set(true);
    afterNextRender(() => this.primero()?.nativeElement.focus(), { injector: this.injector });
  }

  protected guardar(): void {
    const valores = this.formulario.getRawValue();
    this.admin.guardarTipo(
      this.editando()?.id ?? null,
      { ...valores, descripcion: valores.descripcion || null },
      () => this.ocultar(),
    );
  }

  protected cerrar(): void {
    this.admin.limpiarMensajes();
    this.ocultar();
  }

  // El formulario sale de la pantalla: el foco pasa al encabezado para no perderse.
  private ocultar(): void {
    this.abierto.set(false);
    this.editando.set(null);
    this.encabezado()?.nativeElement.focus();
  }
}
