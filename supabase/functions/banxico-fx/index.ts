// Edge Function diaria: trae el tipo de cambio FIX (dólar) y el del euro de la API SIE de Banxico
// y lo guarda en public.exchange_rates. El token va en los secretos de Supabase (BANXICO_TOKEN).
// Solo la llama el trabajo diario de la base (pg_cron) con el encabezado x-cron-secret, que se
// compara en la base con el secreto de Vault 'banxico_cron_secret'. Ver docs/SEGURIDAD.md.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { parseBanxicoSeries } from '../_shared/banxico.ts';
import {
  checkRequest,
  clientIp,
  rateLimitKeys,
  tooMany,
  unauthorized,
  type GuardError,
} from '../_shared/guard.ts';

const SIE_URL =
  'https://www.banxico.org.mx/SieAPIRest/service/v1/series/SF43718,SF46410/datos/oportuno';

const fail = (e: GuardError) => Response.json({ ok: false, error: e.error }, { status: e.status });

Deno.serve(async (req) => {
  const bad = checkRequest(req);
  if (bad) return fail(bad);

  const admin = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    { auth: { persistSession: false } },
  );

  // Límite por IP antes de cualquier otra cosa (si se pasa, la base lo registra)
  for (const key of await rateLimitKeys('banxico-fx', clientIp(req.headers), null)) {
    const { data: allowed, error } = await admin.rpc('edge_rate_limit', {
      p_bucket: key,
      p_max: 10,
      p_window_seconds: 3600,
    });
    if (error) return fail({ status: 500, error: 'No se pudo revisar el límite' });
    if (allowed !== true) return fail(tooMany);
  }

  // Quién llama: solo el cron con el secreto de Vault
  const secret = req.headers.get('x-cron-secret') ?? '';
  const { data: valid } = await admin.rpc('verify_cron_secret', { p_secret: secret });
  if (valid !== true) return fail(unauthorized);

  const token = Deno.env.get('BANXICO_TOKEN');
  if (!token) return fail({ status: 500, error: 'Falta el secreto BANXICO_TOKEN' });
  const res = await fetch(SIE_URL, { headers: { 'Bmx-Token': token, Accept: 'application/json' } });
  if (!res.ok) return fail({ status: 502, error: `Banxico respondió ${res.status}` });
  const rates = parseBanxicoSeries(await res.json());
  if (rates.length === 0) return fail({ status: 502, error: 'Banxico no trajo datos' });

  const { error } = await admin.from('exchange_rates').upsert(
    rates.map((r) => ({
      currency: r.currency,
      date: r.date,
      rate_micro: r.rateMicro,
      source: 'banxico',
    })),
    { onConflict: 'currency,date' },
  );
  if (error) return fail({ status: 500, error: 'No se pudo guardar' });
  return Response.json({
    ok: true,
    rates: rates.map((r) => ({ currency: r.currency, date: r.date })),
  });
});
