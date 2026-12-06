import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MensajeCampo } from './mensaje-campo';

@Component({
  imports: [MensajeCampo],
  template: `<p appMensajeCampo id="error-x" [mensaje]="texto()"></p>`,
})
class Anfitrion {
  readonly texto = signal<string | null>(null);
}

describe('MensajeCampo', () => {
  it('el párrafo existe siempre y solo muestra ícono y texto cuando hay mensaje', () => {
    const fixture = TestBed.createComponent(Anfitrion);
    fixture.detectChanges();
    const parrafo = (fixture.nativeElement as HTMLElement).querySelector('#error-x')!;
    expect(parrafo.textContent?.trim()).toBe('');
    expect(parrafo.querySelector('app-icono')).toBeNull();

    fixture.componentInstance.texto.set('El nombre es obligatorio');
    fixture.detectChanges();
    expect(parrafo.textContent?.trim()).toBe('El nombre es obligatorio');
    expect(parrafo.querySelector('app-icono')).not.toBeNull();
  });
});
