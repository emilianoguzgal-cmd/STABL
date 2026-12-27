/**
 * Códigos de 6 números por correo contra Supabase local (npm run test:integration):
 * - Confirmar la cuenta: el correo trae el código (sin links), el código mal no sirve,
 *   el correcto confirma la cuenta y abre la sesión.
 * - Recuperar la contraseña: el código cambia la contraseña y el anterior deja de servir.
 * Los correos se leen de Mailpit (el buzón de prueba de Supabase local).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';

import { OTP_LENGTH } from '../otp';

const RUN = process.env.STABL_INTEGRATION === '1';
const d = RUN ? describe : describe.skip;
const URL = 'http://127.0.0.1:54321';
const MAILPIT = 'http://127.0.0.1:54324';

function localKey(): string {
  try {
    const text = readFileSync(join(__dirname, '../../../../.env'), 'utf8');
    for (const line of text.split('\n')) {
      if (line.startsWith('SUPABASE_LOCAL_ANON_KEY=')) return line.split('=')[1]?.trim() ?? '';
    }
  } catch {
    // sin .env
  }
  return '';
}

const newClient = (): SupabaseClient =>
  createClient(URL, localKey(), { auth: { persistSession: false, autoRefreshToken: false } });

function sql(query: string): string {
  return execFileSync(
    'docker',
    ['exec', '-i', 'supabase_db_stabl', 'psql', '-U', 'postgres', '-tA', '-c', query],
    { encoding: 'utf8' },
  ).trim();
}

interface Mail {
  subject: string;
  html: string;
}

/** Espera el correo más nuevo para esa dirección (Mailpit). */
async function latestMail(to: string, after: number): Promise<Mail> {
  for (let i = 0; i < 40; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
    const list = (await res.json()) as { messages: { ID: string; Created: string }[] };
    const msg = list.messages.find((m) => new Date(m.Created).getTime() >= after - 2000);
    if (msg) {
      const full = (await (await fetch(`${MAILPIT}/api/v1/message/${msg.ID}`)).json()) as {
        Subject: string;
        HTML: string;
      };
      return { subject: full.Subject, html: full.HTML };
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('no llegó el correo');
}

function codeIn(html: string): string {
  const m = html.match(new RegExp(`>\\s*(\\d{${OTP_LENGTH}})\\s*<`));
  if (!m) throw new Error('el correo no trae código');
  return m[1]!;
}

const wrong = (code: string) =>
  String((Number(code) + 1) % 10 ** OTP_LENGTH).padStart(OTP_LENGTH, '0');

const stamp = Date.now();
const PASS = 'clave-segura-123';

d('códigos por correo', () => {
  it('confirma la cuenta con el código de 6 números', async () => {
    const email = `confirma-${stamp}@stabl.test`;
    const c = newClient();
    const { data, error } = await c.auth.signUp({ email, password: PASS });
    expect(error).toBeNull();
    const id = data.user!.id;
    await c.auth.signOut();
    // En local la confirmación está apagada (para las demás pruebas): la dejamos pendiente
    sql(`update auth.users set email_confirmed_at = null where id = '${id}'`);

    const login = await c.auth.signInWithPassword({ email, password: PASS });
    expect(login.error?.message).toMatch(/email not confirmed/i);

    const t0 = Date.now();
    const resend = await c.auth.resend({ type: 'signup', email });
    expect(resend.error).toBeNull();
    const mail = await latestMail(email, t0);
    expect(mail.subject).toBe('Tu código de STABL');
    expect(mail.html).toContain('Tu código de STABL es:');
    expect(mail.html).not.toMatch(/href=|localhost|127\.0\.0\.1/);
    const code = codeIn(mail.html);
    expect(code).toHaveLength(6);

    const bad = await c.auth.verifyOtp({ email, token: wrong(code), type: 'signup' });
    expect(bad.error?.message).toMatch(/expired|invalid/i);
    expect(sql(`select email_confirmed_at is null from auth.users where id = '${id}'`)).toBe('t');

    const ok = await c.auth.verifyOtp({ email, token: code, type: 'signup' });
    expect(ok.error).toBeNull();
    expect(ok.data.session?.user.id).toBe(id);
    expect(sql(`select email_confirmed_at is not null from auth.users where id = '${id}'`)).toBe(
      't',
    );

    // Un solo uso
    await c.auth.signOut();
    const again = await c.auth.verifyOtp({ email, token: code, type: 'signup' });
    expect(again.error).not.toBeNull();
  });

  it('el código vence', async () => {
    const email = `vence-${stamp}@stabl.test`;
    const c = newClient();
    const { data } = await c.auth.signUp({ email, password: PASS });
    await c.auth.signOut();
    sql(`update auth.users set email_confirmed_at = null where id = '${data.user!.id}'`);
    const t0 = Date.now();
    await c.auth.resend({ type: 'signup', email });
    const code = codeIn((await latestMail(email, t0)).html);
    // Como si se hubiera mandado hace 2 horas (vence en 1)
    sql(
      `update auth.users set confirmation_sent_at = now() - interval '2 hours' where id = '${data.user!.id}'`,
    );
    const res = await c.auth.verifyOtp({ email, token: code, type: 'signup' });
    expect(res.error?.message).toMatch(/expired|invalid/i);
  });

  it('recupera la contraseña con el código', async () => {
    const email = `recupera-${stamp}@stabl.test`;
    const c = newClient();
    await c.auth.signUp({ email, password: PASS });
    await c.auth.signOut();

    const t0 = Date.now();
    expect((await c.auth.resetPasswordForEmail(email)).error).toBeNull();
    const mail = await latestMail(email, t0);
    expect(mail.html).toContain('Tu código de STABL es:');
    expect(mail.html).not.toMatch(/href=|localhost|127\.0\.0\.1/);
    const code = codeIn(mail.html);
    expect(code).toHaveLength(6);

    const bad = await c.auth.verifyOtp({ email, token: wrong(code), type: 'recovery' });
    expect(bad.error).not.toBeNull();

    const ok = await c.auth.verifyOtp({ email, token: code, type: 'recovery' });
    expect(ok.error).toBeNull();
    expect((await c.auth.updateUser({ password: 'otra-clave-456' })).error).toBeNull();
    await c.auth.signOut();

    expect((await c.auth.signInWithPassword({ email, password: PASS })).error).not.toBeNull();
    expect(
      (await c.auth.signInWithPassword({ email, password: 'otra-clave-456' })).error,
    ).toBeNull();
  });
});
