import * as ScreenCapture from 'expo-screen-capture';
import { useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';

import { shouldShield } from '@/lib/appSwitcher';
import { useTheme } from '@/theme';

import { Logo } from './Logo';

/**
 * Oculta los montos en la vista de apps abiertas:
 * - iOS: desenfoque nativo (enableAppSwitcherProtectionAsync) + esta cubierta.
 * - Android: FLAG_SECURE (pantalla en blanco en recientes; también evita capturas).
 */
export function AppSwitcherShield() {
  const { colors } = useTheme();
  const [covered, setCovered] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'ios') {
      ScreenCapture.enableAppSwitcherProtectionAsync(1).catch(() => undefined);
    } else if (Platform.OS === 'android') {
      ScreenCapture.preventScreenCaptureAsync('stabl').catch(() => undefined);
    }
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (s) => setCovered(shouldShield(s)));
    return () => sub.remove();
  }, []);

  if (!covered) return null;
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: colors.background,
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
        },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Logo size={96} />
    </View>
  );
}
