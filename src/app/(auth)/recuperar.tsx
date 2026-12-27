import { Link } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { CodeBoxes } from '@/components/CodeBoxes';
import { Banner, Button, Field, Screen, T } from '@/components/ui';
import { authErrorMessage } from '@/features/auth/AuthProvider';
import { useCaptcha } from '@/features/auth/Captcha';
import {
  isCompleteOtp,
  isValidEmail,
  otpProblem,
  otpProblemMessage,
  resendLabel,
} from '@/features/auth/otp';
import { passwordProblem } from '@/features/auth/securityLogic';
import { useResendTimer } from '@/features/auth/useResendTimer';
import { reportSecuritySignal, securitySignalFor } from '@/lib/crashReporting';
import { supabase } from '@/lib/supabase/client';
import { spacing, useTheme } from '@/theme';

type Step = 'correo' | 'codigo' | 'contrasena';

/**
 * Olvidé mi contraseña: correo → código de 6 números → contraseña nueva (sin links).
 * Siempre decimos lo mismo, exista o no la cuenta, para no revelar qué correos usan STABL.
 * El código se revisa al guardar: si lo revisáramos antes, Supabase abriría la sesión y la
 * app saltaría a la pantalla principal sin dejar poner la contraseña.
 */
export default function RecuperarScreen() {
  const { colors } = useTheme();
  const { captcha, getToken } = useCaptcha();
  const { sentAt, wait, markSent } = useResendTimer(null);
  const [step, setStep] = useState<Step>('correo');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const send = async () => {
    if (!isValidEmail(email)) return setError('Escribe un correo válido.');
    if (wait > 0) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const captchaToken = await getToken();
      const { error: e } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        captchaToken,
      });
      // Solo mostramos errores que no dicen si la cuenta existe
      const signal = e ? securitySignalFor(e.message) : null;
      if (signal) reportSecuritySignal(signal);
      if (e && /captcha|rate|security purposes|network|fetch/i.test(e.message)) {
        setError(authErrorMessage(e.message));
        return;
      }
      markSent();
      setCode('');
      if (step === 'codigo') setInfo('Te mandamos un código nuevo. El anterior ya no sirve.');
      setStep('codigo');
    } catch (err) {
      setError(err instanceof Error ? err.message : authErrorMessage(''));
    } finally {
      setBusy(false);
    }
  };

  const toPassword = (value = code) => {
    if (!isCompleteOtp(value)) return setError('Escribe los 6 números del correo.');
    setError(null);
    setInfo(null);
    setStep('contrasena');
  };

  const save = async () => {
    const problem = passwordProblem(password, confirm);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: code,
      type: 'recovery',
    });
    if (e) {
      setBusy(false);
      setCode('');
      setStep('codigo');
      setError(otpProblemMessage(otpProblem(e.message, sentAt, Date.now())));
      return;
    }
    // Ya hay sesión: la app pasa a la pantalla principal mientras se guarda la contraseña
    await supabase.auth.updateUser({ password });
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen contentStyle={{ justifyContent: 'center', flexGrow: 1, gap: spacing.md }}>
        <T variant="title">
          {step === 'contrasena' ? 'Tu contraseña nueva' : 'Recuperar contraseña'}
        </T>
        {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
        {info ? <Banner tone="primary" icon="mail" title={info} /> : null}
        {step === 'correo' ? (
          <>
            <T color={colors.textMuted}>Te mandamos un código de 6 números a tu correo.</T>
            <Field
              label="Correo"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              value={email}
              onChangeText={setEmail}
              onSubmitEditing={send}
            />
            {captcha}
            <Button title="Mandar código" onPress={send} loading={busy} />
          </>
        ) : step === 'codigo' ? (
          <>
            <T color={colors.textMuted}>
              Si hay una cuenta con {email.trim()}, te llegó un código de 6 números.
            </T>
            <CodeBoxes
              value={code}
              onChange={(c) => {
                setCode(c);
                if (error) setError(null);
              }}
              onComplete={toPassword}
              error={!!error}
            />
            {captcha}
            <Button title="Seguir" onPress={() => toPassword()} />
            <Button
              title={resendLabel(wait)}
              variant="ghost"
              disabled={wait > 0}
              loading={busy}
              onPress={send}
            />
            <Button
              title="Cambiar correo"
              variant="ghost"
              onPress={() => {
                setStep('correo');
                setCode('');
                setError(null);
                setInfo(null);
              }}
            />
          </>
        ) : (
          <>
            <T color={colors.textMuted}>Mínimo 8 caracteres.</T>
            <Field
              label="Contraseña nueva"
              secureTextEntry
              textContentType="newPassword"
              autoComplete="new-password"
              value={password}
              onChangeText={setPassword}
              autoFocus
            />
            <Field
              label="Repite la contraseña"
              secureTextEntry
              textContentType="newPassword"
              value={confirm}
              onChangeText={setConfirm}
              onSubmitEditing={save}
            />
            <Button title="Guardar contraseña" onPress={save} loading={busy} />
            <Button
              title="Cambiar el código"
              variant="ghost"
              onPress={() => {
                setStep('codigo');
                setError(null);
              }}
            />
          </>
        )}
        <View style={{ alignItems: 'center' }}>
          <Link style={{ padding: spacing.md }} href="/login">
            <T color={colors.link} style={{ fontWeight: '700' }}>
              Volver a entrar
            </T>
          </Link>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
