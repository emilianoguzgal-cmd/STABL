import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { resetAnalytics } from '@/lib/analyticsClient';
import { isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase/client';

import { clearSecurity } from '../security/pin';
import { clearOffline } from '../offline/runtime';
import { assuranceLevel, logSecurityEvent } from './security';
import { needsSecondFactor } from './securityLogic';

interface AuthValue {
  session: Session | null;
  userId: string | null;
  loading: boolean;
  /** Tiene verificación en dos pasos y aún no escribe el código en esta sesión */
  needsMfa: boolean;
  /** `everywhere`: también revoca las sesiones de los demás teléfonos */
  signOut: (opts?: { everywhere?: boolean }) => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [needsMfa, setNeedsMfa] = useState(false);
  // Usuario para el que ya sabemos si falta el segundo paso (solo la primera vez bloquea)
  const [mfaCheckedUser, setMfaCheckedUser] = useState<string | null>(null);
  const queryClient = useQueryClient();

  // Cada token nuevo puede cambiar el nivel (aal1 → aal2 al escribir el código)
  const token = session?.access_token ?? null;
  const uid = session?.user.id ?? null;
  useEffect(() => {
    if (!token || !uid) return;
    let alive = true;
    assuranceLevel()
      .then((level) => {
        if (!alive) return;
        setNeedsMfa(needsSecondFactor(level));
        setMfaCheckedUser(uid);
      })
      .catch(() => {
        if (alive) setMfaCheckedUser(uid);
      });
    return () => {
      alive = false;
    };
  }, [token, uid]);
  const mfaReady = !!uid && mfaCheckedUser === uid;

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (mounted) setSession(data.session);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (!s) queryClient.clear();
    });
    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, [queryClient]);

  const value = useMemo<AuthValue>(
    () => ({
      session,
      // Sin el segundo paso no hay usuario para las consultas (la base tampoco respondería)
      userId: uid && mfaReady && !needsMfa ? uid : null,
      // Con sesión, esperamos a saber si falta el segundo paso
      loading: loading || (!!uid && !mfaReady),
      needsMfa: !!uid && mfaReady && needsMfa,
      signOut: async (opts?: { everywhere?: boolean }) => {
        if (opts?.everywhere) {
          // Primero en el servidor (si falla por internet, no salimos a medias)
          await logSecurityEvent('cerrar_sesion_todos');
          const { error } = await supabase.auth.signOut({ scope: 'global' });
          if (error) throw new Error(error.message);
        }
        // El PIN es de esta cuenta en este teléfono: se borra al salir
        await clearSecurity().catch(() => undefined);
        await supabase.auth.signOut({ scope: 'local' });
        resetAnalytics();
        // Lo guardado en el celular era de esa cuenta
        await clearOffline().catch(() => undefined);
        queryClient.clear();
      },
    }),
    [session, loading, uid, mfaReady, needsMfa, queryClient],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth fuera de AuthProvider');
  return ctx;
}

/** Para pantallas dentro de la zona protegida: siempre hay usuario. */
export function useUserId(): string {
  const { userId } = useAuth();
  if (!userId) throw new Error('Se requiere sesión');
  return userId;
}

/** Traduce errores de Supabase Auth a mensajes amables. */
export function authErrorMessage(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'Correo o contraseña incorrectos.';
  if (m.includes('captcha')) return 'No pudimos verificar que eres tú. Intenta de nuevo.';
  if (m.includes('rate limit') || m.includes('too many') || m.includes('security purposes'))
    return 'Demasiados intentos. Espera unos minutos e intenta de nuevo.';
  if (m.includes('email not confirmed')) return 'Confirma tu correo con el código que te mandamos.';
  if (m.includes('pwned') || m.includes('weak') || m.includes('leaked'))
    return 'Esa contraseña apareció en filtraciones. Elige otra.';
  if (m.includes('already registered') || m.includes('already been registered'))
    return 'Ese correo ya tiene cuenta. Intenta iniciar sesión.';
  if (m.includes('password')) return 'La contraseña debe tener al menos 8 caracteres.';
  if (m.includes('network') || m.includes('fetch'))
    return 'No pudimos conectarnos. Revisa tu internet e intenta de nuevo.';
  if (m.includes('email')) return 'Revisa que el correo esté bien escrito.';
  return 'Algo salió mal. Intenta de nuevo en un momento.';
}
