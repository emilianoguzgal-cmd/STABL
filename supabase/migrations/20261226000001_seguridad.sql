-- Seguridad antes de lanzar (docs/SEGURIDAD.md):
-- 1. Límite de peticiones por usuario y por IP (tabla de conteo) con registro cuando se pasa.
-- 2. Registro de actividad sensible (sin montos), protegido con RLS.
-- 3. Verificación en dos pasos (TOTP): si la persona la activó, la base exige sesión aal2.
-- 4. Invitaciones a grupos: caducan en 7 días, se usan una vez y el código no se puede adivinar.
-- 5. Columnas que no se pueden cambiar (creador, grupo) y funciones con permisos mínimos.
-- 6. Funciones SECURITY DEFINER fuera del esquema expuesto (Security Advisor) e índices faltantes.

create schema if not exists private;
revoke all on schema private from public, anon;

-- ---------------------------------------------------------------------------
-- 1. Registro de actividad sensible
-- ---------------------------------------------------------------------------
-- user_id sin llave foránea: el registro de "cuenta borrada" sobrevive al borrado.
-- Nunca se guardan montos, correos, nombres ni IPs.
create table public.security_events (
  id bigint generated always as identity primary key,
  user_id uuid,
  event text not null check (event in (
    'inicio_sesion', 'cambio_contrasena', 'cambio_correo', '2fa_activada', '2fa_desactivada',
    'cuenta_borrada', 'cerrar_sesion_todos', 'pin_bloqueo', 'limite_excedido'
  )),
  detail text check (detail is null or char_length(detail) <= 60),
  created_at timestamptz not null default now()
);
create index security_events_user_idx on public.security_events (user_id, created_at desc);
alter table public.security_events enable row level security;
-- Solo lectura de lo propio. Escribe la base (triggers y funciones), nunca la app directo.
revoke insert, update, delete, truncate on public.security_events from anon, authenticated;
create policy "propio_select" on public.security_events for select to authenticated
  using ((select auth.uid()) = user_id);

