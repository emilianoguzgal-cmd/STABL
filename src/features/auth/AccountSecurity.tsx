import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { Banner, Button, Card, Divider, Field, Row, SectionTitle, T } from '@/components/ui';
import { useOfflineStatus } from '@/features/offline/OfflineProvider';
import { spacing, useTheme } from '@/theme';

import { useAuth } from './AuthProvider';
import {
  changePassword,
  recentSecurityEvents,
  removeTotp,
  startTotpEnrollment,
  totpStatus,
  verifyTotp,
  type TotpEnrollment,
} from './security';
import {
  cleanTotpCode,
  formatEventDate,
  isAlertEvent,
  isValidTotpCode,
  passwordProblem,
  qrSvgMarkup,
  securityEventLabel,
} from './securityLogic';

type Msg = { tone: 'warning' | 'positive'; text: string } | null;

const keys = {
  totp: ['auth', 'totp'] as const,
  events: ['auth', 'securityEvents'] as const,
};

/** Ajustes → Seguridad: dos pasos, contraseña, sesiones y actividad reciente. */
export function AccountSecurity() {
  const { colors } = useTheme();
  const qc = useQueryClient();
  const { userId, signOut } = useAuth();
  const offline = useOfflineStatus();
  const [msg, setMsg] = useState<Msg>(null);

  const totp = useQuery({ queryKey: keys.totp, queryFn: totpStatus, enabled: !!userId });
  const events = useQuery({
    queryKey: keys.events,
    queryFn: () => recentSecurityEvents(15),
    enabled: !!userId,
  });

  // ——— Dos pasos ———
  const [enroll, setEnroll] = useState<TotpEnrollment | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const startEnroll = async () => {
    setMsg(null);
    setBusy('enroll');
    try {
      setEnroll(await startTotpEnrollment());
    } catch {
      setMsg({ tone: 'warning', text: 'No pudimos empezar. Revisa tu internet.' });
    } finally {
      setBusy(null);
    }
  };

  const confirmEnroll = async () => {
    if (!enroll) return;
    if (!isValidTotpCode(code)) return setMsg({ tone: 'warning', text: 'Escribe los 6 números.' });
    setBusy('verify');
    try {
      await verifyTotp(enroll.factorId, code);
      setEnroll(null);
      setCode('');
      setMsg({ tone: 'positive', text: 'Listo: al entrar te pediremos el código.' });
      await qc.invalidateQueries({ queryKey: ['auth'] });
    } catch {
      setMsg({ tone: 'warning', text: 'Código incorrecto. Usa el que ves ahora en la app.' });
    } finally {
      setBusy(null);
    }
  };

  const [confirmOff, setConfirmOff] = useState(false);
  const turnOff = async () => {
    const factorId = totp.data?.factorId;
    if (!factorId) return;
    setBusy('off');
    try {
      await removeTotp(factorId);
      setConfirmOff(false);
      setMsg({ tone: 'positive', text: 'Quitamos la verificación en dos pasos.' });
      await qc.invalidateQueries({ queryKey: ['auth'] });
    } catch {
      setMsg({
        tone: 'warning',
        text: 'No pudimos quitarla. Sal y vuelve a entrar con tu código.',
      });
    } finally {
      setBusy(null);
    }
  };

  // ——— Contraseña ———
  const [pwOpen, setPwOpen] = useState(false);
  const [pw1, setPw1] = useState('');
  const [pw2, setPw2] = useState('');
  const savePassword = async () => {
    const problem = passwordProblem(pw1, pw2);
    if (problem) return setMsg({ tone: 'warning', text: problem });
    setBusy('pw');
    try {
      await changePassword(pw1);
      setPw1('');
      setPw2('');
      setPwOpen(false);
      setMsg({ tone: 'positive', text: 'Contraseña cambiada.' });
      await qc.invalidateQueries({ queryKey: keys.events });
    } catch (e) {
      setMsg({
        tone: 'warning',
        text:
          e instanceof Error && /weak|pwned|leaked/i.test(e.message)
            ? 'Esa contraseña apareció en filtraciones. Elige otra.'
            : 'No pudimos cambiarla. Revisa tu internet.',
      });
    } finally {
      setBusy(null);
    }
  };

  // ——— Sesiones ———
  const [confirmAll, setConfirmAll] = useState(false);
  const outEverywhere = async () => {
    setBusy('all');
    try {
      await signOut({ everywhere: true });
    } catch {
      setBusy(null);
      setMsg({ tone: 'warning', text: 'Necesitas internet para cerrar las otras sesiones.' });
    }
  };

  const active = !!totp.data?.factorId;
  const qr = enroll ? qrSvgMarkup(enroll.qrSvg) : null;

  return (
    <>
      {msg ? (
        <Banner
          tone={msg.tone}
          icon={msg.tone === 'warning' ? 'alert-circle' : 'checkmark-circle'}
          title={msg.text}
        />
      ) : null}

      <Card style={{ gap: spacing.md }}>
        <T variant="subtitle">Verificación en dos pasos</T>
        <T variant="caption">
          {active
            ? 'Activa. Al entrar te pedimos el código de tu app de autenticación.'
            : 'Además de tu contraseña, te pedimos un código de una app como Google Authenticator o 1Password.'}
        </T>
        {!active && !enroll ? (
          <Button
            title="Activar"
            variant="secondary"
            icon="shield-checkmark-outline"
            onPress={startEnroll}
            loading={busy === 'enroll'}
            disabled={!offline.online}
          />
        ) : null}
        {enroll ? (
          <>
            <T>1. Escanea el código con tu app de autenticación.</T>
            {qr ? (
              <View
                style={{
                  alignSelf: 'center',
                  backgroundColor: '#FFFFFF',
                  padding: spacing.md,
                  borderRadius: 12,
                }}
                accessibilityLabel="Código QR para la app de autenticación"
              >
                <SvgXml xml={qr} width={180} height={180} />
              </View>
            ) : null}
            <Button
              title="Abrir mi app de autenticación"
              variant="ghost"
              onPress={() => Linking.openURL(enroll.uri).catch(() => undefined)}
            />
            <T variant="caption">O escribe esta clave a mano:</T>
            <Text selectable style={{ color: colors.text, fontWeight: '700', letterSpacing: 1 }}>
              {enroll.secret}
            </Text>
            <T>2. Escribe el código de 6 números que te muestra.</T>
            <Field
              label="Código"
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              value={code}
              onChangeText={(t) => setCode(cleanTotpCode(t))}
            />
            <Row>
              <Button
                title="Cancelar"
                variant="ghost"
                style={{ flex: 1 }}
                onPress={() => {
                  setEnroll(null);
                  setCode('');
                }}
              />
              <Button
                title="Activar"
                style={{ flex: 1 }}
                onPress={confirmEnroll}
                loading={busy === 'verify'}
              />
            </Row>
          </>
        ) : null}
        {active && !confirmOff ? (
          <Button title="Quitar" variant="ghost" onPress={() => setConfirmOff(true)} />
        ) : null}
        {active && confirmOff ? (
          <>
            <T variant="caption">Tu cuenta queda protegida solo con la contraseña.</T>
            <Row>
              <Button
                title="Cancelar"
                variant="ghost"
                style={{ flex: 1 }}
                onPress={() => setConfirmOff(false)}
              />
              <Button
                title="Quitar"
                variant="danger"
                style={{ flex: 1 }}
                onPress={turnOff}
                loading={busy === 'off'}
              />
            </Row>
          </>
        ) : null}
      </Card>

      <Card style={{ gap: spacing.md }}>
        <T variant="subtitle">Contraseña</T>
        {!pwOpen ? (
          <Button title="Cambiar contraseña" variant="secondary" onPress={() => setPwOpen(true)} />
        ) : (
          <>
            <Field
              label="Contraseña nueva (mínimo 8)"
              secureTextEntry
              textContentType="newPassword"
              value={pw1}
              onChangeText={setPw1}
            />
            <Field
              label="Repite la contraseña"
              secureTextEntry
              textContentType="newPassword"
              value={pw2}
              onChangeText={setPw2}
            />
            <Row>
              <Button
                title="Cancelar"
                variant="ghost"
                style={{ flex: 1 }}
                onPress={() => setPwOpen(false)}
              />
              <Button
                title="Guardar"
                style={{ flex: 1 }}
                onPress={savePassword}
                loading={busy === 'pw'}
              />
            </Row>
          </>
        )}
      </Card>

      <Card style={{ gap: spacing.md }}>
        <T variant="subtitle">Sesiones</T>
        <T variant="caption">
          Si perdiste un teléfono o ves algo raro, cierra la sesión en todos lados.
        </T>
        {!confirmAll ? (
          <Button
            title="Cerrar sesión en todos los dispositivos"
            variant="secondary"
            icon="phone-portrait-outline"
            onPress={() => setConfirmAll(true)}
          />
        ) : (
          <>
            <T style={{ fontWeight: '700' }}>¿Cerrar sesión en todos lados?</T>
            <T variant="caption">También en este teléfono. Vuelves a entrar con tu correo.</T>
            <Row>
              <Button
                title="Cancelar"
                variant="ghost"
                style={{ flex: 1 }}
                onPress={() => setConfirmAll(false)}
              />
              <Button
                title="Cerrar todas"
                variant="danger"
                style={{ flex: 1 }}
                onPress={outEverywhere}
                loading={busy === 'all'}
              />
            </Row>
          </>
        )}
      </Card>

      <SectionTitle>Actividad reciente</SectionTitle>
      <Card style={{ gap: spacing.sm }}>
        {(events.data ?? []).length === 0 ? (
          <T variant="caption">{events.isLoading ? 'Cargando…' : 'Aún no hay actividad.'}</T>
        ) : (
          (events.data ?? []).map((e, i) => (
            <View key={e.id} style={{ gap: spacing.sm }}>
              {i > 0 ? <Divider /> : null}
              <Row style={{ justifyContent: 'space-between' }}>
                <T style={{ flex: 1 }} color={isAlertEvent(e.event) ? colors.warning : undefined}>
                  {securityEventLabel(e.event)}
                </T>
                <T variant="caption">{formatEventDate(e.created_at)}</T>
              </Row>
            </View>
          ))
        )}
        <T variant="caption">¿No reconoces algo? Cambia tu contraseña y cierra las sesiones.</T>
      </Card>

      <SectionTitle>Este teléfono</SectionTitle>
    </>
  );
}
