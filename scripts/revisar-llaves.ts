/**
 * Revisa que las llaves de PostHog y Sentry en .env tengan la forma correcta, sin mostrarlas.
 * Uso: npm run revisar:llaves
 */
import { readFileSync } from 'node:fs';

import { isValidPosthogKey, sentryDsnProblem } from '../src/lib/keyFormat.ts';

const env: Record<string, string> = {};
for (const line of readFileSync('.env', 'utf8').split('\n')) {
  const i = line.indexOf('=');
  if (i > 0 && !line.startsWith('#')) env[line.slice(0, i).trim()] = line.slice(i + 1).trim();
}

const key = env.EXPO_PUBLIC_POSTHOG_KEY ?? '';
const host = env.EXPO_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com';
console.log(
  'PostHog:',
  !key
    ? 'sin llave (apagado)'
    : isValidPosthogKey(key)
      ? `bien (${host})`
      : 'la llave no empieza con phc_ o está incompleta',
);

const problems = {
  vacio: 'sin DSN (apagado)',
  otlp: 'pegaste la URL de OpenTelemetry (…/integration/otlp). Copia el campo "DSN" de Client Keys.',
  sin_llave:
    'falta la llave antes de la @ (https://LLAVE@o….ingest.sentry.io/…). Copia el campo "DSN".',
  formato: 'no tiene la forma https://LLAVE@o….ingest.sentry.io/NÚMERO. Copia el campo "DSN".',
};
const p = sentryDsnProblem(env.EXPO_PUBLIC_SENTRY_DSN ?? '');
console.log('Sentry: ', p ? problems[p] : 'bien');
