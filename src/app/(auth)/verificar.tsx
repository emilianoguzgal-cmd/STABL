import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { CodeBoxes } from '@/components/CodeBoxes';
import { Banner, Button, Icon, Screen, T } from '@/components/ui';
import { authErrorMessage } from '@/features/auth/AuthProvider';
import { useCaptcha } from '@/features/auth/Captcha';
import { isCompleteOtp, otpProblem, otpProblemMessage, resendLabel } from '@/features/auth/otp';
import { useResendTimer } from '@/features/auth/useResendTimer';
import { reportSecuritySignal, securitySignalFor } from '@/lib/crashReporting';
import { supabase } from '@/lib/supabase/client';
import { spacing, useTheme } from '@/theme';

/**
 * "Revisa tu correo": confirma la cuenta con el código de 6 números (sin links, funciona en
 * Expo Go). Al confirmar, Supabase abre la sesión y la app sigue sola al onboarding.
 */
export default function VerificarScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ email?: string; sent?: string }>();
  const email = (params.email ?? '').trim();
  const { captcha, getToken } = useCaptcha();
  const sent = Number(params.sent);
  const { sentAt, wait, markSent } = useResendTimer(
    Number.isFinite(sent) && sent > 0 ? sent : null,
  );
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const verify = async (value = code) => {
    if (!isCompleteOtp(value)) return setError('Escribe los 6 números del correo.');
    if (busy) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    const { error: e } = await supabase.auth.verifyOtp({ email, token: value, type: 'signup' });
    if (e) {
      setBusy(false);
      setCode('');
      setError(otpProblemMessage(otpProblem(e.message, sentAt, Date.now())));
    }
    // Si salió bien, la sesión nueva cambia de pantalla sola
  };

  const resend = async () => {
    if (wait > 0 || busy) return;
    setError(null);
    setInfo(null);
    try {
      const captchaToken = await getToken();
      const { error: e } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: { captchaToken },
      });
      if (e) {
        const signal = securitySignalFor(e.message);
        if (signal) reportSecuritySignal(signal);
        setError(authErrorMessage(e.message));
        return;
      }
      markSent();
      setCode('');
      setInfo('Te mandamos un código nuevo. El anterior ya no sirve.');
    } catch (err) {
      setError(err instanceof Error ? err.message : authErrorMessage(''));
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen contentStyle={{ justifyContent: 'center', flexGrow: 1, gap: spacing.lg }}>
        <View style={{ alignItems: 'center', gap: spacing.sm }}>
          <Icon name="mail-unread-outline" size={48} color={colors.primary} />
          <T variant="title">Revisa tu correo</T>
          <T align="center" color={colors.textMuted}>
            Te mandamos un código de 6 números a
          </T>
          <T align="center" style={{ fontWeight: '700' }}>
            {email}
          </T>
        </View>
        {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
        {info ? <Banner tone="primary" icon="mail" title={info} /> : null}
        <CodeBoxes
          value={code}
          onChange={(c) => {
            setCode(c);
            if (error) setError(null);
          }}
          onComplete={(c) => void verify(c)}
          error={!!error}
        />
        {captcha}
        <Button title="Confirmar" onPress={() => void verify()} loading={busy} />
        <Button
          title={resendLabel(wait)}
          variant="ghost"
          disabled={wait > 0}
          onPress={() => void resend()}
        />
        <Button
          title="Cambiar correo"
          variant="ghost"
          onPress={() => router.replace({ pathname: '/registro', params: { email } })}
        />
        <Button
          title="Ya confirmé con el botón del correo"
          variant="ghost"
          onPress={() => router.replace({ pathname: '/login', params: { email } })}
        />
        <T variant="caption" align="center">
          ¿No llega? Busca en spam o promociones. El código vence en 1 hora. Si el correo trae un
          botón en lugar de código, tócalo y después entra con tu contraseña.
        </T>
      </Screen>
    </KeyboardAvoidingView>
  );
}
