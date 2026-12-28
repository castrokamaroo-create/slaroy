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
  name text not null default '', image_data text not null default '',
  x numeric not null default 50, y numeric not null default 50,
  size int not null default 72
);

-- RLS: tabelas gw_* so para cargo Guerra (leitura e escrita)
do $$
declare t text;
begin
  foreach t in array array['gw_settings','gw_factions','gw_territories','gw_legions',
    'gw_members','gw_battles','gw_presence','gw_supplies','gw_teams',
    'gw_team_slots','gw_diplomacy','gw_checklist_items','gw_map_items']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t||'_guerra_all', t);
    execute format('create policy %I on public.%I for all using (public.is_guerra()) with check (public.is_guerra())', t||'_guerra_all', t);
  end loop;
end $$;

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
create or replace view public.gw_public_map_items as
  select id, name, image_data, x, y, size from public.gw_map_items;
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

-- ===== Seed: 76 territorios (posicoes do video 2026-12-27 + print do centro 2026-12-28; preserva marcacoes) =====
-- Print do centro (2026-12-28): Al De Baran nv4 existe no centro (cidade de Niflheim); as Ruinas ficam em Niflheim.
-- Renomes conferidos no vídeo do mapa (preserva marcações)
update public.gw_territories set name='Vanaheim Leste' where name='Vanaheim do Sul';
update public.gw_territories set name='Desfiladeiro Vanaheim' where name='Cânion Vanaheim';
update public.gw_territories set name='Alfheim Oeste' where name='Alfheim Ocidental';
update public.gw_territories set name='Fronteiras de Alfheim' where name='Fronteira de Alfheim';
update public.gw_territories set name='Leste de Payon' where name='Payon Leste';
update public.gw_territories set name='Sul de Payon' where name='Payon Sul';
update public.gw_territories set name='Oeste de Payon' where name='Payon Oeste';
update public.gw_territories set name='Helheim Sul' where name='Helheim do Sul';
update public.gw_territories set name='Vila Orc' where name='Vila dos Orcs';
update public.gw_territories set name='Pirâmide 1ªA' where name='Pirâmide 1F';
update public.gw_territories set name='Planícies de Alfheim' where name='Planícies Alfheim';
update public.gw_territories set name='Floresta do Labirinto' where name='Floresta de Labirinto';
insert into public.gw_territories (name,level,region,x,y,notes) values ('Terra da Gênese (Muspelheim)',1,'Muspelheim',21.5,25.5,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Fronteira de Muspelheim',1,'Muspelheim',35.3,15.3,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Planícies Muspelheim',2,'Muspelheim',31.2,23.1,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Cânion Muspelheim',2,'Muspelheim',23.2,34.8,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Muspelheim Oriental',3,'Muspelheim',37.7,24.7,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Floresta Muspelheim',3,'Muspelheim',23.1,40.5,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Ruínas de Geffen',4,'Muspelheim',29.6,32.8,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Geffen',4,'Muspelheim',40.1,43.5,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Terra da Gênese (Niflheim)',1,'Niflheim',57.9,4.6,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Fronteira de Niflheim',1,'Niflheim',52.5,11.5,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Planícies Niflheim',2,'Niflheim',67.6,10.4,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Cânion Niflheim',2,'Niflheim',60.3,11.8,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Niflheim Oeste',3,'Niflheim',46.1,20.1,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Floresta Niflheim',3,'Niflheim',64.8,18.7,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Ruínas de Al De Baran',4,'Niflheim',56.7,19.1,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Floresta do Labirinto',3,'Recursos',43.9,48.3,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Al De Baran',4,'Niflheim',53.9,35.7,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Terra da Gênese (Helheim)',1,'Helheim',84.0,20.9,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Fronteira de Helheim',1,'Helheim',74.9,22.8,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Floresta de Helheim',1,'Helheim',84.5,35.2,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Planícies de Helheim',2,'Helheim',80.6,30.6,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Cânion Helheim',2,'Helheim',81.4,42.6,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Helheim Ocidental',3,'Helheim',69.2,28.7,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Helheim Sul',3,'Helheim',79.2,49.6,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Ruínas de Alberta',4,'Helheim',74.3,36.9,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Alberta',4,'Helheim',62.4,44.5,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Terra da Gênese (Asgard)',1,'Asgard',24.7,78.9,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Fronteira de Asgard',1,'Asgard',22.9,72.5,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Floresta de Asgard',2,'Asgard',27.0,65.8,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Planícies de Asgard',2,'Asgard',31.0,70.5,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Cânion Asgard',1,'Asgard',31.2,78.0,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Asgard do Norte',3,'Asgard',24.8,52.1,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Asgard Oriental',3,'Asgard',35.1,64.0,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Ruínas de Glast Heim',4,'Asgard',29.2,57.2,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Glast Heim',4,'Asgard',40.3,56.0,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Terra da Gênese (Vanaheim)',1,'Vanaheim',42.6,86.4,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Fronteira de Vanaheim',1,'Vanaheim',34.3,85.6,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Floresta de Vanaheim',2,'Vanaheim',49.3,81.5,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Planícies de Vanaheim',2,'Vanaheim',43.3,80.3,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Desfiladeiro Vanaheim',1,'Vanaheim',58.4,91.7,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Vanaheim Leste',3,'Vanaheim',56.4,83.0,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Ruínas de Morroc',3,'Vanaheim',47.4,74.3,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Morroc',4,'Vanaheim',50.2,67.6,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Terra da Gênese (Alfheim)',1,'Alfheim',79.5,88.4,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Fronteiras de Alfheim',1,'Alfheim',65.9,88.6,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Floresta Alfheim',2,'Alfheim',79.1,74.1,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Planícies de Alfheim',2,'Alfheim',72.4,81.7,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Cânion Alfheim',1,'Alfheim',84.9,71.6,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Alfheim do Norte',3,'Alfheim',80.2,65.5,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Alfheim Oeste',3,'Alfheim',64.5,77.4,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Ruínas de Payon',4,'Alfheim',73.1,71.9,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Payon',4,'Alfheim',65.8,58.6,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Floresta dos Goblins',3,'Recursos',35.4,34.1,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Floresta Kordt',3,'Recursos',33.7,44.5,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Montanhas Mjolnir',3,'Recursos',49.8,41.6,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Portão Oeste',3,'Recursos',58.7,43.9,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Portão Sul',3,'Recursos',56.6,60.5,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Templo Subaquático',3,'Recursos',56.8,29.5,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Navio do Tesouro',3,'Recursos',47.4,32.8,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Caverna Subaquática',3,'Recursos',64.6,36.2,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Ilha Byalan',3,'Recursos',69.9,50.3,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Ilha Izlude',3,'Recursos',59.3,56.4,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Vila Orc',3,'Recursos',36.6,54.9,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Masmorra dos Orcs',3,'Recursos',43.3,68.0,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Pirâmide 1ªA',3,'Recursos',44.5,57.1,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Deserto de Sograt',3,'Recursos',57.7,74.5,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Leste de Payon',3,'Recursos',72.7,57.6,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Sul de Payon',3,'Recursos',69.2,66.9,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Oeste de Payon',3,'Recursos',61.8,70.4,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Issgard',4,'Núcleo',49.5,48.4,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Prontera',4,'Núcleo',57.3,49.6,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Eclage',4,'Núcleo',51.4,56.2,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Trono do Esplendor',5,'Núcleo',53.7,51.6,'Confirmado no print do centro (2026-12-28).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y,notes=excluded.notes;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Muspelheim Oeste',1,'Muspelheim',16.5,39.4,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Niflheim Leste',1,'Niflheim',74.9,9.8,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;
insert into public.gw_territories (name,level,region,x,y,notes) values ('Vanaheim Oeste',3,'Vanaheim',38.1,77.5,'Posição do vídeo do mapa (2026-12-27).') on conflict (name,region) do update set level=excluded.level,x=excluded.x,y=excluded.y;

-- Forca o PostgREST a recarregar o cache do schema na hora
-- (sem isso o site pode dar erro por alguns minutos apos o Run).
notify pgrst, 'reload schema';
