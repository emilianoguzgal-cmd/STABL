/**
 * CAPTCHA invisible con Cloudflare Turnstile (partes puras, sin React Native).
 * El widget corre en una WebView oculta (funciona en Expo Go) y manda el token a la app;
 * la app lo pasa a Supabase Auth como `captchaToken`. Supabase lo valida con la llave secreta.
 */

export type CaptchaMessage =
  | { type: 'ready' }
  | { type: 'token'; token: string }
  | { type: 'interactive' }
  | { type: 'expired' }
  | { type: 'error'; code: string };

/** Lee lo que manda la WebView. Cualquier cosa rara → null. */
export function parseCaptchaMessage(raw: string): CaptchaMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const m = data as Record<string, unknown>;
  switch (m.type) {
    case 'ready':
    case 'interactive':
    case 'expired':
      return { type: m.type };
    case 'token':
      return typeof m.token === 'string' && m.token.length > 0 && m.token.length < 4096
        ? { type: 'token', token: m.token }
        : null;
    case 'error':
      return { type: 'error', code: String(m.code ?? '').slice(0, 40) };
    default:
      return null;
  }
}

/** Solo letras, números, guion y guion bajo (así se ven las site keys). */
export function isValidSiteKey(key: string): boolean {
  return /^[A-Za-z0-9_-]{8,100}$/.test(key);
}

/** Página mínima con el widget. `execution: 'execute'` = solo corre cuando la app lo pide. */
export function turnstileHtml(siteKey: string): string {
  if (!isValidSiteKey(siteKey)) throw new Error('Site key inválida');
  return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?onload=stablLoad&render=explicit" async defer></script>
</head><body style="margin:0;background:transparent"><div id="w"></div><script>
var wid=null;
function post(m){window.ReactNativeWebView.postMessage(JSON.stringify(m));}
function stablLoad(){
  wid=turnstile.render('#w',{
    sitekey:'${siteKey}',
    execution:'execute',
    appearance:'interaction-only',
    language:'es',
    callback:function(t){post({type:'token',token:t});},
    'before-interactive-callback':function(){post({type:'interactive'});},
    'expired-callback':function(){post({type:'expired'});},
    'error-callback':function(c){post({type:'error',code:String(c)});return true;}
  });
  post({type:'ready'});
}
function stablRun(){
  if(wid===null){setTimeout(stablRun,150);return;}
  turnstile.reset(wid);turnstile.execute(wid);
}
</script></body></html>`;
}

/** JavaScript que la app inyecta para pedir un token nuevo (cada token sirve una vez). */
export const RUN_CAPTCHA_JS = 'stablRun(); true;';

export const CAPTCHA_TIMEOUT_MS = 20_000;

export const CAPTCHA_ERROR = 'No pudimos verificar que eres tú. Intenta de nuevo.';
