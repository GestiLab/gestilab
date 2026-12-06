import { Component, computed, input } from '@angular/core';
import { ETIQUETA_ESTADO } from '../../models/unidad';
import { Icono } from '../icono/icono';

// Etiqueta del estado de una unidad: color + ícono + texto (el color nunca va solo).
// `variante` es el modificador de la clase global `.etiqueta--*`.
export interface AspectoEstado {
  icono: string;
  variante: string;
}

const ASPECTO_POR_ESTADO: Record<string, AspectoEstado> = {
  DISPONIBLE: { icono: 'i-ok', variante: 'disponible' },
  PRESTADA: { icono: 'i-salida', variante: 'prestada' },
  EN_REVISION: { icono: 'i-lupa', variante: 'revision' },
  FUERA_DE_SERVICIO: { icono: 'i-fuera', variante: 'fuera' },
  NO_DISPONIBLE: { icono: 'i-nodisp', variante: 'nodisponible' },
};

// Si el servicio trae un estado que el cliente aún no conoce, se muestra tal cual y con aspecto neutro.
const ASPECTO_DESCONOCIDO: AspectoEstado = { icono: 'i-info', variante: 'fuera' };

export function aspectoDeEstado(estado: string): AspectoEstado {
  return ASPECTO_POR_ESTADO[estado] ?? ASPECTO_DESCONOCIDO;
}

@Component({
  selector: 'app-etiqueta-unidad',
  imports: [Icono],
  template: `<span [class]="'etiqueta etiqueta--' + aspecto().variante">
    <app-icono [nombre]="aspecto().icono" />{{ texto() }}</span>`,
  styles: [`:host { display: inline-flex; }`],
})
export class EtiquetaUnidad {
  readonly estado = input.required<string>();
  protected readonly aspecto = computed(() => aspectoDeEstado(this.estado()));
  protected readonly texto = computed(
    () => (ETIQUETA_ESTADO as Record<string, string | undefined>)[this.estado()] ?? this.estado(),
  );
}
