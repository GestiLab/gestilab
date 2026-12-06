import { Component, computed, input } from '@angular/core';
import { ETIQUETA_ESTADO_PRESTAMO } from '../../models/prestamo';
import { Icono } from '../icono/icono';

// Etiqueta del estado de un préstamo: color + ícono + texto (el color nunca va solo).
const ASPECTO: Record<string, { clase: string; icono: string } | undefined> = {
  PENDIENTE_AUTORIZACION: { clase: 'pendiente', icono: 'i-arena' },
  SOLICITADO: { clase: 'solicitado', icono: 'i-lista' },
  ENTREGADO: { clase: 'entregado', icono: 'i-salida' },
  DEVUELTO: { clase: 'devuelto', icono: 'i-devuelto' },
  RECHAZADO: { clase: 'fuera', icono: 'i-x' },
};

// Etiqueta de estado de un préstamo. Un estado que el cliente aún no conoce se muestra tal cual
// (en neutro) y no en blanco.
@Component({
  selector: 'app-etiqueta-prestamo',
  imports: [Icono],
  template: `<span [class]="'etiqueta etiqueta--' + aspecto().clase"><app-icono [nombre]="aspecto().icono" />{{ texto() }}</span>`,
  styles: [`:host { display: inline-flex; }`],
})
export class EtiquetaPrestamo {
  // Valor técnico que entrega el servicio, por ejemplo 'PENDIENTE_AUTORIZACION'.
  readonly estado = input.required<string>();

  protected readonly aspecto = computed(() => ASPECTO[this.estado()] ?? { clase: 'fuera', icono: 'i-info' });

  // El modelo guarda los estados en minúscula (para usarlos dentro de una frase): aquí va con mayúscula inicial.
  protected readonly texto = computed(() => {
    const crudo = this.estado();
    const texto = (ETIQUETA_ESTADO_PRESTAMO as Record<string, string | undefined>)[crudo] ?? crudo;
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  });
}
