-- Imas de geladeira do mural de avisos: imagens decorativas sobre o
-- quadro. Publico e Guerra so veem (view publica / select Guerra);
-- adicionar, arrastar, redimensionar, girar e remover SO o admin
-- castro.kamaroo@gmail.com (RLS is_map_admin, mesma trava dos terrenos).
-- Idempotente. Rodar ANTES de subir o bundle novo para a WEB.
create table if not exists public.gw_notice_magnets (
  id bigint generated always as identity primary key,
  image_data text not null default '',
  x numeric not null default 50 check (x >= 0 and x <= 100),
  y numeric not null default 50 check (y >= 0 and y <= 100),
  size int not null default 120 check (size >= 32 and size <= 360),
  rotation numeric not null default 0,
  created_at timestamptz not null default now()
);
alter table public.gw_notice_magnets enable row level security;
drop policy if exists gw_notice_magnets_select on public.gw_notice_magnets;
create policy gw_notice_magnets_select on public.gw_notice_magnets
  for select using (public.is_guerra());
drop policy if exists gw_notice_magnets_insert on public.gw_notice_magnets;
create policy gw_notice_magnets_insert on public.gw_notice_magnets
  for insert with check (public.is_map_admin());
drop policy if exists gw_notice_magnets_update on public.gw_notice_magnets;
create policy gw_notice_magnets_update on public.gw_notice_magnets
  for update using (public.is_map_admin()) with check (public.is_map_admin());
drop policy if exists gw_notice_magnets_delete on public.gw_notice_magnets;
create policy gw_notice_magnets_delete on public.gw_notice_magnets
  for delete using (public.is_map_admin());
grant select, insert, update, delete on public.gw_notice_magnets to authenticated;
grant usage, select on sequence public.gw_notice_magnets_id_seq to authenticated;
drop view if exists public.gw_public_notice_magnets;
create view public.gw_public_notice_magnets as
  select id, image_data, x, y, size, rotation from public.gw_notice_magnets;
grant select on public.gw_public_notice_magnets to anon, authenticated;
notify pgrst, 'reload schema';
