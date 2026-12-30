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
