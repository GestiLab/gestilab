import { formatearFecha } from './formato';

describe('formatearFecha', () => {
  it('pone la fecha en día/mes/año sin pasar por Date', () => {
    expect(formatearFecha('2026-11-20')).toBe('20/11/2026');
    expect(formatearFecha('2026-01-01')).toBe('01/01/2026');
  });

  it('devuelve vacío si no hay fecha', () => {
    expect(formatearFecha(undefined)).toBe('');
    expect(formatearFecha(null)).toBe('');
    expect(formatearFecha('')).toBe('');
  });

  it('deja tal cual un texto que no es una fecha', () => {
    expect(formatearFecha('pronto')).toBe('pronto');
  });
});
