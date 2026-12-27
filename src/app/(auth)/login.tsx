import { zodResolver } from '@hookform/resolvers/zod';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { GoogleButton } from '@/components/GoogleButton';
import { Logo } from '@/components/Logo';
import { Banner, Button, Field, Screen, T } from '@/components/ui';
import { authErrorMessage } from '@/features/auth/AuthProvider';
import { useCaptcha } from '@/features/auth/Captcha';
import { takeSignedOutNotice } from '@/features/auth/securityLogic';
import { loginSchema, type LoginValues } from '@/features/auth/schemas';
import { reportSecuritySignal, securitySignalFor } from '@/lib/crashReporting';
import { supabase } from '@/lib/supabase/client';
import { fontSize, spacing, useTheme } from '@/theme';

export default function LoginScreen() {
  const { colors } = useTheme();
  const [error, setError] = useState<string | null>(null);
  // Por ejemplo: "cerramos tu sesión después de 5 intentos de PIN"
  const [notice] = useState(takeSignedOutNotice);
  const { captcha, getToken } = useCaptcha();
  // Viene de "Revisa tu correo" después de confirmar con el botón del correo
  const { email: emailParam } = useLocalSearchParams<{ email?: string }>();
  const { control, handleSubmit, formState } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: emailParam ?? '', password: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    let captchaToken: string | undefined;
    try {
      captchaToken = await getToken();
    } catch (err) {
      reportSecuritySignal('captcha_fallo');
      setError(err instanceof Error ? err.message : authErrorMessage('captcha'));
      return;
    }
    const { error: e } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
      options: { captchaToken },
    });
    if (e) {
      // Se registró pero no confirmó: lo llevamos a poner el código (puede pedir otro)
      if (/email not confirmed/i.test(e.message)) {
        router.push({ pathname: '/verificar', params: { email: values.email.trim() } });
        return;
      }
      const signal = securitySignalFor(e.message);
      if (signal) reportSecuritySignal(signal);
      setError(authErrorMessage(e.message));
    }
  });

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen contentStyle={{ justifyContent: 'center', flexGrow: 1 }}>
        <View style={{ alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xl }}>
          <Logo size={112} />
          <T variant="title" style={{ fontSize: fontSize.xxl, fontWeight: '800' }}>
            STABL
          </T>
          <T color={colors.textMuted}>Tranquilidad financiera</T>
        </View>
        {notice && !error ? <Banner tone="neutral" icon="lock-closed" title={notice} /> : null}
        {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
        <Controller
          control={control}
          name="email"
          render={({ field, fieldState }) => (
            <Field
              label="Correo"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={fieldState.error?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="password"
          render={({ field, fieldState }) => (
            <Field
              label="Contraseña"
              secureTextEntry
              autoComplete="password"
              textContentType="password"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              onSubmitEditing={() => onSubmit()}
              error={fieldState.error?.message}
            />
          )}
        />
        {captcha}
        <Button title="Entrar" onPress={onSubmit} loading={formState.isSubmitting} />
        <View style={{ alignItems: 'center' }}>
          <Link style={{ padding: spacing.sm }} href="/recuperar">
            <T color={colors.link}>¿Olvidaste tu contraseña?</T>
          </Link>
        </View>
        <GoogleButton />
        <View style={{ alignItems: 'center' }}>
          <Link style={{ padding: spacing.md }} href="/registro">
            <T color={colors.link} style={{ fontWeight: '700' }}>
              ¿No tienes cuenta? Crea una
            </T>
          </Link>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
