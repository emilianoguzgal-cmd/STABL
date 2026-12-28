/**
 * Formato de las llaves públicas de analítica y fallas. Si el valor no tiene la forma correcta
 * (por ejemplo, se pegó la URL de OpenTelemetry de Sentry en vez del DSN), esa herramienta se
 * apaga en lugar de fallar sin avisar. También lo usa `npm run revisar:llaves`.
 */
export const SENTRY_DSN_FORMAT =
  /^https:\/\/[0-9a-f]{32}@o\d+\.ingest\.(?:[a-z]{2}\.)?sentry\.io\/\d+$/;
export const POSTHOG_KEY_FORMAT = /^phc_[A-Za-z0-9]{20,}$/;

export const isValidSentryDsn = (dsn: string) => SENTRY_DSN_FORMAT.test(dsn.trim());
export const isValidPosthogKey = (key: string) => POSTHOG_KEY_FORMAT.test(key.trim());

export type SentryDsnProblem = 'vacio' | 'otlp' | 'sin_llave' | 'formato' | null;

export function sentryDsnProblem(dsn: string): SentryDsnProblem {
  const v = dsn.trim();
  if (!v) return 'vacio';
  if (isValidSentryDsn(v)) return null;
  if (/\/integration\/otlp|\/otlp\b/.test(v)) return 'otlp';
  if (!v.includes('@')) return 'sin_llave';
  return 'formato';
}
