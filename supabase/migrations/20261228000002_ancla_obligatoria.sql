-- Semanal y catorcenal necesitan la fecha de pago (va aparte: un valor nuevo de enum no se
-- puede usar en la misma transacción en que se agrega).
alter table public.profiles drop constraint if exists profiles_period_anchor_check;
alter table public.profiles add constraint profiles_period_anchor_check
  check (period_type::text not in ('semanal', 'catorcenal') or period_anchor is not null);
