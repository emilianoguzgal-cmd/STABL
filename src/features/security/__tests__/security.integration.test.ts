/**
 * Seguridad contra Supabase local (npm run test:integration). Demuestra que:
 * - Nadie lee, crea, edita ni borra datos de otra persona (todas las tablas).
 * - Finanzas compartidas: solo miembros; nadie cambia grupo, autor ni creador.
 * - Invitaciones: un uso, caducan, ~50 bits al azar y límite de intentos (con registro).
 * - Borrar cuenta borra solo la propia. Registro de actividad: solo lo propio y sin escribir.
 * - Verificación en dos pasos: con factor activo, una sesión sin código (aal1) no ve nada.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { execFileSync } from 'child_process';
import { createHmac } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';

import type { Database } from '@/lib/supabase/database.types';

const RUN = process.env.STABL_INTEGRATION === '1';
const d = RUN ? describe : describe.skip;
const URL = 'http://127.0.0.1:54321';
type DB = SupabaseClient<Database>;
/** Sin tipos de tabla: para recorrer todas las tablas con el mismo código */
const raw = (x: DB) => x as unknown as SupabaseClient;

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

const newClient = (): DB =>
  createClient<Database>(URL, localKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

/** SQL como administrador en la base local (solo para preparar casos: vencer, contar). */
function sql(query: string): string {
  return execFileSync(
    'docker',
    ['exec', '-i', 'supabase_db_stabl', 'psql', '-U', 'postgres', '-tA', '-c', query],
    { encoding: 'utf8' },
  ).trim();
}

/** Código TOTP (RFC 6238) para la clave base32 que da Supabase. */
function totp(secret: string, at = Date.now()): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const ch of secret.replace(/=+$/, '').toUpperCase()) {
    bits += alphabet.indexOf(ch).toString(2).padStart(5, '0');
  }
  const bytes = Buffer.alloc(Math.floor(bits.length / 8));
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const h = createHmac('sha1', bytes).update(counter).digest();
  const off = h[h.length - 1]! & 0xf;
  const num = (h.readUInt32BE(off) & 0x7fffffff) % 1_000_000;
  return String(num).padStart(6, '0');
}

const stamp = Date.now();
const PASS = 'clave-segura-123';

async function signUp(c: DB, name: string): Promise<string> {
  const { data, error } = await c.auth.signUp({
    email: `${name}-${stamp}@stabl.test`,
    password: PASS,
  });
  if (error || !data.user) throw new Error(error?.message ?? 'sin usuario');
  return data.user.id;
}

/** Tablas con dueño (user_id) y cómo crear una fila válida para la persona. */
type OwnTable =
  | 'categories'
  | 'expense_groups'
  | 'expense_templates'
  | 'periods'
  | 'transactions'
  | 'goals'
  | 'goal_movements'
  | 'credit_cards'
  | 'annual_expenses'
  | 'annual_set_asides'
  | 'loans'
  | 'loan_payments';

