-- Frecuencia de ingreso semanal y catorcenal (cada 14 días).
-- Se cuentan desde una fecha de pago: cada periodo empieza ese día y dura 7 o 14 días.
alter type public.period_type add value if not exists 'semanal';
alter type public.period_type add value if not exists 'catorcenal';

alter table public.profiles
  add column if not exists period_anchor date;

comment on column public.profiles.period_anchor is
  'Semanal y catorcenal: una fecha de pago. Los periodos empiezan ahí cada 7 o 14 días.';
