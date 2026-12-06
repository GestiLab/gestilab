import { Component, input } from '@angular/core';
import { Icono } from '../icono/icono';

// Mensaje de validación junto a su campo: ícono + texto, nunca solo color.
// El elemento <p> existe siempre (el campo lo referencia con aria-describedby) y solo se ve cuando hay mensaje.
@Component({
  selector: 'p[appMensajeCampo]',
  imports: [Icono],
  styles: [`
    :host { display: flex; align-items: flex-start; gap: .4rem; margin: .4rem 0 0; font-size: var(--t-xs);
            font-weight: 600; line-height: 1.4; color: var(--e-retraso-fg); }
    :host(:empty) { display: none; }
    app-icono { margin-top: .1rem; }
  `],
  template: `@if (mensaje()) {<app-icono nombre="i-alerta" /><span>{{ mensaje() }}</span>}`,
})
export class MensajeCampo {
  readonly mensaje = input<string | null>(null);
}
