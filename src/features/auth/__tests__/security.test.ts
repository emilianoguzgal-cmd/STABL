import {
  cleanRecoveryCode,
  formatEventDate,
  qrSvgMarkup,
  cleanTotpCode,
  isValidRecoveryCode,
  isAlertEvent,
  isValidTotpCode,
  needsSecondFactor,
  passwordProblem,
  securityEventLabel,
  setSignedOutNotice,
  takeSignedOutNotice,
} from '../securityLogic';

describe('seguridad de la cuenta', () => {
  it('nombres de la actividad, sin datos personales', () => {
    expect(securityEventLabel('inicio_sesion')).toBe('Inicio de sesión');
    expect(securityEventLabel('pin_bloqueo')).toBe('Sesión cerrada por intentos de PIN');
    expect(securityEventLabel('otra')).toBe('Actividad');
    expect(isAlertEvent('pin_bloqueo')).toBe(true);
    expect(isAlertEvent('inicio_sesion')).toBe(false);
  });

  it('código de 6 números para la verificación en dos pasos', () => {
    expect(cleanTotpCode(' 123 456 7')).toBe('123456');
    expect(isValidTotpCode('123456')).toBe(true);
    expect(isValidTotpCode('12345')).toBe(false);
    expect(isValidTotpCode('12345a')).toBe(false);
  });

  it('pide el segundo paso solo si hay factor y la sesión es aal1', () => {
    expect(needsSecondFactor({ currentLevel: 'aal1', nextLevel: 'aal2' })).toBe(true);
    expect(needsSecondFactor({ currentLevel: 'aal2', nextLevel: 'aal2' })).toBe(false);
    expect(needsSecondFactor({ currentLevel: 'aal1', nextLevel: 'aal1' })).toBe(false);
    expect(needsSecondFactor(null)).toBe(false);
  });

  it('contraseña nueva: mínimo 8 y que coincida', () => {
    expect(passwordProblem('1234567', '1234567')).toBe('Mínimo 8 caracteres.');
    expect(passwordProblem('12345678', '12345679')).toBe('Las contraseñas no coinciden.');
    expect(passwordProblem('12345678', '12345678')).toBeNull();
  });

  it('código para recuperar la contraseña', () => {
    expect(cleanRecoveryCode('1234 5678')).toBe('12345678');
    expect(isValidRecoveryCode('12345678')).toBe(true);
    expect(isValidRecoveryCode('123456')).toBe(true);
    expect(isValidRecoveryCode('12345')).toBe(false);
  });

  it('QR de la app de autenticación', () => {
    expect(qrSvgMarkup('data:image/svg+xml;utf-8,<svg width="10"></svg>')).toBe(
      '<svg width="10"></svg>',
    );
    expect(qrSvgMarkup('data:image/svg+xml;utf-8,%3Csvg%3E%3C%2Fsvg%3E')).toBe('<svg></svg>');
    expect(qrSvgMarkup('data:image/png;base64,AAAA')).toBeNull();
    expect(qrSvgMarkup('<svg>')).toBeNull();
  });

  it('fecha de la actividad', () => {
    const d = new Date(2026, 11, 26, 9, 5);
    expect(formatEventDate(d.toISOString())).toBe('26 dic, 09:05');
  });

  it('el aviso de sesión cerrada se lee una sola vez', () => {
    setSignedOutNotice('Cerramos tu sesión');
    expect(takeSignedOutNotice()).toBe('Cerramos tu sesión');
    expect(takeSignedOutNotice()).toBeNull();
  });
});
