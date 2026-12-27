-- ============================================================
-- Central de Guerras SLA — Supabase (cole tudo no SQL Editor e rode)
-- Público: lê o Hoje. Cargo guerra/admin: lê e edita tudo.
-- ============================================================
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  nick text default '',
  role text not null default 'general' check (role in ('general','guerra','admin')),
  created_at timestamptz not null default now()
);
create table if not exists public.factions (
  id uuid primary key default gen_random_uuid(),
  name text unique not null, god text default '', title text default '',
  color text default '#35c4f3', description text default '', notes text default '',
  created_at timestamptz not null default now()
);
create table if not exists public.territories (
  id uuid primary key default gen_random_uuid(),
  name text not null, realm text not null, region text default 'Origem',
  level int not null default 1 check (level between 1 and 5),
  state text not null default 'neutro' check (state in ('neutro','nosso','inimigo','alvo','batalha','reconstruindo','travado')),
  owner text default '', priority boolean not null default false,
  x numeric not null default 50, y numeric not null default 50,
  notes text default '', created_at timestamptz not null default now(),
  unique(name, realm)
);
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  nick text not null, class_name text default '', active boolean not null default true,
  presence text default 'confirmar' check (presence in ('confirmado','talvez','ausente','confirmar')),
  notes text default '', created_at timestamptz not null default now()
);
create table if not exists public.battles (
  id uuid primary key default gen_random_uuid(),
  title text not null, battle_date date, start_time time default '20:00', end_time time default '21:00',
  main_target text default '', second_target text default '', meeting_point text default '',
  notes text default '', created_at timestamptz not null default now()
);
create table if not exists public.legions (
  id uuid primary key default gen_random_uuid(),
  name text not null, kind text default 'ataque' check (kind in ('ataque','suprimento')),
  destination text default '', leader text default '', notes text default '',
  created_at timestamptz not null default now()
);
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null, destination text default '', notes text default '',
  created_at timestamptz not null default now()
);
create table if not exists public.team_slots (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  class_name text not null, member_nick text default '',
  created_at timestamptz not null default now()
);
create table if not exists public.supplies (
  id uuid primary key default gen_random_uuid(),
  item text not null, quantity text default '', responsible text default '',
  destination text not null default '', destination_detail text default '',
  status text default 'pendente' check (status in ('pendente','a caminho','entregue')),
  created_at timestamptz not null default now()
);
create table if not exists public.diplomacy (
  id uuid primary key default gen_random_uuid(),
  guild text not null, faction text default '',
  relation text default 'neutro' check (relation in ('aliado','neutro','inimigo','não atacar')),
  notes text default '', created_at timestamptz not null default now()
);
create table if not exists public.history (
  id uuid primary key default gen_random_uuid(),
  title text not null, happened_on date default current_date, notes text default '',
  created_at timestamptz not null default now()
);
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  guild_name text default '-VENDETTA-', realm text default '',
  battle_days text default 'quarta, sábado, domingo', battle_time text default '20:00–21:00'
);
insert into public.settings (id) values (1) on conflict (id) do nothing;

-- Quem tem cargo Guerra (ou admin/dono)
create or replace function public.is_guerra()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('guerra','admin'));
$$;

-- Cadastro automático no Login do General
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, nick)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'nick',''))
  on conflict (id) do nothing;
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Ninguém se promove sozinho: mudar cargo exige já ter Guerra
-- (auth.uid() nulo = SQL Editor, usado só no primeiro admin)
create or replace function public.protect_role()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_guerra() then
    raise exception 'Só quem tem cargo Guerra pode mudar cargos.';
  end if;
  return new;
end; $$;
drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role before update on public.profiles
  for each row execute function public.protect_role();

alter table public.profiles enable row level security;
alter table public.factions enable row level security;
alter table public.territories enable row level security;
alter table public.members enable row level security;
alter table public.battles enable row level security;
alter table public.legions enable row level security;
alter table public.teams enable row level security;
alter table public.team_slots enable row level security;
alter table public.supplies enable row level security;
alter table public.diplomacy enable row level security;
alter table public.history enable row level security;
alter table public.settings enable row level security;

