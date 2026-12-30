-- Avisos da equipe (blog na Home/Hoje) — Central de Guerras
-- Público lê só publicados pela view; cargo Guerra cria/edita/exclui.
-- Idempotente: pode rodar de novo sem apagar avisos.
create table if not exists public.gw_notices (
  id bigint generated always as identity primary key,
  title text not null,
  body_html text not null default '',
  image_data text not null default '',
  author_name text not null default '',
  pinned int not null default 0 check (pinned in (0,1)),
  published int not null default 1 check (published in (0,1)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create or replace function public.touch_gw_notice() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists gw_notices_touch on public.gw_notices;
create trigger gw_notices_touch before update on public.gw_notices
  for each row execute function public.touch_gw_notice();
alter table public.gw_notices enable row level security;
drop policy if exists gw_notices_guerra_all on public.gw_notices;
create policy gw_notices_guerra_all on public.gw_notices
  for all using (public.is_guerra()) with check (public.is_guerra());
grant select, insert, update, delete on public.gw_notices to authenticated;
grant usage, select on sequence public.gw_notices_id_seq to authenticated;
drop view if exists public.gw_public_notices;
create view public.gw_public_notices as
  select id, title, body_html, image_data, author_name, pinned, published, created_at, updated_at
  from public.gw_notices where published = 1;
grant select on public.gw_public_notices to anon, authenticated;
notify pgrst, 'reload schema';

-- Mural de avisos (icone + guia editavel): ver mural-avisos-2026-12-30.sql
-- Mural de avisos: icone do cartaz + guia editavel do mural.
-- Idempotente. Rodar ANTES de subir o bundle novo para a WEB.
alter table public.gw_notices add column if not exists icon text not null default 'corneta'
  check (icon in ('corneta','poring','mao'));
alter table public.gw_settings add column if not exists notices_guide_html text not null default '';
drop view if exists public.gw_public_notices;
create view public.gw_public_notices as
  select id, title, body_html, image_data, icon, author_name, pinned, published, created_at, updated_at
  from public.gw_notices where published = 1;
grant select on public.gw_public_notices to anon, authenticated;
drop view if exists public.gw_public_settings;
create view public.gw_public_settings as
  select guild_name, kingdom, battle_days, battle_start, battle_end, meeting_point, notices_guide_html
  from public.gw_settings where id = 1;
grant select on public.gw_public_settings to anon, authenticated;
notify pgrst, 'reload schema';

-- Cartaz do mural: horario principal do evento (ver cartaz-evento-2026-12-30.sql)
-- Cartaz do mural: horario principal do evento (timestamp relativo
-- no canto do cartaz e no pop-up) + miniatura da capa (sem coluna
-- nova, usa image_data). Idempotente.
-- Rodar ANTES de subir o bundle novo para a WEB.
alter table public.gw_notices add column if not exists event_at timestamptz;
drop view if exists public.gw_public_notices;
create view public.gw_public_notices as
  select id, title, body_html, image_data, icon, event_at, author_name, pinned, published, created_at, updated_at
  from public.gw_notices where published = 1;
grant select on public.gw_public_notices to anon, authenticated;
notify pgrst, 'reload schema';
