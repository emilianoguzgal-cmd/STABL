import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/features/auth/AuthProvider';
import { logSecurityEvent } from '@/features/auth/security';
import { setSignedOutNotice } from '@/features/auth/securityLogic';
import {
  authenticateBiometric,
  clearSecurity,
  getPinFailures,
  getPinLength,
  hasPin,
  isBiometricEnabled,
  MAX_PIN_ATTEMPTS,
  registerPinAttempt,
} from '@/features/security/pin';
import { useLock } from '@/features/security/LockProvider';
import { reportSecuritySignal } from '@/lib/crashReporting';
import { radius, spacing, useTheme } from '@/theme';

import { Logo } from './Logo';
import { Button, T } from './ui';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'] as const;

/** Pantalla de bloqueo con teclado de PIN y biometría. */
export function LockScreen() {
  const { colors } = useTheme();
  const { unlock } = useLock();
  const { signOut } = useAuth();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [bio, setBio] = useState(false);
  const [pinSet, setPinSet] = useState(true);
  const [pinLength, setPinLength] = useState(4);

  const tryBio = useCallback(async () => {
    if (await authenticateBiometric()) unlock();
  }, [unlock]);

  useEffect(() => {
    Promise.all([isBiometricEnabled(), hasPin(), getPinLength(), getPinFailures()])
      .then(([b, p, len, fails]) => {
        setBio(b);
        setPinSet(p);
        setPinLength(len);
        setAttempts(fails);
        if (b) tryBio();
      })
      .catch(() => undefined);
  }, [tryBio]);

  const press = async (k: (typeof KEYS)[number]) => {
    setError(null);
    if (k === 'bio') {
      if (bio) tryBio();
      return;
    }
    if (k === 'del') {
      setPin((p) => p.slice(0, -1));
      return;
    }
    const next = (pin + k).slice(0, pinLength);
    setPin(next);
    if (next.length < pinLength) return;
    const res = await registerPinAttempt(next);
    if (res.ok) {
      unlock();
      return;
    }
    setPin('');
    setAttempts(MAX_PIN_ATTEMPTS - res.left);
    if (res.signOut) {
      // 5 intentos: por seguridad se cierra la sesión y hay que entrar con correo
      await logSecurityEvent('pin_bloqueo');
      reportSecuritySignal('pin_bloqueo');
      setSignedOutNotice('Cerramos tu sesión después de 5 intentos de PIN. Entra con tu correo.');
      await clearSecurity();
      await signOut();
      unlock();
      return;
    }
    setError(
      res.left === 1
        ? 'PIN incorrecto. Te queda 1 intento.'
        : `PIN incorrecto. Te quedan ${res.left} intentos.`,
    );
  };

  const forgot = async () => {
    await clearSecurity();
    await signOut();
    unlock();
  };

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background, zIndex: 100 }]}>
      <SafeAreaView
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg }}
      >
        <Logo size={64} />
        <T variant="subtitle">Escribe tu PIN</T>
        <View
          style={{ flexDirection: 'row', gap: spacing.md }}
          accessibilityLabel={`${pin.length} dígitos`}
        >
          {Array.from({ length: pinLength }).map((_, i) => (
            <View
              key={i}
              style={{
                width: 14,
                height: 14,
                borderRadius: 7,
                backgroundColor: i < pin.length ? colors.link : colors.border,
              }}
            />
          ))}
        </View>
        {error ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Ionicons name="alert-circle" size={16} color={colors.warning} />
            <T color={colors.warning}>{error}</T>
          </View>
        ) : (
          <T variant="caption">{pinSet ? `${pinLength} números` : 'Usa tu huella o rostro'}</T>
        )}
        <View
          style={{ flexDirection: 'row', flexWrap: 'wrap', width: 270, justifyContent: 'center' }}
        >
          {KEYS.map((k) => {
            const hiddenKey = k === 'bio' && !bio;
            return (
              <Pressable
                key={k}
                onPress={() => press(k)}
                disabled={hiddenKey || (!pinSet && k !== 'bio')}
                accessibilityRole="button"
                accessibilityLabel={k === 'bio' ? 'Usar biometría' : k === 'del' ? 'Borrar' : k}
                style={({ pressed }) => ({
                  width: 74,
                  height: 74,
                  margin: 7,
                  borderRadius: radius.pill,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor:
                    hiddenKey || k === 'del' || k === 'bio'
                      ? 'transparent'
                      : pressed
                        ? colors.cardAlt
                        : colors.card,
                  opacity: hiddenKey ? 0 : 1,
                })}
              >
                {k === 'bio' ? (
                  <Ionicons name="finger-print" size={30} color={colors.link} />
                ) : k === 'del' ? (
                  <Ionicons name="backspace-outline" size={28} color={colors.text} />
                ) : (
                  <Text style={{ fontSize: 28, fontWeight: '600', color: colors.text }}>{k}</Text>
                )}
              </Pressable>
            );
          })}
        </View>
        {attempts >= 3 || !pinSet ? (
          <Button title="¿Olvidaste tu PIN? Entra con tu correo" variant="ghost" onPress={forgot} />
        ) : null}
      </SafeAreaView>
    </View>
  );
}
