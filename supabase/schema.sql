-- ============================================================
-- Central de Guerras SLA — Supabase v2 (fiel ao Space)
-- Cole TUDO no SQL Editor e rode. Pode rodar por cima da v1:
-- nao apaga contas nem perfis; as tabelas antigas da v1 ficam
-- paradas (sem uso) e as novas gw_* assumem. Territorios e
-- faccoes de referencia sao semeados/atualizados sem apagar
-- dono, estado, prioridade nem observacoes ja marcados.
-- Publico le so as views gw_public_* (lista branca da tela Hoje).
-- Cargo guerra/admin le e edita tudo (RLS nas tabelas gw_*).
-- ============================================================
create extension if not exists pgcrypto;

-- Perfis / cargo Guerra (mesma tabela da v1)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  nick text default '',
  role text not null default 'general',
  created_at timestamptz not null default now()
);
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('general','guerra','admin','recusado'));

create or replace function public.is_guerra()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('guerra','admin'));
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Admin geral do site: castro.kamaroo@gmail.com (Kam). Se a conta
-- ja existe, garante admin; cadastro novo com esse e-mail nasce admin.
update public.profiles set role = 'admin' where lower(email) = 'castro.kamaroo@gmail.com';

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, nick, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'nick',''),
    case when lower(new.email) = 'castro.kamaroo@gmail.com' then 'admin' else 'general' end)
  on conflict (id) do nothing;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Ninguem se promove sozinho: mudar cargo exige ja ter Guerra.
-- Excecoes: a propria pessoa voltar de 'recusado' para 'general'
-- (novo pedido) e o SQL Editor (auth.uid() nulo, primeiro admin).
create or replace function public.protect_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Admin geral nao e rebaixado pela tela; ninguem muda o proprio cargo.
  if auth.uid() is not null and new.role is distinct from old.role
     and (lower(old.email) = 'castro.kamaroo@gmail.com' or old.id = auth.uid())
     and not (old.id = auth.uid() and old.role = 'recusado' and new.role = 'general') then
    raise exception 'Cargo protegido: admin geral e o proprio cargo nao mudam aqui.';
  end if;
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_guerra() then
    if not (old.id = auth.uid() and old.role = 'recusado' and new.role = 'general') then
      raise exception 'So quem tem cargo Guerra pode mudar cargos.';
    end if;
  end if;
  return new;
end; $$;
drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role before update on public.profiles
  for each row execute function public.protect_role();

alter table public.profiles enable row level security;
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select using (id = auth.uid() or public.is_guerra());
drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles for insert with check (id = auth.uid() and role = 'general');
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update using (id = auth.uid() or public.is_guerra()) with check (id = auth.uid() or public.is_guerra());
drop policy if exists profiles_delete on public.profiles;
create policy profiles_delete on public.profiles for delete using (
  id <> auth.uid()
  and lower(email) <> 'castro.kamaroo@gmail.com'
  and (public.is_admin() or (public.is_guerra() and role <> 'admin'))
);

