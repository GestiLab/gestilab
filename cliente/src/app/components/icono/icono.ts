import { Component, input } from '@angular/core';

// Dibuja un ícono de la hoja de símbolos de index.html (<symbol id="i-…">, "e-…", "logo", "arte-vacio").
// Hereda el color del texto (currentColor); el tamaño sale del texto o de la clase que le pongas.
// Es decorativo: quien lo usa pone el texto accesible al lado (o aria-label en el botón).
@Component({
  selector: 'app-icono',
  template: `<svg class="icono" aria-hidden="true" focusable="false"><use [attr.href]="'#' + nombre()" /></svg>`,
  styles: [`:host { display: inline-flex; line-height: 0; }`],
})
export class Icono {
  // Id del símbolo completo, por ejemplo 'i-catalogo', 'e-multimetro' o 'logo'.
  readonly nombre = input.required<string>();
}
