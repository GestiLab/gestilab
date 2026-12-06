import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

const CLAVE = 'gestilab-tema';

// Modo claro o nocturno. Al arrancar sigue lo que la persona eligió; si nunca eligió, el del sistema.
// Solo marca <html data-tema="…">: los colores salen de las variables de styles.css.
// El almacenamiento del navegador puede no estar disponible: en ese caso la elección dura mientras la pestaña esté abierta.
@Injectable({ providedIn: 'root' })
export class TemaService {

  private readonly documento = inject(DOCUMENT);
  private readonly _oscuro = signal(false);
  readonly oscuro = this._oscuro.asReadonly();

  constructor() {
    const guardado = this.leer();
    const delSistema = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
    this._oscuro.set(guardado ? guardado === 'oscuro' : delSistema);
    this.aplicar();
  }

  alternar(): void {
    this._oscuro.update(valor => !valor);
    this.aplicar();
    try {
      localStorage.setItem(CLAVE, this._oscuro() ? 'oscuro' : 'claro');
    } catch {
      // sin almacenamiento: no pasa nada, solo no se recuerda la próxima vez
    }
  }

  private leer(): string | null {
    try {
      return localStorage.getItem(CLAVE);
    } catch {
      return null;
    }
  }

  private aplicar(): void {
    this.documento.documentElement.setAttribute('data-tema', this._oscuro() ? 'oscuro' : 'claro');
  }
}
