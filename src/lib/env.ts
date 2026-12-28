import { isValidPosthogKey, isValidSentryDsn } from './keyFormat';

/**
 * Variables públicas de Expo. Las llaves NUNCA van en el código: vienen de .env.
 * La anon/publishable key de Supabase es pública por diseño (RLS protege los datos).
 */
export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  posthogKey: process.env.EXPO_PUBLIC_POSTHOG_KEY ?? '',
  posthogHost: process.env.EXPO_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com',
  /** DSN de Sentry: es público por diseño (solo permite mandar reportes). */
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',
  /** Cloudflare Turnstile: la site key es pública por diseño; la secreta va solo en Supabase. */
  turnstileSiteKey: process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? '',
  /** Dominio con el que se carga el CAPTCHA (debe estar en la lista del sitio de Turnstile). */
  turnstileHost: process.env.EXPO_PUBLIC_TURNSTILE_HOST || 'stabl.mx',
} as const;

export const isSupabaseConfigured = env.supabaseUrl !== '' && env.supabaseAnonKey !== '';
export const isAnalyticsEnabled = isValidPosthogKey(env.posthogKey);
export const isCrashReportingEnabled = isValidSentryDsn(env.sentryDsn);
export const isCaptchaEnabled = env.turnstileSiteKey !== '';
