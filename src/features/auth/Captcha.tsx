import { useCallback, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

import { env, isCaptchaEnabled } from '@/lib/env';

import {
  CAPTCHA_ERROR,
  CAPTCHA_TIMEOUT_MS,
  parseCaptchaMessage,
  RUN_CAPTCHA_JS,
  turnstileHtml,
} from './captcha';

// Con el genérico por defecto (undefined) las props quedan como `never` en TS estricto
const TurnstileWebView = WebView<object>;

interface Pending {
  resolve: (token: string) => void;
  reject: (e: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * CAPTCHA invisible para registro, login y recuperar contraseña.
 * - `captcha`: ponlo en la pantalla (no se ve; solo aparece si Cloudflare pide interacción).
 * - `getToken()`: pide un token nuevo justo antes de llamar a Supabase.
 * Sin site key configurada (o en web), no hace nada y regresa undefined.
 */
export function useCaptcha(): { captcha: ReactNode; getToken: () => Promise<string | undefined> } {
  const ref = useRef<WebView<object>>(null);
  const pending = useRef<Pending | null>(null);
  const [interactive, setInteractive] = useState(false);
  const active = isCaptchaEnabled && Platform.OS !== 'web';

  const finish = useCallback((result: { token?: string; error?: Error }) => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    clearTimeout(p.timer);
    setInteractive(false);
    if (result.token) p.resolve(result.token);
    else p.reject(result.error ?? new Error(CAPTCHA_ERROR));
  }, []);

  const onMessage = useCallback(
    (e: WebViewMessageEvent) => {
      const m = parseCaptchaMessage(e.nativeEvent.data);
      if (!m) return;
      if (m.type === 'token') finish({ token: m.token });
      else if (m.type === 'interactive') setInteractive(true);
      else if (m.type === 'error' || m.type === 'expired')
        finish({ error: new Error(CAPTCHA_ERROR) });
    },
    [finish],
  );

  const getToken = useCallback(async (): Promise<string | undefined> => {
    if (!active) return undefined;
    finish({ error: new Error(CAPTCHA_ERROR) });
    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(
        () => finish({ error: new Error(CAPTCHA_ERROR) }),
        CAPTCHA_TIMEOUT_MS,
      );
      pending.current = { resolve, reject, timer };
      ref.current?.injectJavaScript(RUN_CAPTCHA_JS);
    });
  }, [active, finish]);

  const html = useMemo(() => (active ? turnstileHtml(env.turnstileSiteKey) : ''), [active]);

  const captcha = active ? (
    <View
      accessibilityElementsHidden={!interactive}
      importantForAccessibility={interactive ? 'auto' : 'no-hide-descendants'}
      pointerEvents={interactive ? 'auto' : 'none'}
      style={
        interactive
          ? { height: 70, width: 300, alignSelf: 'center' }
          : { position: 'absolute', width: 1, height: 1, opacity: 0 }
      }
    >
      <TurnstileWebView
        ref={ref}
        source={{ html, baseUrl: `https://${env.turnstileHost}` }}
        originWhitelist={['https://*']}
        onMessage={onMessage}
        javaScriptEnabled
        scrollEnabled={false}
        style={{ backgroundColor: 'transparent' }}
        // Solo Cloudflare: cualquier otra navegación se bloquea
        onShouldStartLoadWithRequest={(r: ShouldStartLoadRequest) =>
          r.url.startsWith(`https://${env.turnstileHost}`) ||
          r.url.startsWith('https://challenges.cloudflare.com/') ||
          r.url === 'about:blank'
        }
      />
    </View>
  ) : null;

  return { captcha, getToken };
}
