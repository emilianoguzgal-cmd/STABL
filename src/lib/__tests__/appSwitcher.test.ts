import { shouldShield } from '../appSwitcher';

describe('ocultar contenido en la vista de apps abiertas', () => {
  it('tapa al salir y destapa al volver', () => {
    expect(shouldShield('inactive')).toBe(true);
    expect(shouldShield('background')).toBe(true);
    expect(shouldShield('active')).toBe(false);
  });
});
