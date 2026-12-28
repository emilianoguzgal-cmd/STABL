import { isValidPosthogKey, isValidSentryDsn, sentryDsnProblem } from '../keyFormat';

const KEY = 'a'.repeat(32);

describe('formato de llaves de analítica y fallas', () => {
  it('acepta el DSN de Sentry (US, EU o sin región)', () => {
    expect(isValidSentryDsn(`https://${KEY}@o123.ingest.us.sentry.io/456`)).toBe(true);
    expect(isValidSentryDsn(`https://${KEY}@o123.ingest.de.sentry.io/456`)).toBe(true);
    expect(isValidSentryDsn(`https://${KEY}@o123.ingest.sentry.io/456`)).toBe(true);
  });

  it('rechaza la URL de OpenTelemetry y otros valores', () => {
    expect(sentryDsnProblem('https://o123.ingest.us.sentry.io/api/456/integration/otlp')).toBe(
      'otlp',
    );
    expect(sentryDsnProblem('https://o123.ingest.us.sentry.io/456')).toBe('sin_llave');
    expect(sentryDsnProblem(`https://${KEY}@o123.ingest.us.sentry.io/api/456/envelope/`)).toBe(
      'formato',
    );
    expect(sentryDsnProblem('')).toBe('vacio');
    expect(sentryDsnProblem(`https://${KEY}@o123.ingest.us.sentry.io/456`)).toBeNull();
  });

  it('llave de proyecto de PostHog', () => {
    expect(isValidPosthogKey('phc_' + 'A1b2'.repeat(10))).toBe(true);
    expect(isValidPosthogKey('phx_' + 'A1b2'.repeat(10))).toBe(false);
    expect(isValidPosthogKey('phc_corta')).toBe(false);
  });
});
