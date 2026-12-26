import { Link } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { Banner, Button, Field, Screen, T } from '@/components/ui';
import { authErrorMessage } from '@/features/auth/AuthProvider';
import { useCaptcha } from '@/features/auth/Captcha';
import {
  cleanRecoveryCode,
  isValidRecoveryCode,
  passwordProblem,
} from '@/features/auth/securityLogic';
import { reportSecuritySignal, securitySignalFor } from '@/lib/crashReporting';
import { supabase } from '@/lib/supabase/client';
import { spacing, useTheme } from '@/theme';

/**
 * Recuperar contraseña con un código que llega al correo (funciona en Expo Go, sin links).
 * Siempre decimos lo mismo, exista o no la cuenta, para no revelar qué correos usan STABL.
 */
export default function RecuperarScreen() {
  const { colors } = useTheme();
  const { captcha, getToken } = useCaptcha();
  const [step, setStep] = useState<'correo' | 'codigo'>('correo');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    const clean = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(clean)) return setError('Escribe un correo válido.');
    setBusy(true);
    setError(null);
    try {
      const captchaToken = await getToken();
      const { error: e } = await supabase.auth.resetPasswordForEmail(clean, { captchaToken });
      // Solo mostramos errores que no dicen si la cuenta existe
      const signal = e ? securitySignalFor(e.message) : null;
      if (signal) reportSecuritySignal(signal);
      if (e && /captcha|rate|security purposes|network|fetch/i.test(e.message)) {
        setError(authErrorMessage(e.message));
        return;
      }
      setStep('codigo');
    } catch (err) {
      setError(err instanceof Error ? err.message : authErrorMessage(''));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!isValidRecoveryCode(code)) return setError('Escribe el código del correo.');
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
      setError(
        /expired|invalid/i.test(e.message)
          ? 'El código no sirve o ya venció. Pide otro.'
          : authErrorMessage(e.message),
      );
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
        <T variant="title">Recuperar contraseña</T>
        {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
        {step === 'correo' ? (
          <>
            <T color={colors.textMuted}>Te mandamos un código a tu correo.</T>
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
        ) : (
          <>
            <Banner
              tone="primary"
              icon="mail"
              title="Si hay una cuenta con ese correo, te llegó un código."
            />
            <Field
              label="Código del correo"
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              value={code}
              onChangeText={(t) => setCode(cleanRecoveryCode(t))}
            />
            <Field
              label="Contraseña nueva (mínimo 8)"
              secureTextEntry
              textContentType="newPassword"
              autoComplete="new-password"
              value={password}
              onChangeText={setPassword}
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
              title="Mandar otro código"
              variant="ghost"
              onPress={() => {
                setStep('correo');
                setCode('');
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
