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
