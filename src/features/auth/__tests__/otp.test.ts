import {
  cleanOtp,
  isCompleteOtp,
  isValidEmail,
  OTP_EXPIRY_MS,
  otpBoxes,
  otpProblem,
  otpProblemMessage,
  resendLabel,
  resendWait,
} from '../otp';

describe('código de 6 números del correo', () => {
  it('limpia lo que se escribe o se pega', () => {
    expect(cleanOtp('123 456')).toBe('123456');
    expect(cleanOtp('12-34-56-78')).toBe('123456');
    expect(cleanOtp('ab1')).toBe('1');
    expect(isCompleteOtp('123456')).toBe(true);
    expect(isCompleteOtp('12345')).toBe(false);
    expect(isCompleteOtp('1234567')).toBe(false);
  });

  it('reparte los dígitos en 6 casillas', () => {
    expect(otpBoxes('12')).toEqual(['1', '2', '', '', '', '']);
    expect(otpBoxes('')).toHaveLength(6);
  });

  it('espera 60 segundos entre envíos', () => {
    const t = 1_000_000;
    expect(resendWait(null, t)).toBe(0);
    expect(resendWait(t, t)).toBe(60);
    expect(resendWait(t, t + 15_400)).toBe(45);
    expect(resendWait(t, t + 60_000)).toBe(0);
    expect(resendWait(t, t + 90_000)).toBe(0);
    // reloj del teléfono hacia atrás: nunca más de 60
    expect(resendWait(t, t - 10_000)).toBe(60);
    expect(resendLabel(45)).toBe('Reenviar código en 45 s');
    expect(resendLabel(0)).toBe('Reenviar código');
  });

  it('distingue código mal de código caducado', () => {
    const sent = 5_000;
    const msg = 'Token has expired or is invalid';
    expect(otpProblem(msg, sent, sent + 60_000)).toBe('incorrecto');
    expect(otpProblem(msg, sent, sent + OTP_EXPIRY_MS)).toBe('caducado');
    expect(otpProblem(msg, null, sent)).toBe('incorrecto');
    expect(
      otpProblem('For security purposes, you can only request this after 30 seconds', sent, sent),
    ).toBe('limite');
    expect(otpProblem('Failed to fetch', sent, sent)).toBe('otro');
    expect(otpProblemMessage('caducado')).toBe('El código ya caducó. Pide uno nuevo.');
    expect(otpProblemMessage('incorrecto')).toMatch(/no es correcto/);
  });

  it('valida el correo antes de mandar', () => {
    expect(isValidEmail(' ana@correo.com ')).toBe(true);
    expect(isValidEmail('ana@')).toBe(false);
  });
});
