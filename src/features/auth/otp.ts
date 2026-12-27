/**
 * Códigos de 6 números que llegan por correo: confirmar la cuenta y recuperar la contraseña.
 * Supabase responde lo mismo si el código está mal o si caducó; lo distinguimos por la hora
 * en que se mandó (vence en 1 hora, igual que `otp_expiry` en supabase/config.jsonc).
 */

export const OTP_LENGTH = 6;
export const OTP_EXPIRY_MS = 60 * 60 * 1000;
export const RESEND_WAIT_SECONDS = 60;

/** Deja solo números y corta al largo del código (sirve para pegar "123 456"). */
export function cleanOtp(text: string): string {
  return text.replace(/\D/g, '').slice(0, OTP_LENGTH);
}

export const isCompleteOtp = (code: string) => new RegExp(`^\\d{${OTP_LENGTH}}$`).test(code);

/** Las casillas: un dígito por casilla, vacías al final. */
export function otpBoxes(code: string): string[] {
  return Array.from({ length: OTP_LENGTH }, (_, i) => code[i] ?? '');
}

/** Segundos que faltan para poder reenviar; 0 si ya se puede. */
export function resendWait(lastSentAt: number | null, now: number): number {
  if (lastSentAt == null) return 0;
  const left = RESEND_WAIT_SECONDS - Math.floor((now - lastSentAt) / 1000);
  return Math.max(0, Math.min(RESEND_WAIT_SECONDS, left));
}

export function resendLabel(wait: number): string {
  return wait > 0 ? `Reenviar código en ${wait} s` : 'Reenviar código';
}

export type OtpProblem = 'incorrecto' | 'caducado' | 'limite' | 'otro';

export function otpProblem(message: string, sentAt: number | null, now: number): OtpProblem {
  if (/rate limit|security purposes|too many/i.test(message)) return 'limite';
  if (/expired|invalid|otp/i.test(message)) {
    return sentAt != null && now - sentAt >= OTP_EXPIRY_MS ? 'caducado' : 'incorrecto';
  }
  return 'otro';
}

export function otpProblemMessage(problem: OtpProblem): string {
  switch (problem) {
    case 'incorrecto':
      return 'El código no es correcto. Revisa el último correo que te mandamos.';
    case 'caducado':
      return 'El código ya caducó. Pide uno nuevo.';
    case 'limite':
      return 'Hiciste muchos intentos. Espera unos minutos.';
    default:
      return 'No pudimos revisar el código. Intenta de nuevo.';
  }
}

export const isValidEmail = (email: string) => /^\S+@\S+\.\S+$/.test(email.trim());
