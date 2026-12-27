import { useRef, useState } from 'react';
import { Pressable, TextInput, type TextInputInstance, View } from 'react-native';

import { T } from '@/components/ui';
import { cleanOtp, OTP_LENGTH, otpBoxes } from '@/features/auth/otp';
import { fontSize, radius, spacing, useTheme } from '@/theme';

/**
 * Seis casillas para el código del correo. Por debajo es un solo campo: así funciona pegar
 * y el autollenado de iOS ("Desde Mail"), y VoiceOver lo lee como un campo de código.
 */
export function CodeBoxes({
  value,
  onChange,
  onComplete,
  error,
  autoFocus = true,
}: {
  value: string;
  onChange: (code: string) => void;
  onComplete?: (code: string) => void;
  error?: boolean;
  autoFocus?: boolean;
}) {
  const { colors } = useTheme();
  const input = useRef<TextInputInstance>(null);
  const [focused, setFocused] = useState(false);
  const boxes = otpBoxes(value);
  const active = Math.min(value.length, OTP_LENGTH - 1);

  return (
    <Pressable onPress={() => input.current?.focus()} accessible={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.sm }}>
        {boxes.map((digit, i) => {
          const current = focused && i === active;
          return (
            <View
              key={i}
              style={{
                width: 46,
                height: 56,
                borderRadius: radius.md,
                borderWidth: current || error ? 2 : 1,
                borderColor: error ? colors.warning : current ? colors.primary : colors.inputBorder,
                backgroundColor: colors.card,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <T style={{ fontSize: fontSize.xl, fontWeight: '700' }}>{digit}</T>
            </View>
          );
        })}
      </View>
      <TextInput
        ref={input}
        value={value}
        onChangeText={(t) => {
          const code = cleanOtp(t);
          onChange(code);
          if (code.length === OTP_LENGTH) onComplete?.(code);
        }}
        autoFocus={autoFocus}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={OTP_LENGTH + 4}
        caretHidden
        accessibilityLabel={`Código de ${OTP_LENGTH} números`}
        testID="code-input"
        style={{
          position: 'absolute',
          width: '100%',
          height: '100%',
          opacity: 0.01,
          color: 'transparent',
          backgroundColor: 'transparent',
          borderWidth: 0,
        }}
      />
    </Pressable>
  );
}
