import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { useAuth } from '@/features/auth/AuthProvider';
import { verifyLoginCode } from '@/features/auth/security';
import { cleanTotpCode, isValidTotpCode } from '@/features/auth/securityLogic';
import { spacing, useTheme } from '@/theme';

import { Logo } from './Logo';
import { Banner, Button, Field, Screen, T } from './ui';

/** Segundo paso al entrar: código de 6 números de la app de autenticación. */
export function MfaScreen() {
  const { colors } = useTheme();
  const { signOut } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const verify = async () => {
    if (!isValidTotpCode(code)) return setError('Escribe los 6 números.');
    setBusy(true);
    setError(null);
    try {
      await verifyLoginCode(code);
      // La sesión pasa a aal2 y la app sigue sola
    } catch (e) {
      setCode('');
      setBusy(false);
      setError(
        e instanceof Error && /rate|too many/i.test(e.message)
          ? 'Demasiados intentos. Espera unos minutos.'
          : 'Código incorrecto o vencido. Intenta con el que ves ahora.',
      );
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Screen contentStyle={{ justifyContent: 'center', flexGrow: 1, gap: spacing.md }}>
        <View style={{ alignItems: 'center', gap: spacing.sm }}>
          <Logo size={72} />
          <T variant="title">Verificación en dos pasos</T>
          <T color={colors.textMuted} align="center">
            Escribe el código de 6 números de tu app de autenticación.
          </T>
        </View>
        {error ? <Banner tone="warning" icon="alert-circle" title={error} /> : null}
        <Field
          label="Código"
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          value={code}
          onChangeText={(t) => setCode(cleanTotpCode(t))}
          onSubmitEditing={verify}
          autoFocus
        />
        <Button title="Verificar" onPress={verify} loading={busy} />
        <Button title="Salir" variant="ghost" onPress={() => void signOut()} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
