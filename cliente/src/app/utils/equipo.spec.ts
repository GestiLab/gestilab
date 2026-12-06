import { iconoDeTipo } from './equipo';

describe('iconoDeTipo', () => {
  it('reconoce los tipos conocidos sin importar mayúsculas ni tildes', () => {
    expect(iconoDeTipo('Multímetro')).toBe('e-multimetro');
    expect(iconoDeTipo('MULTIMETRO digital')).toBe('e-multimetro');
    expect(iconoDeTipo('Osciloscopio')).toBe('e-osciloscopio');
    expect(iconoDeTipo('Fuente de poder')).toBe('e-fuente');
    expect(iconoDeTipo('Protoboard')).toBe('e-protoboard');
    expect(iconoDeTipo('Cámara')).toBe('i-camara');
    expect(iconoDeTipo('Portátil')).toBe('e-portatil');
  });

  it('cualquier otro tipo usa el ícono genérico', () => {
    expect(iconoDeTipo('Soldador')).toBe('i-equipo');
    expect(iconoDeTipo('')).toBe('i-equipo');
  });
});
