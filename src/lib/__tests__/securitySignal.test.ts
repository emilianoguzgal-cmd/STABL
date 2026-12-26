jest.mock('@sentry/react-native', () => ({ init: jest.fn(), captureMessage: jest.fn() }));

// eslint-disable-next-line import/first
import { securitySignalFor } from '../crashReporting';

describe('señales de seguridad para alertas (sin datos personales)', () => {
  it('reconoce límites de Auth y fallas de CAPTCHA', () => {
    expect(securitySignalFor('Request rate limit reached')).toBe('auth_limite');
    expect(securitySignalFor('For security purposes, you can only request this after 30s')).toBe(
      'auth_limite',
    );
    expect(securitySignalFor('captcha protection: request disallowed')).toBe('captcha_fallo');
    expect(securitySignalFor('Invalid login credentials')).toBeNull();
  });
});
