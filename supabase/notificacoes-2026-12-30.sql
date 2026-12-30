-- Notificações programadas (30/12/2026): antecedência escolhida no
-- criador do aviso e da batalha — 15, 30 ou 60 min antes.
-- Idempotente. Aplicar ANTES de subir o bundle novo: sem a coluna,
-- salvar aviso/batalha com o campo novo falha no PostgREST.

alter table public.gw_notices
  add column if not exists notify_lead_minutes int not null default 15
  check (notify_lead_minutes in (15, 30, 60));

alter table public.gw_battles
  add column if not exists notify_lead_minutes int not null default 15
  check (notify_lead_minutes in (15, 30, 60));

-- A view pública do mural precisa expor a antecedência pro público
-- agendar o lembrete (só avisos publicados, como já era).
drop view if exists public.gw_public_notices;
create view public.gw_public_notices as
  select id, title, body_html, image_data, icon, event_at,
         notify_lead_minutes, author_name, pinned, published,
         created_at, updated_at
  from public.gw_notices
  where published = 1;

grant select on public.gw_public_notices to anon, authenticated;

-- Preparação Web Push (site fechado): inscrições dos aparelhos.
-- Ainda NÃO é usada pelo site sem VAPID/servidor de envio
-- (ver NOTIFICACOES.md). RLS: ninguém lê pelo cliente; só o
-- servidor (service role / Edge Function) lê e envia.
create table if not exists public.gw_push_subscriptions (
  id bigint generated always as identity primary key,
  endpoint text not null unique,
  subscription jsonb not null,
  user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.gw_push_subscriptions enable row level security;

drop policy if exists gw_push_subscriptions_insert on public.gw_push_subscriptions;
create policy gw_push_subscriptions_insert
  on public.gw_push_subscriptions for insert
  to anon, authenticated with check (true);

drop policy if exists gw_push_subscriptions_update on public.gw_push_subscriptions;
create policy gw_push_subscriptions_update
  on public.gw_push_subscriptions for update
  to anon, authenticated using (true) with check (true);

notify pgrst, 'reload schema';
