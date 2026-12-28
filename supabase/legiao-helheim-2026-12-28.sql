-- Legião Helheim para todos os membros do clã -VENDETTA- (2026-12-28)
-- Kam: "todos no clã são da legião Helheim".
-- Backup do estado anterior dos membros antes da atribuição em massa.
create table if not exists public.gw_backup_members_before_helheim_20261228 as
  select * from public.gw_members;

insert into public.gw_legions (name, commander, objective, color, notes)
select 'Helheim', '', 'Legião de todos os membros do clã -VENDETTA-.', '#9b59d0', ''
where not exists (
  select 1 from public.gw_legions where lower(name) = 'helheim'
);

update public.gw_members m
set legion_id = l.id,
    pact = 'Helheim'
from public.gw_legions l
where lower(l.name) = 'helheim';

notify pgrst, 'reload schema';
