import { TestBed } from '@angular/core/testing';
import { Icono } from './icono';

describe('Icono', () => {
  it('dibuja el símbolo de la hoja de íconos con el nombre recibido', () => {
    const fixture = TestBed.createComponent(Icono);
    fixture.componentRef.setInput('nombre', 'i-ok');
    fixture.detectChanges();
    const uso = (fixture.nativeElement as HTMLElement).querySelector('svg.icono use');
    expect(uso?.getAttribute('href')).toBe('#i-ok');
  });
});