-- ===== Tabelas da central (mesmos campos do Space) =====
create table if not exists public.gw_settings (
  id int primary key default 1 check (id = 1),
  guild_name text not null default '-VENDETTA-',
  kingdom text not null default '',
  battle_days text not null default '3,6,0',
  battle_start text not null default '20:00',
  battle_end text not null default '21:00',
  meeting_point text not null default '',
  guide_text text not null default '',
  seeded int not null default 0
);
insert into public.gw_settings (id, guide_text, seeded)
values (1, 'ANTES DA BATALHA
• Confirmar presença de todos e fechar as legiões.
• Definir alvo principal, alvo secundário e plano B.
• Conferir suprimentos e quem distribui.
• Publicar a ordem do dia no grupo.

DURANTE
• Cada legião segue seu comandante e seu objetivo.
• Avisar no canal quando uma cidade cair ou precisar de reforço.
• Não trocar de alvo sem ordem da liderança.

DEPOIS
• Registrar resultado e lições no histórico.
• Atualizar dono/estado das cidades no mapa.', 4)
on conflict (id) do update set seeded = 4;

create table if not exists public.gw_factions (
  id bigint generated always as identity primary key,
  slug text not null unique,
  name text not null, god text not null default '',
  epithet text not null default '', color text not null default '#3ecdf2',
  description text not null default '', notes text not null default '',
  sort int not null default 0
);
create table if not exists public.gw_territories (
  id bigint generated always as identity primary key,
  name text not null, level int, region text not null default '',
  owner text not null default '',
  status text not null default 'desconhecida'
    check (status in ('nossa','aliada','inimiga','neutra','desconhecida')),
  priority int not null default 0,
  x numeric not null default 50, y numeric not null default 50,
  defender text not null default '', notes text not null default '',
  image_data text not null default '', image_size int not null default 96,
  unique (name, region)
);
alter table public.gw_territories add column if not exists image_data text not null default '';
alter table public.gw_territories add column if not exists image_size int not null default 96;
create table if not exists public.gw_legions (
  id bigint generated always as identity primary key,
  name text not null, commander text not null default '',
  objective text not null default '',
  target_territory_id bigint references public.gw_territories(id) on delete set null,
  color text not null default '#c9a227', notes text not null default ''
);
create table if not exists public.gw_members (
  id bigint generated always as identity primary key,
  name text not null, class_name text not null default '', level int,
  pact text not null default '', role text not null default 'Membro',
  legion_id bigint references public.gw_legions(id) on delete set null,
  availability text not null default '', notes text not null default '',
  active int not null default 1
);
create table if not exists public.gw_battles (
  id bigint generated always as identity primary key,
  title text not null, starts_at text not null, ends_at text not null default '',
  target_id bigint references public.gw_territories(id) on delete set null,
  secondary_target_id bigint references public.gw_territories(id) on delete set null,
  meeting_point text not null default '', strategy text not null default '',
  plan_b text not null default '',
  status text not null default 'planejada'
    check (status in ('planejada','andamento','concluida','cancelada')),
  result text not null default '', lessons text not null default ''
);
create table if not exists public.gw_presence (
  id bigint generated always as identity primary key,
  battle_id bigint not null references public.gw_battles(id) on delete cascade,
  member_id bigint not null references public.gw_members(id) on delete cascade,
  status text not null default 'confirmado'
    check (status in ('confirmado','talvez','ausente')),
  function_name text not null default '',
  unique (battle_id, member_id)
);
create table if not exists public.gw_supplies (
  id bigint generated always as identity primary key,
  name text not null, quantity int not null default 0,
  needed int not null default 0, responsible text not null default '',
  status text not null default 'ok' check (status in ('ok','baixo','faltando')),
  destination_territory_id bigint references public.gw_territories(id) on delete set null,
  destination text not null default '', notes text not null default ''
);
create table if not exists public.gw_teams (
  id bigint generated always as identity primary key,
  name text not null, objective text not null default '',
  target_territory_id bigint references public.gw_territories(id) on delete set null,
  color text not null default '#3ecdf2', notes text not null default ''
);
create table if not exists public.gw_team_slots (
  id bigint generated always as identity primary key,
  team_id bigint not null references public.gw_teams(id) on delete cascade,
  member_id bigint references public.gw_members(id) on delete set null,
  class_name text not null default '', function_name text not null default '',
  sort int not null default 0
);
create table if not exists public.gw_diplomacy (
  id bigint generated always as identity primary key,
  name text not null,
  relation text not null default 'neutra'
    check (relation in ('aliada','neutra','hostil','nap')),
  contact text not null default '', notes text not null default ''
);
create table if not exists public.gw_checklist_items (
  id bigint generated always as identity primary key,
  battle_id bigint not null references public.gw_battles(id) on delete cascade,
  text text not null, done int not null default 0, sort int not null default 0
);

-- Itens manuais do mapa (editor Guerra: adicionar/mover/remover,
-- PNG escolhido pelo Kam em data URL, nome, tamanho). Publico le
-- pela view; escrita so Guerra (RLS abaixo).
create table if not exists public.gw_map_items (
  id bigint generated always as identity primary key,
  name text not null default '', faction text not null default '',
  icon text not null default 'territorio',
  x numeric not null default 50, y numeric not null default 50,
  size int not null default 56
);
alter table public.gw_map_items add column if not exists faction text not null default '';
alter table public.gw_map_items add column if not exists icon text not null default 'territorio';
create or replace function public.is_map_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and lower(email) = 'castro.kamaroo@gmail.com');
$$;

