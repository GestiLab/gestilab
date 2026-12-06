import { TestBed } from '@angular/core/testing';
import { EtiquetaPrestamo } from './etiqueta-prestamo';

describe('EtiquetaPrestamo', () => {
  const dibujar = (estado: string) => {
    const fixture = TestBed.createComponent(EtiquetaPrestamo);
    fixture.componentRef.setInput('estado', estado);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('.etiqueta')!;
  };

  it('muestra el estado con mayúscula inicial, ícono y color', () => {
    const etiqueta = dibujar('PENDIENTE_AUTORIZACION');
    expect(etiqueta.classList).toContain('etiqueta--pendiente');
    expect(etiqueta.textContent?.trim()).toMatch(/^P/);
    expect(etiqueta.querySelector('app-icono')).not.toBeNull();
  });

  it('un estado desconocido se muestra tal cual y en neutro', () => {
    const etiqueta = dibujar('EXTRAVIADO');
    expect(etiqueta.textContent?.trim()).toBe('EXTRAVIADO');
    expect(etiqueta.classList).toContain('etiqueta--fuera');
  });
});
