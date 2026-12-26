import { supabase } from '@/lib/supabase/client';

import type { SecurityEvent } from './securityLogic';

/**
 * Seguridad de la cuenta: verificación en dos pasos (TOTP de Supabase), cerrar sesión en
 * todos lados, cambiar contraseña y el registro de actividad. Nunca manda montos ni datos
 * personales a los registros.
 */

/** Deja registro de algo que solo la app sabe (best effort: no bloquea si no hay internet). */
export async function logSecurityEvent(event: 'cerrar_sesion_todos' | 'pin_bloqueo') {
  try {
    await supabase.rpc('log_security_event', { p_event: event });
  } catch {
    // sin internet: no pasa nada
  }
}

export async function changePassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw new Error(error.message);
}

export interface SecurityEventRow {
  id: number;
  event: SecurityEvent;
  created_at: string;
}

export async function recentSecurityEvents(limit = 20): Promise<SecurityEventRow[]> {
  const { data, error } = await supabase
    .from('security_events')
    .select('id, event, created_at')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as SecurityEventRow[];
}

// ——— Verificación en dos pasos (TOTP) ———

export interface TotpStatus {
  /** Factor verificado (activo) */
  factorId: string | null;
}

export async function totpStatus(): Promise<TotpStatus> {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw new Error(error.message);
  return { factorId: data.totp[0]?.id ?? null };
}

export interface TotpEnrollment {
  factorId: string;
  /** SVG del código QR (data URI) */
  qrSvg: string;
  /** Clave para escribir a mano en la app de autenticación */
  secret: string;
  /** otpauth://… para abrir la app de autenticación en el mismo teléfono */
  uri: string;
}

/** Paso 1: crea el factor (sin activar) y regresa el QR. */
export async function startTotpEnrollment(): Promise<TotpEnrollment> {
  // Si quedó uno a medias de otra vez, se borra
  const list = await supabase.auth.mfa.listFactors();
  for (const f of list.data?.all ?? []) {
    if (f.factor_type === 'totp' && f.status === 'unverified') {
      await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
  }
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: 'STABL',
    issuer: 'STABL',
  });
  if (error || !data) throw new Error(error?.message ?? 'Sin datos');
  return {
    factorId: data.id,
    qrSvg: data.totp.qr_code,
    secret: data.totp.secret,
    uri: data.totp.uri,
  };
}

/** Paso 2 (activar) o al entrar (segundo paso): verifica el código de 6 números. */
export async function verifyTotp(factorId: string, code: string): Promise<void> {
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) throw new Error(error.message);
}

/** Al entrar con dos pasos: busca el factor activo y verifica. */
export async function verifyLoginCode(code: string): Promise<void> {
  const { factorId } = await totpStatus();
  if (!factorId) throw new Error('Sin factor');
  await verifyTotp(factorId, code);
}

/** Apagar (Supabase exige sesión con dos pasos para hacerlo). */
export async function removeTotp(factorId: string): Promise<void> {
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) throw new Error(error.message);
  // La sesión actual sigue siendo aal2 hasta refrescarla
  await supabase.auth.refreshSession();
}

export async function assuranceLevel() {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) return null;
  return data;
}
