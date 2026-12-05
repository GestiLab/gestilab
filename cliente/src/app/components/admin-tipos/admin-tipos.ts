import { Component, ElementRef, Injector, OnInit, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { AdministracionService } from '../../services/administracion.service';
import { TipoEquipoAdmin } from '../../models/administracion';

// Alta y edición de tipos de equipo. El formulario no valida: los mensajes son los del servicio.
@Component({
  selector: 'app-admin-tipos',
  imports: [ReactiveFormsModule],
  styles: [`
    button, input:not([type='checkbox']) { min-height: 44px; padding: 0 0.75rem; }
    input[type='checkbox'] { width: 1.5rem; height: 1.5rem; }
    textarea { padding: 0.5rem 0.75rem; min-height: 4rem; }
    form { display: grid; gap: 0.75rem; max-width: 32rem; margin: 1rem 0; padding: 1rem; border: 1px solid #ddd; }
    label { display: flex; flex-direction: column; gap: 0.25rem; }
    label.casilla { flex-direction: row; align-items: center; gap: 0.5rem; }
    .error { color: #a30000; margin: 0.25rem 0 0; }
    .acciones { display: flex; gap: 0.75rem; }
    .tabla { overflow-x: auto; }
    table { border-collapse: collapse; width: 100%; }
    th, td { text-align: left; padding: 0.4rem 0.6rem; border-bottom: 1px solid #ddd; }
    .solo-lector { position: absolute; width: 1px; height: 1px; overflow: hidden;
                   clip: rect(0 0 0 0); white-space: nowrap; }
  `],
  template: `
    <section>
      <h2 #encabezado tabindex="-1">Tipos de equipo</h2>

      <!-- Regiones siempre presentes para que el lector de pantalla anuncie los cambios -->
      <p role="status" aria-live="polite">
        @if (admin.cargandoTipos()) {
          Cargando tipos…
        } @else if (admin.confirmacion()) {
          {{ admin.confirmacion() }}
        }
      </p>
      <div role="alert">
        @if (admin.errorTipos()) {
          <p class="error">{{ admin.errorTipos() }}</p>
        }
      </div>
      @if (admin.errorTipos()) {
        <button type="button" (click)="admin.cargarTipos()">Reintentar</button>
      }

      @if (!abierto()) {
        <button type="button" [disabled]="admin.guardando()" (click)="abrir(null)">Nuevo tipo</button>
      } @else {
        <form [formGroup]="formulario" (ngSubmit)="guardar()">
          <h3>{{ editando() ? 'Editar ' + editando()!.nombre : 'Nuevo tipo' }}</h3>
          <div role="alert">
            @if (admin.errorGuardar()) {
              <p class="error">{{ admin.errorGuardar() }}</p>
            }
          </div>

          <div>
            <label>Nombre
              <input #primero type="text" formControlName="nombre" aria-describedby="error-nombre"
                     [attr.aria-invalid]="!!admin.errorDe('nombre')" />
            </label>
            <p class="error" id="error-nombre">{{ admin.errorDe('nombre') }}</p>
          </div>
          <div>
            <label>Descripción
              <textarea formControlName="descripcion" aria-describedby="error-descripcion"
                        [attr.aria-invalid]="!!admin.errorDe('descripcion')"></textarea>
            </label>
            <p class="error" id="error-descripcion">{{ admin.errorDe('descripcion') }}</p>
          </div>
          <div>
            <label>Duración máxima (días)
              <input type="number" formControlName="duracionMaximaDias" aria-describedby="error-duracionMaximaDias"
                     [attr.aria-invalid]="!!admin.errorDe('duracionMaximaDias')" />
            </label>
            <p class="error" id="error-duracionMaximaDias">{{ admin.errorDe('duracionMaximaDias') }}</p>
          </div>
          <div>
            <label class="casilla">
              <input type="checkbox" formControlName="requiereAutorizacion" aria-describedby="error-requiereAutorizacion"
                     [attr.aria-invalid]="!!admin.errorDe('requiereAutorizacion')" />
              Requiere autorización previa
            </label>
            <p class="error" id="error-requiereAutorizacion">{{ admin.errorDe('requiereAutorizacion') }}</p>
          </div>

          <div class="acciones">
            <button type="submit" [disabled]="admin.guardando()">{{ admin.guardando() ? 'Guardando…' : 'Guardar' }}</button>
            <button type="button" [disabled]="admin.guardando()" (click)="cerrar()">Cancelar</button>
          </div>
        </form>
      }

      @if (admin.tipos().length > 0) {
        <div class="tabla">
          <table>
            <caption class="solo-lector">Tipos de equipo</caption>
            <thead>
              <tr>
                <th scope="col">Nombre</th>
                <th scope="col">Descripción</th>
                <th scope="col">Duración máxima</th>
                <th scope="col">Autorización previa</th>
                <th scope="col">Acción</th>
              </tr>
            </thead>
            <tbody>
              @for (tipo of admin.tipos(); track tipo.id) {
                <tr>
                  <td>{{ tipo.nombre }}</td>
                  <td>{{ tipo.descripcion }}</td>
                  <td>{{ tipo.duracionMaximaDias }} {{ tipo.duracionMaximaDias === 1 ? 'día' : 'días' }}</td>
                  <td>{{ tipo.requiereAutorizacion ? 'Sí' : 'No' }}</td>
                  <td>
                    <button type="button" [attr.aria-label]="'Editar ' + tipo.nombre"
                            [disabled]="admin.guardando()" (click)="abrir(tipo)">Editar</button>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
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