-- Perfis: cada um vê o seu; Guerra vê/gerencia todos
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select using (id = auth.uid() or public.is_guerra());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update using (id = auth.uid() or public.is_guerra()) with check (id = auth.uid() or public.is_guerra());
drop policy if exists profiles_delete on public.profiles;
create policy profiles_delete on public.profiles for delete using (public.is_guerra());

-- Leitura pública (tela Hoje) + escrita só Guerra
do $$
declare t text;
begin
  foreach t in array array['factions','territories','members','battles','legions','teams','team_slots','supplies','settings']
  loop
    execute format('drop policy if exists %I on public.%I', t||'_public_read', t);
    execute format('create policy %I on public.%I for select using (true)', t||'_public_read', t);
    execute format('drop policy if exists %I on public.%I', t||'_guerra_write', t);
    execute format('create policy %I on public.%I for all using (public.is_guerra()) with check (public.is_guerra())', t||'_guerra_write', t);
  end loop;
  -- Diplomacia e Histórico: nem leitura pública
  foreach t in array array['diplomacy','history']
  loop
    execute format('drop policy if exists %I on public.%I', t||'_guerra_all', t);
    execute format('create policy %I on public.%I for all using (public.is_guerra()) with check (public.is_guerra())', t||'_guerra_all', t);
  end loop;
end $$;

-- ===== Seed: 6 facções =====
insert into public.factions (name,god,title,color,description) values ('Muspelheim','Surtr','Valente','#e5484d','Todos os que trilharem o caminho de Surtr serão contados entre os Escolhidos de Muspelheim.') on conflict (name) do update set god=excluded.god,title=excluded.title,color=excluded.color,description=excluded.description;
insert into public.factions (name,god,title,color,description) values ('Niflheim','Skadi','Guardião','#35a8dd','Todos os que trilharem o caminho de Skadi serão contados entre os Escolhidos de Niflheim.') on conflict (name) do update set god=excluded.god,title=excluded.title,color=excluded.color,description=excluded.description;
insert into public.factions (name,god,title,color,description) values ('Helheim','Loki','Caos','#a855f7','Todos os que trilharem o caminho de Loki serão contados entre os Escolhidos de Helheim.') on conflict (name) do update set god=excluded.god,title=excluded.title,color=excluded.color,description=excluded.description;
insert into public.factions (name,god,title,color,description) values ('Asgard','Thor','Ordem/Justiça','#eab308','Todos os que trilharem o caminho de Thor serão contados entre os Escolhidos de Asgard.') on conflict (name) do update set god=excluded.god,title=excluded.title,color=excluded.color,description=excluded.description;
insert into public.factions (name,god,title,color,description) values ('Vanaheim','Freyja','Natureza/Fraternidade','#f97316','Todos os que trilharem o caminho de Freyja serão contados entre os Escolhidos de Vanaheim.') on conflict (name) do update set god=excluded.god,title=excluded.title,color=excluded.color,description=excluded.description;
insert into public.factions (name,god,title,color,description) values ('Alfheim','Fafnir','Sabedoria/Patrimônio','#22c55e','Todos os que trilharem o caminho de Fafnir serão contados entre os Escolhidos de Alfheim.') on conflict (name) do update set god=excluded.god,title=excluded.title,color=excluded.color,description=excluded.description;

