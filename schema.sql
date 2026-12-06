-- Rode no Supabase: SQL Editor > New query > cole tudo > Run
create table if not exists public.orders (
  ref            text primary key,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  status         text not null default 'aguardando'
                 check (status in ('aguardando','pendente','aprovado','recusado','cancelado','reembolsado','divergente')),
  customer       jsonb not null,
  address        jsonb not null,
  items          jsonb not null,
  subtotal_cents integer not null check (subtotal_cents > 0),
  shipping_cents integer not null default 0,
  total_cents    integer not null check (total_cents > 0),
  preference_id  text,
  payment_id     text,
  payment_type   text,
  mp_status      text
);
create index if not exists orders_status_idx on public.orders (status, created_at desc);
-- Segurança: com RLS ligado e sem políticas, ninguém lê ou grava pelo navegador.
-- Só o servidor (chave secreta) acessa a tabela.
alter table public.orders enable row level security;