-- RLS: tabelas gw_* so para cargo Guerra (leitura e escrita)
do $$
declare t text;
begin
  foreach t in array array['gw_settings','gw_factions','gw_territories','gw_legions',
    'gw_members','gw_battles','gw_presence','gw_supplies','gw_teams',
    'gw_team_slots','gw_diplomacy','gw_checklist_items']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t||'_guerra_all', t);
    execute format('create policy %I on public.%I for all using (public.is_guerra()) with check (public.is_guerra())', t||'_guerra_all', t);
  end loop;
end $$;

-- Terrenos do mapa: Guerra le; so o admin castro.kamaroo@gmail.com
-- adiciona, move, redimensiona ou remove.
alter table public.gw_map_items enable row level security;
drop policy if exists gw_map_items_guerra_all on public.gw_map_items;
drop policy if exists gw_map_items_select on public.gw_map_items;
create policy gw_map_items_select on public.gw_map_items for select using (public.is_guerra());
drop policy if exists gw_map_items_insert on public.gw_map_items;
create policy gw_map_items_insert on public.gw_map_items for insert with check (public.is_map_admin());
drop policy if exists gw_map_items_update on public.gw_map_items;
create policy gw_map_items_update on public.gw_map_items for update using (public.is_map_admin()) with check (public.is_map_admin());
drop policy if exists gw_map_items_delete on public.gw_map_items;
create policy gw_map_items_delete on public.gw_map_items for delete using (public.is_map_admin());

-- ===== Views publicas: so o que a tela Hoje mostra =====
-- (estrategia, plano B, defesa, prioridade, diplomacia, checklist,
-- guia e historico NAO saem para o publico)
create or replace view public.gw_public_settings as
  select guild_name, kingdom, battle_days, battle_start, battle_end, meeting_point
  from public.gw_settings where id = 1;
create or replace view public.gw_public_members as
  select id, name, class_name, level, legion_id, active from public.gw_members;
create or replace view public.gw_public_legions as
  select id, name, objective, target_territory_id, color from public.gw_legions;
create or replace view public.gw_public_territories as
  select id, name, level, region, owner, status, x, y, image_data, image_size from public.gw_territories;
create or replace view public.gw_public_battles as
  select id, title, starts_at, ends_at, target_id, secondary_target_id, meeting_point, status
  from public.gw_battles
  where status in ('planejada','andamento')
    and starts_at::timestamptz > now() - interval '3 hours'
  order by starts_at::timestamptz asc limit 1;
create or replace view public.gw_public_presence as
  select p.id, p.battle_id, p.member_id, p.status
  from public.gw_presence p
  where p.battle_id = (select id from public.gw_public_battles);
create or replace view public.gw_public_supplies as
  select id, name, quantity, needed, responsible, status, destination_territory_id, destination
  from public.gw_supplies;
create or replace view public.gw_public_teams as
  select id, name, objective, target_territory_id, color from public.gw_teams;
drop view if exists public.gw_public_map_items;
create view public.gw_public_map_items as
  select id, name, faction, icon, x, y, size from public.gw_map_items;
create or replace view public.gw_public_factions as
  select id, slug, name, god, color, sort from public.gw_factions;
grant select on public.gw_public_settings, public.gw_public_members,
  public.gw_public_legions, public.gw_public_territories,
  public.gw_public_battles, public.gw_public_presence,
  public.gw_public_supplies, public.gw_public_teams,
  public.gw_public_factions, public.gw_public_map_items to anon, authenticated;

-- GRANTs das tabelas base: RLS sozinha nao basta, sem privilegio o
-- PostgREST devolve 42501 ate para admin e a Home nao carrega logado.
-- Quem barra linha a linha e a RLS acima (gw_* so Guerra; profiles so
-- o proprio ou Guerra). Anon nao recebe nada nas tabelas base.
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on
  public.gw_settings, public.gw_factions, public.gw_territories,
  public.gw_legions, public.gw_members, public.gw_battles,
  public.gw_presence, public.gw_supplies, public.gw_teams,
  public.gw_team_slots, public.gw_diplomacy, public.gw_checklist_items,
  public.gw_map_items
  to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- ===== Seed: 6 faccoes (prints da tela de escolha de reino) =====
