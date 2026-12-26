/** Partes puras de la seguridad de la cuenta (sin React Native ni Supabase). */

export type SecurityEvent =
  | 'inicio_sesion'
  | 'cambio_contrasena'
  | 'cambio_correo'
  | '2fa_activada'
  | '2fa_desactivada'
  | 'cuenta_borrada'
  | 'cerrar_sesion_todos'
  | 'pin_bloqueo'
  | 'limite_excedido';

const LABELS: Record<SecurityEvent, string> = {
  inicio_sesion: 'Inicio de sesión',
  cambio_contrasena: 'Cambio de contraseña',
  cambio_correo: 'Cambio de correo',
  '2fa_activada': 'Verificación en dos pasos activada',
  '2fa_desactivada': 'Verificación en dos pasos desactivada',
  cuenta_borrada: 'Cuenta borrada',
  cerrar_sesion_todos: 'Cerraste sesión en todos los dispositivos',
  pin_bloqueo: 'Sesión cerrada por intentos de PIN',
  limite_excedido: 'Demasiados intentos (bloqueado un rato)',
};

export function securityEventLabel(event: string): string {
  return event in LABELS ? LABELS[event as SecurityEvent] : 'Actividad';
}

/** Eventos que merecen llamar la atención si no los reconoces. */
export function isAlertEvent(event: string): boolean {
  return event === 'pin_bloqueo' || event === 'limite_excedido' || event === '2fa_desactivada';
}

/** Código de la app de autenticación: 6 números. */
export function cleanTotpCode(text: string): string {
  return text.replace(/\D/g, '').slice(0, 6);
}
export const isValidTotpCode = (code: string) => /^\d{6}$/.test(code);

/** ¿Falta el segundo paso? (Supabase: nivel actual aal1 y siguiente aal2) */
export function needsSecondFactor(
  level: { currentLevel: string | null; nextLevel: string | null } | null,
): boolean {
  return !!level && level.nextLevel === 'aal2' && level.currentLevel !== 'aal2';
}

export const PASSWORD_MIN = 8;
export function passwordProblem(password: string, confirm: string): string | null {
  if (password.length < PASSWORD_MIN) return `Mínimo ${PASSWORD_MIN} caracteres.`;
  if (password !== confirm) return 'Las contraseñas no coinciden.';
  return null;
}

/**
 * Aviso que se muestra en el login después de un cierre de sesión forzado
 * (por ejemplo, 5 intentos de PIN). Vive en memoria: se lee una vez.
 */
let notice: string | null = null;
export function setSignedOutNotice(text: string) {
  notice = text;
}
export function takeSignedOutNotice(): string | null {
  const n = notice;
  notice = null;
  return n;
}

/** Código del correo para recuperar la contraseña (Supabase manda de 6 a 10 números). */
export function cleanRecoveryCode(text: string): string {
  return text.replace(/\D/g, '').slice(0, 10);
}
export const isValidRecoveryCode = (code: string) => /^\d{6,10}$/.test(code);

/** El QR de Supabase llega como data URI de SVG; react-native-svg necesita el XML. */
export function qrSvgMarkup(dataUri: string): string | null {
  const comma = dataUri.indexOf(',');
  if (!dataUri.startsWith('data:image/svg+xml') || comma === -1) return null;
  let body = dataUri.slice(comma + 1);
  if (/;base64$/.test(dataUri.slice(0, comma))) return null;
  if (body.startsWith('%3C') || body.startsWith('%3c')) {
    try {
      body = decodeURIComponent(body);
    } catch {
      return null;
    }
  }
  return body.trimStart().startsWith('<svg') || body.trimStart().startsWith('<?xml') ? body : null;
}

/** "26 dic, 21:05" (hora del teléfono). */
export function formatEventDate(iso: string): string {
  const d = new Date(iso);
  const months = [
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${months[d.getMonth()]}, ${hh}:${mm}`;
}