create or replace function private.log_event(p_user uuid, p_event text, p_detail text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.security_events (user_id, event, detail) values (p_user, p_event, left(p_detail, 60));
$$;
revoke all on function private.log_event(uuid, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Límite de peticiones (ventana fija). La llave nunca guarda la IP en claro: va con hash.
-- ---------------------------------------------------------------------------
create table private.rate_limits (
  bucket text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (bucket, window_start)
);
revoke all on private.rate_limits from public, anon, authenticated;

-- IP de quien llama a la API (PostgREST pasa los encabezados). Null fuera de una petición.
create or replace function private.request_ip()
returns text
language sql
stable
set search_path = ''
as $$
  select nullif(trim(split_part(
    coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1)), '');
$$;
revoke all on function private.request_ip() from public, anon, authenticated;

create or replace function private.hash_text(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(extensions.digest(p, 'sha256'), 'hex');
$$;
revoke all on function private.hash_text(text) from public, anon, authenticated;

-- true = se permite. Al pasarse por primera vez en la ventana, deja registro.
create or replace function private.rate_limit(
  p_bucket text, p_max int, p_window_seconds int, p_user uuid default null)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_start timestamptz := to_timestamp(
    floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits int;
begin
  insert into private.rate_limits as r (bucket, window_start, hits)
  values (p_bucket, v_start, 1)
  on conflict (bucket, window_start) do update set hits = r.hits + 1
  returning hits into v_hits;
  if v_hits = p_max + 1 then
    perform private.log_event(p_user, 'limite_excedido', split_part(p_bucket, ':', 1));
  end if;
  return v_hits <= p_max;
end;
$$;
revoke all on function private.rate_limit(text, int, int, uuid) from public, anon, authenticated;

-- Límite por usuario y por IP a la vez. Regresa false si se pasa.
-- Ojo: quien llama no debe lanzar error si quiere que el conteo se guarde (un error deshace todo);
-- por eso unirse regresa un resultado en vez de fallar. Si lanza error, el bloqueo igual se mantiene.
create or replace function private.enforce_limit(p_action text, p_user_max int, p_ip_max int, p_window_seconds int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_ip text := private.request_ip();
  v_ok boolean := true;
begin
  if v_uid is not null then
    v_ok := private.rate_limit(p_action || ':u:' || v_uid::text, p_user_max, p_window_seconds, v_uid);
  end if;
  if v_ok and v_ip is not null then
    v_ok := private.rate_limit(p_action || ':ip:' || private.hash_text(v_ip), p_ip_max, p_window_seconds, v_uid);
  end if;
  return v_ok;
end;
$$;
revoke all on function private.enforce_limit(text, int, int, int) from public, anon, authenticated;

-- Para Edge Functions (llave de servicio): límite por llave (usuario o IP con hash).
create or replace function public.edge_rate_limit(p_bucket text, p_max int, p_window_seconds int)
returns boolean
language sql
security definer
set search_path = ''
as $$
  select private.rate_limit('edge:' || left(p_bucket, 120), p_max, p_window_seconds, null);
$$;
revoke all on function public.edge_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.edge_rate_limit(text, int, int) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Verificación en dos pasos: si hay un factor verificado, se exige aal2
-- ---------------------------------------------------------------------------
create or replace function private.mfa_ok()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal') = 'aal2', false)
    or not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = (select auth.uid()) and f.status = 'verified'
    );
$$;
revoke all on function private.mfa_ok() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.mfa_ok() to authenticated;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'categories', 'expense_groups', 'expense_templates', 'periods', 'transactions',
    'goals', 'goal_movements', 'credit_cards', 'annual_expenses', 'annual_set_asides',
    'loans', 'loan_payments', 'shared_groups', 'shared_members', 'shared_expenses',
    'shared_settlements', 'security_events'
  ]
  loop
    execute format(
      'create policy "exige_2fa" on public.%I as restrictive for all to authenticated '
      'using ((select private.mfa_ok())) with check ((select private.mfa_ok()))', t);
  end loop;
end;
$$;

create or replace function private.require_session()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Sin sesión' using errcode = '42501';
  end if;
  if not private.mfa_ok() then
    raise exception 'Falta la verificación en dos pasos' using errcode = '42501';
  end if;
  return v_uid;
end;
$$;
revoke all on function private.require_session() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Registro automático desde Auth
-- ---------------------------------------------------------------------------
create or replace function private.on_auth_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.log_event(new.user_id, 'inicio_sesion', null);
  return new;
end;
$$;
revoke all on function private.on_auth_session() from public, anon, authenticated;
drop trigger if exists stabl_log_session on auth.sessions;
create trigger stabl_log_session after insert on auth.sessions
  for each row execute function private.on_auth_session();

create or replace function private.on_auth_user_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.encrypted_password is distinct from old.encrypted_password and old.encrypted_password is not null
     and old.encrypted_password <> '' then
    perform private.log_event(new.id, 'cambio_contrasena', null);
  end if;
  if new.email is distinct from old.email and old.email is not null then
    perform private.log_event(new.id, 'cambio_correo', null);
  end if;
  return new;
end;
$$;
revoke all on function private.on_auth_user_update() from public, anon, authenticated;
drop trigger if exists stabl_log_user_update on auth.users;
create trigger stabl_log_user_update after update of encrypted_password, email on auth.users
  for each row execute function private.on_auth_user_update();

create or replace function private.on_mfa_factor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.status = 'verified' and old.status is distinct from 'verified' then
    perform private.log_event(new.user_id, '2fa_activada', new.factor_type::text);
  elsif tg_op = 'DELETE' and old.status = 'verified' then
    perform private.log_event(old.user_id, '2fa_desactivada', old.factor_type::text);
  end if;
  return coalesce(new, old);
end;
$$;
revoke all on function private.on_mfa_factor() from public, anon, authenticated;
drop trigger if exists stabl_log_mfa on auth.mfa_factors;
create trigger stabl_log_mfa after update or delete on auth.mfa_factors
  for each row execute function private.on_mfa_factor();

-- Eventos que solo la app conoce (PIN bloqueado, cerrar sesión en todos lados)
create or replace function public.log_security_event(p_event text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  perform private.log_client_event(p_event);
end;
$$;
create or replace function private.log_client_event(p_event text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_session();
begin
  if p_event not in ('cerrar_sesion_todos', 'pin_bloqueo') then
    raise exception 'Evento no válido';
  end if;
  if not private.enforce_limit('log_evento', 20, 60, 3600) then
    return;
  end if;
  perform private.log_event(v_uid, p_event, null);
end;
$$;
revoke all on function private.log_client_event(text) from public, anon;
grant execute on function private.log_client_event(text) to authenticated;
revoke all on function public.log_security_event(text) from public, anon;
grant execute on function public.log_security_event(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Borrar cuenta: solo la propia (auth.uid()), con registro y límite
-- ---------------------------------------------------------------------------
drop function if exists public.delete_my_account();
create or replace function private.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_session();
begin
  if not private.enforce_limit('borrar_cuenta', 5, 20, 3600) then
    raise exception 'Demasiados intentos. Espera unos minutos.' using errcode = 'P0429';
  end if;
  perform private.log_event(v_uid, 'cuenta_borrada', null);
  delete from auth.users where id = v_uid;
end;
$$;
revoke all on function private.delete_my_account() from public, anon;
grant execute on function private.delete_my_account() to authenticated;
create or replace function public.delete_my_account()
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.delete_my_account();
$$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Invitaciones de grupo: un uso, 7 días, código de 10 caracteres (~50 bits) al azar
-- ---------------------------------------------------------------------------
create table public.shared_invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.shared_groups (id) on delete cascade,
  -- Solo el hash del código: ni con acceso a la tabla se puede usar
  code_hash text not null unique,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz,
  used_by uuid references auth.users (id) on delete set null
);
create index shared_invites_group_idx on public.shared_invites (group_id);
create index shared_invites_created_by_idx on public.shared_invites (created_by);
create index shared_invites_used_by_idx on public.shared_invites (used_by);
alter table public.shared_invites enable row level security;
revoke insert, update, delete, truncate on public.shared_invites from anon, authenticated;
-- Los miembros ven cuándo caducan y si ya se usaron (nunca el código)
create policy "miembro_select" on public.shared_invites for select to authenticated
  using (private.is_group_member(group_id));
create policy "exige_2fa" on public.shared_invites as restrictive for all to authenticated
  using ((select private.mfa_ok())) with check ((select private.mfa_ok()));

-- El código viejo del grupo (permanente y reutilizable) deja de existir
alter table public.shared_groups drop column invite_code;

drop function if exists public.create_shared_group(text, text);
create or replace function private.create_shared_group(p_name text, p_display_name text)
returns public.shared_groups
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_session();
  v_group public.shared_groups;
begin
  if not private.enforce_limit('crear_grupo', 10, 30, 3600) then
    raise exception 'Demasiados intentos. Espera unos minutos.' using errcode = 'P0429';
  end if;
  insert into public.shared_groups (name, created_by)
  values (trim(p_name), v_uid)
  returning * into v_group;
  insert into public.shared_members (group_id, user_id, display_name)
  values (v_group.id, v_uid, coalesce(nullif(left(trim(p_display_name), 40), ''), 'Yo'));
  return v_group;
end;
$$;
revoke all on function private.create_shared_group(text, text) from public, anon;
grant execute on function private.create_shared_group(text, text) to authenticated;
create or replace function public.create_shared_group(p_name text, p_display_name text)
returns public.shared_groups
language sql
security invoker
set search_path = ''
as $$
  select * from private.create_shared_group(p_name, p_display_name);
$$;
revoke all on function public.create_shared_group(text, text) from public, anon;
grant execute on function public.create_shared_group(text, text) to authenticated;

create or replace function private.create_shared_invite(p_group uuid)
returns table (code text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := private.require_session();
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_code text;
  v_exp timestamptz;
  i int;
begin
  if not private.enforce_limit('invitar', 20, 60, 3600) then
    raise exception 'Demasiados intentos. Espera unos minutos.' using errcode = 'P0429';
  end if;
  if not exists (
    select 1 from public.shared_members m join public.shared_groups g on g.id = m.group_id
    where m.group_id = p_group and m.user_id = v_uid and not g.is_archived
  ) then
    raise exception 'Grupo no válido' using errcode = '42501';
  end if;
  loop
    -- 32 símbolos y bytes de 0-255: el módulo es exacto (sin sesgo)
    v_bytes := extensions.gen_random_bytes(10);
    v_code := '';
    for i in 0..9 loop
      v_code := v_code || substr(v_chars, 1 + (get_byte(v_bytes, i) % 32), 1);
    end loop;
    exit when not exists (
      select 1 from public.shared_invites s where s.code_hash = private.hash_text(v_code));
  end loop;
  insert into public.shared_invites (group_id, code_hash, created_by)
  values (p_group, private.hash_text(v_code), v_uid)
  returning shared_invites.expires_at into v_exp;
  return query select v_code, v_exp;
end;
$$;
revoke all on function private.create_shared_invite(uuid) from public, anon;
grant execute on function private.create_shared_invite(uuid) to authenticated;
create or replace function public.create_shared_invite(p_group uuid)
returns table (code text, expires_at timestamptz)
language sql
security invoker
set search_path = ''
as $$
  select * from private.create_shared_invite(p_group);
$$;
revoke all on function public.create_shared_invite(uuid) from public, anon;
grant execute on function public.create_shared_invite(uuid) to authenticated;

drop function if exists public.join_shared_group(text, text);
-- Regresa {"group_id": …} o {"error": "codigo" | "limite"}. No lanza error a propósito:
-- así cada intento fallido queda contado (contra adivinar códigos).
create or replace function private.join_shared_group(p_code text, p_display_name text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_session();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_invite public.shared_invites;
begin
  if not private.enforce_limit('unirse', 10, 30, 900) then
    return jsonb_build_object('error', 'limite');
  end if;
  select s.* into v_invite from public.shared_invites s
  join public.shared_groups g on g.id = s.group_id
  where s.code_hash = private.hash_text(v_code)
    and s.used_at is null and s.expires_at > now() and not g.is_archived
  for update of s;
  if v_invite.id is null then
    return jsonb_build_object('error', 'codigo');
  end if;
  if exists (select 1 from public.shared_members m where m.group_id = v_invite.group_id and m.user_id = v_uid) then
    -- Ya era miembro: no gasta la invitación
    return jsonb_build_object('group_id', v_invite.group_id);
  end if;
  update public.shared_invites set used_at = now(), used_by = v_uid where id = v_invite.id;
  insert into public.shared_members (group_id, user_id, display_name)
  values (v_invite.group_id, v_uid, coalesce(nullif(left(trim(p_display_name), 40), ''), 'Invitado'));
  return jsonb_build_object('group_id', v_invite.group_id);
end;
$$;
revoke all on function private.join_shared_group(text, text) from public, anon;
grant execute on function private.join_shared_group(text, text) to authenticated;
create or replace function public.join_shared_group(p_code text, p_display_name text)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select private.join_shared_group(p_code, p_display_name);
$$;
revoke all on function public.join_shared_group(text, text) from public, anon;
grant execute on function public.join_shared_group(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Columnas que no se cambian
-- ---------------------------------------------------------------------------
-- Grupos: los miembros solo cambian nombre y archivado (no creador ni fechas)
revoke update on public.shared_groups from anon, authenticated;
grant update (name, is_archived) on public.shared_groups to authenticated;

-- Gastos compartidos: no se cambian de grupo ni de autor
create or replace function public.keep_shared_expense_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.group_id is distinct from old.group_id or new.created_by is distinct from old.created_by then
    raise exception 'No se puede cambiar el grupo ni quién lo creó';
  end if;
  return new;
end;
$$;
revoke all on function public.keep_shared_expense_owner() from public, anon, authenticated;
create trigger shared_expenses_keep_owner before update on public.shared_expenses
  for each row execute function public.keep_shared_expense_owner();

-- Los tipos de cambio solo los escribe la Edge Function (llave de servicio)
revoke insert, update, delete, truncate on public.exchange_rates from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Edge Function banxico-fx: solo la llama el trabajo diario con un secreto de Vault
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'banxico_cron_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'banxico_cron_secret',
      'Secreto que manda el cron a la Edge Function banxico-fx');
  end if;
end;
$$;

create or replace function public.verify_cron_secret(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(length(p_secret) >= 32 and p_secret = (
    select decrypted_secret from vault.decrypted_secrets where name = 'banxico_cron_secret'), false);
$$;
revoke all on function public.verify_cron_secret(text) from public, anon, authenticated;
grant execute on function public.verify_cron_secret(text) to service_role;

create or replace function private.banxico_fx_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_key text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'banxico_cron_key';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'banxico_cron_secret';
  if v_url is null or v_key is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := v_url || '/functions/v1/banxico-fx',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_key,
      'x-cron-secret', v_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
end;
$$;
revoke all on function private.banxico_fx_tick() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Limpieza diaria: conteos de más de 2 días y registro de más de 1 año
-- ---------------------------------------------------------------------------
create or replace function private.security_cleanup()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.rate_limits where window_start < now() - interval '2 days';
  delete from public.security_events where created_at < now() - interval '365 days';
  delete from public.shared_invites where expires_at < now() - interval '30 days';
$$;
revoke all on function private.security_cleanup() from public, anon, authenticated;
select cron.unschedule(jobid) from cron.job where jobname = 'seguridad-limpieza';
select cron.schedule('seguridad-limpieza', '15 9 * * *', 'select private.security_cleanup()');

-- ---------------------------------------------------------------------------
-- 6. Security Advisor
-- ---------------------------------------------------------------------------
-- Función de Supabase para activar RLS automático: nadie de la API debe poder llamarla
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
exception when insufficient_privilege then
  raise notice 'No se pudo quitar el permiso de rls_auto_enable';
end;
$$;

-- Índices de llaves foráneas que faltaban
create index if not exists annual_expenses_category_idx on public.annual_expenses (category_id);
create index if not exists annual_set_asides_period_idx on public.annual_set_asides (period_id);
create index if not exists expense_templates_category_idx on public.expense_templates (category_id);
create index if not exists expense_templates_group_idx on public.expense_templates (group_id);
create index if not exists goal_movements_period_idx on public.goal_movements (period_id);
create index if not exists loan_payments_period_idx on public.loan_payments (period_id);
create index if not exists loans_period_idx on public.loans (period_id);
create index if not exists shared_groups_created_by_idx on public.shared_groups (created_by);
create index if not exists transactions_category_idx on public.transactions (category_id);
create index if not exists transactions_period_idx on public.transactions (period_id);