insert into public.gw_factions (slug,name,god,epithet,color,description,sort) values ('muspelheim','Muspelheim','Surtr','Valente','#d64541','Todos os que trilharem o caminho de Surtr serão contados entre os Escolhidos de Muspelheim.
Os conquistadores são incomparáveis em romper formações, queimar cidades e tomar terras com suas lâminas e ira.
Aqui, o destemor é o próprio tom da fé; apenas os…',1) on conflict (slug) do update set name=excluded.name,god=excluded.god,epithet=excluded.epithet,color=excluded.color,description=excluded.description,sort=excluded.sort;
insert into public.gw_factions (slug,name,god,epithet,color,description,sort) values ('niflheim','Niflheim','Skadi','Guardião','#35a8dd','Todos os que trilharem o caminho de Skadi serão contados entre os Escolhidos de Niflheim.
Os vigilantes se especializam em manter a linha, escondidos dentro da névoa fria, dissolvendo cada ataque com barreiras e escudos de gelo.
Aqui, o poder não é uma ferramenta para impor o…',2) on conflict (slug) do update set name=excluded.name,god=excluded.god,epithet=excluded.epithet,color=excluded.color,description=excluded.description,sort=excluded.sort;
insert into public.gw_factions (slug,name,god,epithet,color,description,sort) values ('helheim','Helheim','Loki','Caos','#9b59d0','Todos os que trilharem o caminho de Loki serão contados entre os Escolhidos de Helheim.
Os caçadores são melhores em atrito e supressão, ficando mais fortes através das batalhas e corroendo as fileiras inimigas com decadência e veneno.
Aqui, ambição não é uma palavra vil que gera conflitos;…',3) on conflict (slug) do update set name=excluded.name,god=excluded.god,epithet=excluded.epithet,color=excluded.color,description=excluded.description,sort=excluded.sort;
insert into public.gw_factions (slug,name,god,epithet,color,description,sort) values ('asgard','Asgard','Thor','Ordem/Justiça','#d9a441','Todos os que trilham o caminho de Thor serão contados entre os Escolhidos de Asgard.
Os guerreiros são construídos para confrontos diretos, não temendo batalhas, ficando mais corajosos e finalizando os inimigos com trovões.
Neste reino, a Ordem permanece como o limite…',4) on conflict (slug) do update set name=excluded.name,god=excluded.god,epithet=excluded.epithet,color=excluded.color,description=excluded.description,sort=excluded.sort;
insert into public.gw_factions (slug,name,god,epithet,color,description,sort) values ('vanaheim','Vanaheim','Freyja','Natureza/Fraternidade','#e07b39','Todos os que trilharem o caminho de Freyja serão contados entre os Escolhidos de Vanaheim.
Os corredores rápidos se destacam mais em reforços rápidos e salvando camaradas em situações terríveis.
Neste reino, o vento empresta asas, a maré engole os inimigos e a chuva cura todas as feridas.',5) on conflict (slug) do update set name=excluded.name,god=excluded.god,epithet=excluded.epithet,color=excluded.color,description=excluded.description,sort=excluded.sort;
insert into public.gw_factions (slug,name,god,epithet,color,description,sort) values ('alfheim','Alfheim','Fafnir','Sabedoria/Patrimônio','#57ab5a','Todos os que trilharem o caminho de Fafnir serão contados entre os Escolhidos de Alfheim.
Os elfos se destacam ainda mais em acumulação e coordenação, sustentando a batalha através da abundância e reunindo as forças em uma só no momento decisivo.',6) on conflict (slug) do update set name=excluded.name,god=excluded.god,epithet=excluded.epithet,color=excluded.color,description=excluded.description,sort=excluded.sort;

-- Terrenos fixos/gerais do centro (print de Kam em 2026-12-28).
-- Sem faccao atribuida: a bandeira roxa do print nao identifica dono
-- com certeza. Idempotente e sem tocar terrenos manuais existentes.
insert into public.gw_map_items (name, faction, icon, x, y, size)
select v.name, '', v.icon, v.x, v.y, v.size
from (values
  ('Templo Subaquático','territorio',56.8,29.5,34),
  ('Navio do Tesouro','territorio',47.4,32.8,34),
  ('Floresta dos Goblins','territorio',35.4,34.1,34),
  ('Al De Baran','cidade',53.9,35.7,38),
  ('Caverna Subaquática','territorio',64.6,36.2,34),
  ('Montanhas Mjolnir','territorio',49.8,41.6,34),
  ('Geffen','cidade',40.1,43.5,38),
  ('Portão Oeste','territorio',58.7,43.9,34),
  ('Floresta Kordt','territorio',33.7,44.5,34),
  ('Alberta','cidade',62.4,44.5,38),
  ('Floresta do Labirinto','territorio',43.9,48.3,34),
  ('Issgard','cidade',49.5,48.4,38),
  ('Prontera','cidade',57.3,49.6,38),
  ('Ilha Byalan','territorio',69.9,50.3,34),
  ('Trono do Esplendor','trono',53.7,51.6,42),
  ('Vila Orc','territorio',36.6,54.9,34),
  ('Glast Heim','cidade',40.3,56.0,38),
  ('Eclage','cidade',51.4,56.2,38),
  ('Ilha Izlude','territorio',59.3,56.4,34),
  ('Pirâmide 1ªA','territorio',44.5,57.1,34),
  ('Leste de Payon','territorio',72.7,57.6,34),
  ('Payon','cidade',65.8,58.6,38),
  ('Portão Sul','territorio',56.6,60.5,34),
  ('Sul de Payon','territorio',69.2,66.9,34),
  ('Morroc','cidade',50.2,67.6,38),
  ('Masmorra dos Orcs','territorio',43.3,68.0,34),
  ('Oeste de Payon','territorio',61.8,70.4,34),
  ('Deserto de Sograt','territorio',57.7,74.5,34)
) as v(name, icon, x, y, size)
where not exists (
  select 1 from public.gw_map_items m where lower(m.name) = lower(v.name)
);

-- Terrenos das seis faccoes (prints de Kam em 2026-12-28), sem
-- duplicar centro nem os manuais Terra/Fronteira de Niflheim.
insert into public.gw_map_items (name, faction, icon, x, y, size)
select v.name, v.faction, v.icon, v.x, v.y, v.size
from (values
  ('Terra da Gênese (Niflheim)','niflheim','territorio',57.9,4.6,34),
  ('Fronteira de Niflheim','niflheim','territorio',52.5,11.5,34),
  ('Terra da Gênese (Muspelheim)','muspelheim','territorio',21.5,25.5,34),
  ('Fronteira de Muspelheim','muspelheim','territorio',35.3,15.3,34),
  ('Planícies Muspelheim','muspelheim','territorio',31.2,23.1,34),
  ('Cânion Muspelheim','muspelheim','territorio',23.2,34.8,34),
  ('Muspelheim Oriental','muspelheim','territorio',37.7,24.7,34),
  ('Floresta Muspelheim','muspelheim','territorio',23.1,40.5,34),
  ('Ruínas de Geffen','muspelheim','cidade',29.6,32.8,38),
  ('Planícies Niflheim','niflheim','territorio',67.6,10.4,34),
  ('Cânion Niflheim','niflheim','territorio',60.3,11.8,34),
  ('Niflheim Oeste','niflheim','territorio',46.1,20.1,34),
  ('Floresta Niflheim','niflheim','territorio',64.8,18.7,34),
  ('Ruínas de Al De Baran','niflheim','cidade',56.7,19.1,38),
  ('Terra da Gênese (Helheim)','helheim','territorio',84.0,20.9,34),
  ('Fronteira de Helheim','helheim','territorio',74.9,22.8,34),
  ('Floresta de Helheim','helheim','territorio',84.5,35.2,34),
  ('Planícies de Helheim','helheim','territorio',80.6,30.6,34),
  ('Cânion Helheim','helheim','territorio',81.4,42.6,34),
  ('Helheim Ocidental','helheim','territorio',69.2,28.7,34),
  ('Helheim Sul','helheim','territorio',79.2,49.6,34),
  ('Ruínas de Alberta','helheim','cidade',74.3,36.9,38),
  ('Terra da Gênese (Asgard)','asgard','territorio',24.7,78.9,34),
  ('Fronteira de Asgard','asgard','territorio',22.9,72.5,34),
  ('Floresta de Asgard','asgard','territorio',27.0,65.8,34),
  ('Planícies de Asgard','asgard','territorio',31.0,70.5,34),
  ('Cânion Asgard','asgard','territorio',31.2,78.0,34),
  ('Asgard do Norte','asgard','territorio',24.8,52.1,34),
  ('Asgard Oriental','asgard','territorio',35.1,64.0,34),
  ('Ruínas de Glast Heim','asgard','cidade',29.2,57.2,38),
  ('Terra da Gênese (Vanaheim)','vanaheim','territorio',42.6,86.4,34),
  ('Fronteira de Vanaheim','vanaheim','territorio',34.3,85.6,34),
  ('Floresta de Vanaheim','vanaheim','territorio',49.3,81.5,34),
  ('Planícies de Vanaheim','vanaheim','territorio',43.3,80.3,34),
  ('Desfiladeiro Vanaheim','vanaheim','territorio',58.4,91.7,34),
  ('Vanaheim Leste','vanaheim','territorio',56.4,83.0,34),
  ('Ruínas de Morroc','vanaheim','territorio',47.4,74.3,34),
  ('Terra da Gênese (Alfheim)','alfheim','territorio',79.5,88.4,34),
  ('Fronteiras de Alfheim','alfheim','territorio',65.9,88.6,34),
  ('Floresta Alfheim','alfheim','territorio',79.1,74.1,34),
  ('Planícies de Alfheim','alfheim','territorio',72.4,81.7,34),
  ('Cânion Alfheim','alfheim','territorio',84.9,71.6,34),
  ('Alfheim do Norte','alfheim','territorio',80.2,65.5,34),
  ('Alfheim Oeste','alfheim','territorio',64.5,77.4,34),
  ('Ruínas de Payon','alfheim','cidade',73.1,71.9,38),
  ('Muspelheim Oeste','muspelheim','territorio',16.5,39.4,34),
  ('Niflheim Leste','niflheim','territorio',74.9,9.8,34),
  ('Vanaheim Oeste','vanaheim','territorio',38.1,77.5,34)
) as v(name, faction, icon, x, y, size)
where not exists (
  select 1 from public.gw_map_items m where lower(m.name) = lower(v.name)
);
notify pgrst, 'reload schema';

-- Terrenos do mapa alimentam alvos de batalhas/legiões/equipes/suprimentos.
create or replace function public.sync_map_item_territory() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if tg_op='DELETE' then delete from public.gw_territories where id=old.id; return old; end if;
 insert into public.gw_territories(id,name,region,x,y,status) overriding system value values(new.id,new.name,coalesce(new.faction,''),new.x,new.y,'desconhecida')
 on conflict(id) do update set name=excluded.name,region=excluded.region,x=excluded.x,y=excluded.y;
 return new;
end $$;
drop trigger if exists gw_map_items_sync_territory on public.gw_map_items;
create trigger gw_map_items_sync_territory after insert or update or delete on public.gw_map_items for each row execute function public.sync_map_item_territory();
insert into public.gw_territories(id,name,region,x,y,status) overriding system value select id,name,coalesce(faction,''),x,y,'desconhecida' from public.gw_map_items on conflict(id) do update set name=excluded.name,region=excluded.region,x=excluded.x,y=excluded.y;
select setval(pg_get_serial_sequence('public.gw_territories','id'),greatest((select coalesce(max(id),1) from public.gw_territories),1));
notify pgrst,'reload schema';

-- Legião Helheim: todos os membros do clã -VENDETTA- (2026-12-28).
insert into public.gw_legions (name, commander, objective, color, notes)
select 'Helheim', '', 'Legião de todos os membros do clã -VENDETTA-.', '#9b59d0', ''
where not exists (
  select 1 from public.gw_legions where lower(name) = 'helheim'
);
notify pgrst, 'reload schema';

-- ===== Avisos da equipe (2026-12-30) =====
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

-- Notificações 15/30/60 min (30/12/2026): ver notificacoes-2026-12-30.sql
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