-- ===== Seed: 76 territórios (posições aproximadas e editáveis) =====
insert into public.territories (name,realm,region,level,x,y) values ('Terra da Gênese','Muspelheim','Origem',1,18,24) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Fronteira Muspelheim','Muspelheim','Origem',3,11,19) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Planícies Muspelheim','Muspelheim','Origem',2,23,18) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Muspelheim Oriental','Muspelheim','Origem',3,26,26) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Cânion Muspelheim','Muspelheim','Origem',2,10,27) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Floresta Muspelheim','Muspelheim','Origem',3,18,31) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Muspelheim Oeste','Muspelheim','Origem',2,13,32) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Floresta Kordt','Muspelheim','Origem',3,25,32) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Ruínas de Geffen','Muspelheim','Origem',4,19,15) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Terra da Gênese','Niflheim','Origem',1,48,20) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Fronteira de Niflheim','Niflheim','Origem',3,41,15) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Cânion Niflheim','Niflheim','Origem',2,53,14) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Planícies Niflheim','Niflheim','Origem',3,56,22) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Niflheim Leste','Niflheim','Origem',2,40,23) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Niflheim Oeste','Niflheim','Origem',3,48,27) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Ruínas de Al De Baran','Niflheim','Origem',4,43,28) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Floresta Niflheim','Niflheim','Origem',3,55,28) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Templo Subaquático','Niflheim','Origem',2,49,11) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Terra da Gênese','Helheim','Origem',1,80,32) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Fronteira de Helheim','Helheim','Origem',3,73,27) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Helheim Ocidental','Helheim','Origem',2,85,26) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Planícies de Helheim','Helheim','Origem',3,88,34) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Floresta de Helheim','Helheim','Origem',2,72,35) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Ruínas de Alberta','Helheim','Origem',4,80,39) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Cânion Helheim','Helheim','Origem',2,75,40) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Ilha Byalan','Helheim','Origem',3,87,40) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Helheim Sul','Helheim','Origem',2,81,23) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Terra da Gênese','Asgard','Origem',1,20,74) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Fronteira de Asgard','Asgard','Origem',3,13,69) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Planícies de Asgard','Asgard','Origem',2,25,68) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Floresta de Asgard','Asgard','Origem',3,28,76) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Cânion Asgard','Asgard','Origem',2,12,77) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Asgard Oriental','Asgard','Origem',3,20,81) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Asgard do Norte','Asgard','Origem',2,15,82) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Ruínas de Glast Heim','Asgard','Origem',4,27,82) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Vila Orc','Asgard','Origem',2,21,65) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Terra da Gênese','Vanaheim','Origem',1,50,80) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Fronteira de Vanaheim','Vanaheim','Origem',3,43,75) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Planícies de Vanaheim','Vanaheim','Origem',2,55,74) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Floresta de Vanaheim','Vanaheim','Origem',3,58,82) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Vanaheim Oeste','Vanaheim','Origem',2,42,83) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Vanaheim Leste','Vanaheim','Origem',3,50,87) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Desfiladeiro Vanaheim','Vanaheim','Origem',2,45,88) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Ruínas de Morroc','Vanaheim','Origem',4,57,88) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Deserto de Sograt','Vanaheim','Origem',2,51,71) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Terra da Gênese','Alfheim','Origem',1,82,76) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Fronteiras de Alfheim','Alfheim','Origem',3,75,71) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Planícies de Alfheim','Alfheim','Origem',2,87,70) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Floresta Alfheim','Alfheim','Origem',3,90,78) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Cânion Alfheim','Alfheim','Origem',2,74,79) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Alfheim Oeste','Alfheim','Origem',3,82,83) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Alfheim do Norte','Alfheim','Origem',2,77,84) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Ruínas de Payon','Alfheim','Origem',4,89,84) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Leste de Payon','Alfheim','Origem',2,83,67) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Geffen','Recursos','Recursos',4,12,42) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Al De Baran','Recursos','Recursos',4,27,42) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Alberta','Recursos','Recursos',4,42,42) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Glast Heim','Recursos','Recursos',4,57,42) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Morroc','Recursos','Recursos',4,72,42) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Payon','Recursos','Recursos',4,87,42) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Eclage','Recursos','Recursos',4,12,51) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Navio do Tesouro','Recursos','Recursos',3,27,51) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Floresta dos Goblins','Recursos','Recursos',3,42,51) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Montanhas Mjolnir','Recursos','Recursos',3,57,51) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Portão Oeste','Recursos','Recursos',3,72,51) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Portão Sul','Recursos','Recursos',3,87,51) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Pirâmide','Recursos','Recursos',3,12,60) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Masmorra dos Orcs','Recursos','Recursos',3,27,60) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Caverna Subaquática','Recursos','Recursos',3,42,60) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Ilha Izlude','Recursos','Recursos',3,57,60) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Sul de Payon','Recursos','Recursos',3,72,60) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Oeste de Payon','Recursos','Recursos',3,87,60) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Issgard','Núcleo','Núcleo',4,42,52) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Prontera','Núcleo','Núcleo',4,48,58) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Trono do Esplendor','Núcleo','Núcleo',5,54,52) on conflict (name,realm) do nothing;
insert into public.territories (name,realm,region,level,x,y) values ('Floresta do Labirinto','Núcleo','Núcleo',4,60,58) on conflict (name,realm) do nothing;