d('seguridad (Supabase local)', () => {
  const a = newClient();
  const b = newClient();
  const c = newClient();
  let aId = '';
  let bId = '';
  let cId = '';
  const rows: Partial<Record<OwnTable | 'profiles', Record<string, unknown>>> = {};

  beforeAll(async () => {
    aId = await signUp(a, 'ana-seg');
    bId = await signUp(b, 'beto-seg');
    cId = await signUp(c, 'caro-seg');

    // Ana llena una fila en cada tabla
    const ins = async <T extends OwnTable>(t: T, v: Record<string, unknown>) => {
      const res = await a
        .from(t)
        .insert({ user_id: aId, ...v } as never)
        .select()
        .single();
      if (res.error) throw new Error(`${t}: ${res.error.message}`);
      rows[t] = res.data as unknown as Record<string, unknown>;
      return res.data as unknown as { id: string };
    };
    const period = await ins('periods', { start_date: '2026-12-01', end_date: '2026-12-31' });
    const pid = period.id;
    await ins('categories', { name: 'Prueba seguridad' });
    await ins('expense_groups', { name: 'Casa' });
    await ins('expense_templates', { name: 'Renta', amount: 800000, kind: 'variable' });
    await ins('transactions', { period_id: pid, date: '2026-12-05', amount: 12345, type: 'gasto' });
    const goal = await ins('goals', { name: 'Viaje', target_amount: 1000000 });
    await ins('goal_movements', { goal_id: goal.id, period_id: pid, amount: 5000 });
    await ins('credit_cards', { name: 'Tarjeta', cut_day: 5, due_day: 25 });
    const annual = await ins('annual_expenses', {
      name: 'Seguro',
      amount: 600000,
      due_date: '2027-06-01',
    });
    await ins('annual_set_asides', { annual_expense_id: annual.id, period_id: pid, amount: 5000 });
    const loan = await ins('loans', {
      direction: 'le_preste',
      person: 'Luis',
      amount: 100000,
      date: '2026-12-02',
      period_id: pid,
    });
    await ins('loan_payments', {
      loan_id: loan.id,
      period_id: pid,
      amount: 20000,
      date: '2026-12-10',
    });
    rows.profiles = (await a.from('profiles').select('*').single()).data as Record<string, unknown>;
  });

  afterAll(async () => {
    await a.rpc('delete_my_account');
    await b.rpc('delete_my_account');
  });

  const ownTables: (OwnTable | 'profiles')[] = [
    'profiles',
    'categories',
    'expense_groups',
    'expense_templates',
    'periods',
    'transactions',
    'goals',
    'goal_movements',
    'credit_cards',
    'annual_expenses',
    'annual_set_asides',
    'loans',
    'loan_payments',
  ];

  it.each(ownTables)('%s: otra persona no lee, crea, edita ni borra', async (t) => {
    const row = rows[t]!;
    const key = t === 'profiles' ? 'user_id' : 'id';
    const keyVal = row[key] as string;
    // Leer: Beto no ve nada de Ana
    const read = await raw(b).from(t).select('*').eq('user_id', aId);
    expect(read.error).toBeNull();
    expect(read.data).toEqual([]);
    // Crear a nombre de Ana: RLS lo rechaza
    const copy: Record<string, unknown> = { ...row };
    delete copy.id;
    delete copy.created_at;
    delete copy.updated_at;
    const created = await raw(b)
      .from(t)
      .insert(copy as never);
    expect(created.error).not.toBeNull();
    // Editar y borrar: no toca nada
    const upd = await raw(b)
      .from(t)
      .update({ user_id: bId } as never)
      .eq(key, keyVal)
      .select();
    expect(upd.data ?? []).toEqual([]);
    const del = await raw(b).from(t).delete().eq(key, keyVal).select();
    expect(del.data ?? []).toEqual([]);
    // Ana sigue teniendo su fila intacta
    const still = await raw(a).from(t).select('*').eq(key, keyVal).single();
    expect(still.data?.user_id).toBe(aId);
  });

  it('préstamos: Beto no puede abonar al préstamo de Ana desde su cuenta', async () => {
    const period = await b
      .from('periods')
      .insert({ user_id: bId, start_date: '2026-12-01', end_date: '2026-12-31' })
      .select()
      .single();
    const res = await b.from('loan_payments').insert({
      user_id: bId,
      loan_id: rows.loans!.id as string,
      period_id: period.data!.id,
      amount: 100,
      date: '2026-12-11',
    });
    expect(res.error).not.toBeNull();
  });

  it('sin sesión (anon) no se lee nada ni se llaman funciones', async () => {
    const anon = newClient();
    expect((await anon.from('transactions').select('*')).data ?? []).toEqual([]);
    expect((await anon.from('exchange_rates').select('*')).data ?? []).toEqual([]);
    expect((await anon.rpc('delete_my_account')).error).not.toBeNull();
    expect(
      (await anon.rpc('join_shared_group', { p_code: 'ABCDE2345K', p_display_name: 'x' })).error,
    ).not.toBeNull();
  });

  it('funciones internas: la app no puede llamarlas', async () => {
    expect(
      (await a.rpc('edge_rate_limit', { p_bucket: 'x', p_max: 1, p_window_seconds: 60 })).error,
    ).not.toBeNull();
    expect((await a.rpc('verify_cron_secret', { p_secret: 'x'.repeat(64) })).error).not.toBeNull();
    // Los tipos de cambio solo los escribe la Edge Function
    const fx = await a
      .from('exchange_rates')
      .insert({ currency: 'USD', date: '2020-01-01', rate_micro: 1 });
    expect(fx.error).not.toBeNull();
  });

  // ——— Finanzas compartidas ———
  let groupId = '';
  let expenseId = '';

  it('compartidas: solo miembros ven y escriben; nadie cambia grupo, autor ni creador', async () => {
    const g = await a.rpc('create_shared_group', { p_name: 'Depa', p_display_name: 'Ana' });
    expect(g.error).toBeNull();
    groupId = (g.data as { id: string }).id;
    const inv = await a.rpc('create_shared_invite', { p_group: groupId });
    const code = inv.data![0]!.code;
    const joined = await b.rpc('join_shared_group', { p_code: code, p_display_name: 'Beto' });
    expect(joined.data).toEqual({ group_id: groupId });

    const exp = await a
      .from('shared_expenses')
      .insert({
        group_id: groupId,
        paid_by: aId,
        amount: 1000,
        description: 'Súper',
        date: '2026-12-20',
        split_type: 'igual',
        shares: [
          { user_id: aId, amount: 500 },
          { user_id: bId, amount: 500 },
        ],
      })
      .select()
      .single();
    expect(exp.error).toBeNull();
    expenseId = exp.data!.id;

    // Caro (no miembro) no ve nada
    for (const t of [
      'shared_groups',
      'shared_members',
      'shared_expenses',
      'shared_settlements',
      'shared_invites',
    ] as const) {
      expect((await c.from(t).select('*')).data).toEqual([]);
    }
    // Ni escribe, ni se mete sola, ni invita
    const cExp = await c.from('shared_expenses').insert({
      group_id: groupId,
      paid_by: cId,
      amount: 100,
      description: 'X',
      date: '2026-12-20',
      split_type: 'igual',
      shares: [{ user_id: cId, amount: 100 }],
    });
    expect(cExp.error).not.toBeNull();
    const cSet = await c.from('shared_settlements').insert({
      group_id: groupId,
      from_user: aId,
      to_user: bId,
      amount: 100,
      date: '2026-12-20',
    });
    expect(cSet.error).not.toBeNull();
    const cMember = await c
      .from('shared_members')
      .insert({ group_id: groupId, user_id: cId, display_name: 'Caro' });
    expect(cMember.error).not.toBeNull();
    expect((await c.rpc('create_shared_invite', { p_group: groupId })).error).not.toBeNull();
    expect(
      (await c.from('shared_expenses').update({ amount: 1 }).eq('id', expenseId).select()).data,
    ).toEqual([]);
    expect((await c.from('shared_expenses').delete().eq('id', expenseId).select()).data).toEqual(
      [],
    );
    // Beto no puede sacar a Ana del grupo
    expect(
      (await b.from('shared_members').delete().eq('user_id', aId).select()).data ?? [],
    ).toEqual([]);

    // Beto (miembro) no puede cambiar el autor ni mover el gasto a otro grupo
    const owner = await b.from('shared_expenses').update({ created_by: bId }).eq('id', expenseId);
    expect(owner.error).not.toBeNull();
    // Ni el creador del grupo (solo nombre y archivado)
    const creator = await b
      .from('shared_groups')
      .update({ created_by: bId } as never)
      .eq('id', groupId);
    expect(creator.error).not.toBeNull();
    const rename = await b.from('shared_groups').update({ name: 'Depa 2' }).eq('id', groupId);
    expect(rename.error).toBeNull();
  });

  // ——— Invitaciones ———

  it('invitaciones: 10 caracteres al azar, un solo uso', async () => {
    const codes = new Set<string>();
    for (let i = 0; i < 5; i++) {
      const r = await a.rpc('create_shared_invite', { p_group: groupId });
      const row = r.data![0]!;
      expect(row.code).toMatch(/^[A-HJ-NP-Z2-9]{10}$/);
      const days = (new Date(row.expires_at).getTime() - Date.now()) / 86_400_000;
      expect(days).toBeGreaterThan(6.9);
      expect(days).toBeLessThanOrEqual(7);
      codes.add(row.code);
    }
    expect(codes.size).toBe(5);
    // En la base solo está el hash, nunca el código
    const stored = sql(
      `select count(*) from public.shared_invites where code_hash in (${[...codes]
        .map((x) => `'${x}'`)
        .join(',')})`,
    );
    expect(stored).toBe('0');

    const [first] = [...codes];
    const used = await c.rpc('join_shared_group', { p_code: first!, p_display_name: 'Caro' });
    expect(used.data).toEqual({ group_id: groupId });
    // Caro sale; el mismo código ya no sirve para volver ni para nadie más
    await c.from('shared_members').delete().eq('group_id', groupId).eq('user_id', cId);
    const again = await c.rpc('join_shared_group', { p_code: first!, p_display_name: 'Caro' });
    expect(again.data).toEqual({ error: 'codigo' });
  });

  it('invitaciones: caducan', async () => {
    const r = await a.rpc('create_shared_invite', { p_group: groupId });
    const code = r.data![0]!.code;
    sql(
      `update public.shared_invites set expires_at = now() - interval '1 minute' where created_at = (select max(created_at) from public.shared_invites)`,
    );
    const res = await c.rpc('join_shared_group', { p_code: code, p_display_name: 'Caro' });
    expect(res.data).toEqual({ error: 'codigo' });
  });

  it('invitaciones: no se pueden adivinar (límite de intentos y registro)', async () => {
    sql(`delete from private.rate_limits where bucket like 'unirse:%'`);
    const good = (await a.rpc('create_shared_invite', { p_group: groupId })).data![0]!.code;
    // Ya contó 1 intento arriba (venció) → borramos para medir exacto
    for (let i = 0; i < 10; i++) {
      const r = await c.rpc('join_shared_group', {
        p_code: `ZZZZZ${String(i).padStart(5, '2')}`.slice(0, 10),
        p_display_name: 'Caro',
      });
      expect(r.data).toEqual({ error: 'codigo' });
    }
    // El 11º se bloquea aunque el código sea bueno
    const blocked = await c.rpc('join_shared_group', { p_code: good, p_display_name: 'Caro' });
    expect(blocked.data).toEqual({ error: 'limite' });
    const ev = await c
      .from('security_events')
      .select('event, detail')
      .eq('event', 'limite_excedido');
    expect(ev.data).toEqual([{ event: 'limite_excedido', detail: 'unirse' }]);
    // La IP no se guarda en claro
    expect(sql(`select count(*) from private.rate_limits where bucket ~ '\\d+\\.\\d+\\.'`)).toBe(
      '0',
    );
    sql(`delete from private.rate_limits where bucket like 'unirse:%'`);
  });

  // ——— Registro de actividad ———

  it('registro de actividad: inicio de sesión, solo lo propio, sin escribir a mano', async () => {
    const mine = await a.from('security_events').select('event, user_id');
    expect(mine.data?.some((e) => e.event === 'inicio_sesion')).toBe(true);
    expect(mine.data?.every((e) => e.user_id === aId)).toBe(true);
    const forge = await a
      .from('security_events')
      .insert({ user_id: aId, event: 'inicio_sesion' } as never);
    expect(forge.error).not.toBeNull();
    const id = (await a.from('security_events').select('id').limit(1).single()).data!.id;
    expect((await a.from('security_events').delete().eq('id', id).select()).data ?? []).toEqual([]);
    // Solo eventos permitidos desde la app
    expect((await a.rpc('log_security_event', { p_event: 'cuenta_borrada' })).error).not.toBeNull();
    expect((await a.rpc('log_security_event', { p_event: 'pin_bloqueo' })).error).toBeNull();
  });

  it('registro de actividad: cambio de contraseña', async () => {
    const r = await b.auth.updateUser({ password: `${PASS}-nueva` });
    expect(r.error).toBeNull();
    const ev = await b.from('security_events').select('event').eq('event', 'cambio_contrasena');
    expect(ev.data).toHaveLength(1);
  });

  // ——— Dos pasos ———

  it('dos pasos: con factor activo, sin código no se ve ni se escribe nada', async () => {
    const enroll = await a.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'STABL' });
    expect(enroll.error).toBeNull();
    const factorId = enroll.data!.id;
    const secret = enroll.data!.totp.secret;
    const ok = await a.auth.mfa.challengeAndVerify({ factorId, code: totp(secret) });
    expect(ok.error).toBeNull();
    // Con aal2 Ana sigue viendo lo suyo
    expect((await a.from('transactions').select('id')).data).toHaveLength(1);

    // Alguien con la contraseña de Ana (sin el código) no ve nada
    const thief = newClient();
    const login = await thief.auth.signInWithPassword({
      email: `ana-seg-${stamp}@stabl.test`,
      password: PASS,
    });
    expect(login.error).toBeNull();
    const level = await thief.auth.mfa.getAuthenticatorAssuranceLevel();
    expect(level.data).toMatchObject({ currentLevel: 'aal1', nextLevel: 'aal2' });
    expect((await thief.from('transactions').select('id')).data).toEqual([]);
    expect((await thief.from('profiles').select('*')).data).toEqual([]);
    const write = await thief.from('goals').insert({
      user_id: aId,
      name: 'X',
      target_amount: 100,
    });
    expect(write.error).not.toBeNull();
    expect((await thief.rpc('delete_my_account')).error).not.toBeNull();
    expect((await thief.rpc('create_shared_invite', { p_group: groupId })).error).not.toBeNull();

    // Con el código sí
    const ch = await thief.auth.mfa.challengeAndVerify({ factorId, code: totp(secret) });
    expect(ch.error).toBeNull();
    expect((await thief.from('transactions').select('id')).data).toHaveLength(1);

    const ev = await a.from('security_events').select('event').eq('event', '2fa_activada');
    expect(ev.data).toHaveLength(1);

    // Quitarla (requiere aal2) deja registro
    expect((await a.auth.mfa.unenroll({ factorId })).error).toBeNull();
    const off = await a.from('security_events').select('event').eq('event', '2fa_desactivada');
    expect(off.data).toHaveLength(1);
  });

  // ——— Cerrar sesión en todos lados ———

  it('cerrar sesión en todos los dispositivos revoca las demás sesiones', async () => {
    const phone2 = newClient();
    await phone2.auth.signInWithPassword({
      email: `beto-seg-${stamp}@stabl.test`,
      password: `${PASS}-nueva`,
    });
    const before = await phone2.auth.refreshSession();
    expect(before.error).toBeNull();
    expect((await b.auth.signOut({ scope: 'global' })).error).toBeNull();
    const after = await phone2.auth.refreshSession();
    expect(after.error).not.toBeNull();
    // Beto vuelve a entrar para la limpieza final
    await b.auth.signInWithPassword({
      email: `beto-seg-${stamp}@stabl.test`,
      password: `${PASS}-nueva`,
    });
  });

  // ——— Borrar cuenta ———

  it('borrar cuenta borra solo la propia', async () => {
    const res = await c.rpc('delete_my_account');
    expect(res.error).toBeNull();
    expect(sql(`select count(*) from auth.users where id = '${cId}'`)).toBe('0');
    expect(sql(`select count(*) from auth.users where id in ('${aId}', '${bId}')`)).toBe('2');
    expect(
      sql(
        `select count(*) from public.security_events where user_id = '${cId}' and event = 'cuenta_borrada'`,
      ),
    ).toBe('1');
    // Los datos de Ana siguen ahí
    expect((await a.from('transactions').select('id')).data).toHaveLength(1);
  });
});
