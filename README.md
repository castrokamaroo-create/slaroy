# Central de Guerras SLA — GitHub Pages + Supabase

Versão hospedável da Central de Guerras da **-VENDETTA-** (Ragnarok Yggdrasil),
sem build: HTML/CSS/JS puro no GitHub Pages + banco/login no Supabase.

- **Público** (sem login): vê só a tela **Hoje** — contagem da próxima batalha,
  mapa dos territórios, Batalha (onde ir), Suprimentos (para onde levar) e
  Clã (quem está ativo). Sem nenhum botão de editar/adicionar.
- **Login do General**: cadastro/login por e-mail e senha (Supabase Auth).
  Quem se cadastra fica registrado na tabela `profiles`.
- **Cargo Guerra**: só quem tem o cargo enxerga e edita Mapa, Facções,
  Batalhas, Clã, Legiões, Equipes, Suprimentos, Diplomacia, Histórico e
  Guia e ajustes. A trava é no banco (Row Level Security), não só na tela:
  mesmo chamando a API direto, quem não tem Guerra não escreve nada, e
  Diplomacia/Histórico nem leitura pública têm.
- O cargo só é dado pelo dono (admin) ou por quem já tem Guerra, em
  **Guia e ajustes → Cargo Guerra**. Ninguém se promove sozinho (trigger no banco).

## Arquivos

```
index.html            página única
config.js             ← você preenche URL + anon key do Supabase
assets/styles.css     tema claro/escuro, responsivo
assets/app.js         lógica (Hoje, mapa, login, áreas Guerra, CRUD)
assets/data.js        seed local de reserva (antes de configurar)
supabase/schema.sql   tabelas + RLS + policies + seed (6 facções, 76 territórios)
.nojekyll             para o GitHub Pages servir os arquivos como estão
```

## Passo a passo

### 1. Criar o projeto no Supabase
1. Entre em https://supabase.com e crie uma conta (grátis).
2. **New project** → nome (ex.: `guerras-vendetta`), senha do banco (guarde),
   região mais perto (ex.: South America). Aguarde provisionar.

### 2. Rodar o SQL
1. No projeto, abra **SQL Editor → New query**.
2. Cole todo o conteúdo de `supabase/schema.sql` e clique **Run**.
   Isso cria as tabelas, liga o RLS, cria as policies, o cadastro automático
   de perfil e semeia as 6 facções e os 76 territórios.
3. (Recomendado) Em **Authentication → Providers → Email**, decida se quer
   confirmação por e-mail. Para a liderança entrar sem fricção, muita gente
   desliga "Confirm email" no começo — mas aí qualquer e-mail cadastra;
   o cargo Guerra continua dependendo da sua aprovação.

### 3. Pegar as chaves e preencher o config.js
1. **Project Settings → API**: copie a **Project URL** e a chave **anon public**.
2. Cole as duas em `config.js` (substituindo os `COLE_AQUI_...`).
   A anon key é pública por desenho — quem protege os dados é o RLS.
   **Nunca** coloque a `service_role` key no site.

### 4. Criar o repositório e ativar o GitHub Pages
1. Em https://github.com, **New repository** (ex.: `guerras-vendetta`), público.
2. Suba **todos os arquivos desta pasta** para a raiz do repositório
   (pela interface: *Add file → Upload files*, arrastando tudo, inclusive
   as pastas `assets/` e `supabase/` e o arquivo `.nojekyll`).
3. **Settings → Pages → Build and deployment**: Source = *Deploy from a branch*,
   Branch = `main`, pasta `/ (root)`. Salve.
4. Em ~1 minuto o site fica em `https://SEU-USUARIO.github.io/guerras-vendetta/`.
5. No Supabase, **Authentication → URL Configuration**: coloque essa URL em
   *Site URL* (e em *Redirect URLs* se usar confirmação por e-mail).

### 5. Primeiro admin (você)
1. Abra o site publicado, clique **Login do General → Cadastrar** com seu e-mail.
2. No Supabase **SQL Editor**, rode (trocando o e-mail):
   ```sql
   update public.profiles set role = 'admin' where email = 'seu-email@exemplo.com';
   ```
3. Recarregue o site: todas as áreas aparecem. A partir daí, quem se cadastrar
   aparece em **Guia e ajustes → Cargo Guerra** e você (ou quem já tem Guerra)
   muda o cargo da pessoa para `guerra`.

## Uso no dia a dia
- Mande o link do GitHub Pages para todo mundo: público só vê o Hoje.
- Generais se cadastram pelo **Login do General**; você aprova o cargo.
- Edições (território no pin do mapa, batalha, suprimentos com destino,
  membros/classe/presença, legiões, equipes com vagas por classe — Bardo e
  Odalisca separados —, diplomacia, histórico) salvam direto no Supabase e
  todo mundo vê a versão nova ao recarregar.
- Mapa: arrastar move, zoom só pelos botões +/− (scroll do mouse desativado
  no mapa, como pedido).

## Limites honestos desta versão
- É uma **réplica do essencial**, não um clone pixel a pixel do Space:
  o mapa é esquemático (pins posicionados sobre fundo em degradê por reino),
  sem a imagem 4K, sem os recortes de cidade/facção dos prints e sem os
  ícones de classe desenhados (usa selo com iniciais da classe).
- Posições dos 76 pins são aproximadas/editáveis (colunas `x`/`y` em
  `territories`); nomes vieram dos prints/guias e devem ser conferidos no jogo.
- CRUD é simples (adicionar/excluir; edição fina de território pelo pin;
  cargo pelo seletor). Sem presença em tempo real, sem upload de imagem,
  sem histórico automático de alterações.
- Plano grátis do Supabase pausa o projeto após ~1 semana sem uso
  (é só reativar no painel) e tem limites de banco/usuários generosos
  para uma guild.
- Segurança depende de rodar o `schema.sql` inteiro. Se pular o RLS,
  a anon key vira chave de escrita — não pule.
