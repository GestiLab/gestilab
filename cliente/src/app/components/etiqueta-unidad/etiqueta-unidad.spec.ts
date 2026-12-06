import { TestBed } from '@angular/core/testing';
import { EtiquetaUnidad, aspectoDeEstado } from './etiqueta-unidad';

describe('EtiquetaUnidad', () => {
  const dibujar = (estado: string) => {
    const fixture = TestBed.createComponent(EtiquetaUnidad);
    fixture.componentRef.setInput('estado', estado);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).querySelector('.etiqueta')!;
  };

  it('muestra texto, ícono y color de cada estado, nunca solo color', () => {
    const etiqueta = dibujar('EN_REVISION');
    expect(etiqueta.classList).toContain('etiqueta--revision');
    expect(etiqueta.textContent?.trim()).toBe('En revisión');
    expect(etiqueta.querySelector('app-icono')).not.toBeNull();
  });

  it('un estado desconocido se muestra tal cual y en neutro', () => {
    const etiqueta = dibujar('RETIRADA');
    expect(etiqueta.textContent?.trim()).toBe('RETIRADA');
    expect(etiqueta.classList).toContain('etiqueta--fuera');
  });

  it('cada estado conocido tiene su ícono', () => {
    expect(aspectoDeEstado('DISPONIBLE').icono).toBe('i-ok');
    expect(aspectoDeEstado('NO_DISPONIBLE').variante).toBe('nodisponible');
    expect(aspectoDeEstado('NADA').icono).toBe('i-info');
  });
});
