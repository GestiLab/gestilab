import { estadosFiltrables } from './unidad';

describe('estadosFiltrables', () => {
  it('el usuario solo filtra por los tres estados que conoce', () => {
    expect(estadosFiltrables('usuario')).toEqual(['DISPONIBLE', 'PRESTADA', 'NO_DISPONIBLE']);
    expect(estadosFiltrables('usuario')).not.toContain('EN_REVISION');
    expect(estadosFiltrables('usuario')).not.toContain('FUERA_DE_SERVICIO');
  });

  it('sin rol se trata como usuario', () => {
    expect(estadosFiltrables(null)).toEqual(estadosFiltrables('usuario'));
  });

  it('el auxiliar filtra por los cuatro estados reales y nunca por NO_DISPONIBLE (el servicio respondería 400)', () => {
    expect(estadosFiltrables('auxiliar')).toEqual(['DISPONIBLE', 'PRESTADA', 'EN_REVISION', 'FUERA_DE_SERVICIO']);
    expect(estadosFiltrables('auxiliar')).not.toContain('NO_DISPONIBLE');
  });
});
