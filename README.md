# Central de Guerras SLA — GitHub Pages + Supabase (v2, fiel ao Space)

Mesma central construída no Space `guerras-sla-vendetta`, hospedável:
site estático no GitHub Pages + banco/login no Supabase.

- **Visual idêntico ao Space**: logo Ragnarok Yggdrasil transparente,
  tema preto-azulado/cristal ciano, claro/escuro/sistema, mapa base
  4K dos 6 reinos com banner “Guerra do Território”, facções com
  bandeira/nome na fonte do jogo/território/habilidades dos prints,
  ícones de classe dos prints (Bardo e Odalisca separados).
- **Pins limpos**: sem imagem pequena do local — losango na cor do
  estado com o nível dentro (🎯 = alvo prioritário).
- **Público**: só a tela **Hoje** centralizada + **Login do General**
  ao lado, sem botões de editar/adicionar. Estratégia, plano B,
  defesa, prioridade, diplomacia, checklist, guia e histórico nem
  saem do banco para o público (views `gw_public_*`).
- **Cargo Guerra**: Mapa, Facções, Batalhas, Clã, Legiões, Equipes,
  Suprimentos, Diplomacia, Histórico e Guia e ajustes só para quem
  fez login e tem a tag. Trava no banco (RLS), não só na tela.
  O cargo só é dado pelo dono (admin) ou por quem já tem Guerra,
  no **Login do General**. Ninguém se promove sozinho.
- Mapa: arrastar move, zoom só pela lupa (+/−), sem scroll/pinça.

## Correção v3 — “Não deu para carregar a central de guerra”

Testado contra o projeto real em 27/12/2026: as 9 views
`gw_public_*` respondem 200 (75 territórios, 6 facções), chave no
formato `sb_publishable_...` e CORS liberado — o banco está certo.
O erro na tela era a aba aberta com cache antigo (config/bundle de
antes da correção da chave) e/ou o cache de schema do PostgREST
logo após o Run do SQL; “Tentar de novo” reutiliza o que já está
na memória da página. **Fecha a aba e abre o site de novo (ou
Ctrl+F5)** que carrega. Esta v3 mostra o erro exato na tela, tem
botão “Recarregar a página”, limpa sessão velha inválida sozinha e
o SQL termina com `notify pgrst, 'reload schema'`. Para atualizar:
sobe `index.html` + `assets/app-hstx31dh.js` +
`assets/app-8cnt2kma.css` (sem trocar teu `config.js`).

## Atualizando quem já subiu a v1 (caso do repo `slaroy`)

1. No Supabase, **SQL Editor → New query**: cola todo o
   `supabase/schema.sql` novo e **Run**. Ele roda por cima da v1 sem
   apagar contas/perfis; cria as tabelas `gw_*` fiéis ao Space e
   semeia as 6 facções e os 76 territórios nas posições do mapa.
   (As tabelas antigas da v1 ficam paradas, sem uso — dados de teste
   digitados na v1 não migram; territórios/facções vêm corretos.)
2. No GitHub, sobe os arquivos novos por cima dos antigos
   (**Add file → Upload files**), **menos o `config.js`** — mantém o
   teu, que já tem a URL e a chave. Se sobrescrever sem querer, é só
   colar de novo: URL `https://xxxx.supabase.co` (sem `/rest/v1`) e
   a **Publishable key**, mantendo as aspas.
3. Apaga do repo os arquivos velhos que não existem mais no pacote
   (`assets/app.js`, `assets/data.js`, `assets/styles.css`), se
   ficarem sobrando — não quebram nada, só ocupam espaço.
4. Espera ~1 minuto e recarrega o site (Ctrl+F5 se vier o antigo).

## Instalando do zero

1. **Supabase**: cria conta/projeto grátis em https://supabase.com.
2. **SQL**: SQL Editor → cola `supabase/schema.sql` → Run.
3. **Chaves**: Project Settings → API: copia a **Project URL** e a
   **Publishable key** para o `config.js` (mantém as aspas; nunca a
   Secret key).
4. **GitHub**: cria repo público, sobe todos os arquivos desta pasta
   para a raiz, **Settings → Pages** → Branch `main`, pasta `/ (root)`.
   Site em `https://SEU-USUARIO.github.io/NOME-DO-REPO/`.
5. **Supabase Auth**: Authentication → URL Configuration → Site URL =
   endereço do site. Em Providers → Email, decide se mantém
   “Confirm email” (ligado = cadastro confirma pelo e-mail antes de
   entrar).
6. **Primeiro admin**: cadastra-se no Login do General do site e, no
   SQL Editor, roda trocando o e-mail:
   ```sql
   update public.profiles set role = 'admin' where email = 'seu-email@exemplo.com';
   ```
   Recarrega: todas as áreas abrem e você aprova os generais.

## Arquivos

```
index.html            página (carrega config.js + bundle)
config.js             ← tua URL + chave pública do Supabase
assets/               bundle + imagens (mapa 4K, logo, facções, classes)
supabase/schema.sql   tabelas gw_* + RLS + views públicas + seed
fonte/                código-fonte (App do Space + adaptador Supabase)
.nojekyll             GitHub Pages serve os arquivos como estão
```

Sem preencher o `config.js`, o site abre em **demonstração** pública
(mapa e facções de referência, sem login/salvamento) — bom para
conferir o visual antes de ligar o banco.

## Limites honestos

- É o mesmo código de tela do Space, com a camada de dados trocada
  para Supabase; o que muda: login por e-mail/senha (não conta Muse),
  sem “quem está na mesa agora”, e mudanças aparecem ao recarregar
  (sem tempo real).
- Não foi testado contra um projeto Supabase real daqui — o primeiro
  teste é o teu, depois de rodar o SQL novo. Se der erro, manda o
  print da mensagem que a gente corrige.
- Posições dos pins e nomes “a confirmar” são os mesmos do Space:
  aproximados, editáveis no mapa (Mover pin / Editar).
- Plano grátis do Supabase pausa após ~1 semana sem uso (reativa no
  painel). Fonte da logo/títulos vem do Google Fonts; sem internet
  para ela, cai para fonte do sistema.
- Para editar o código depois: `fonte/` + `bun install` + `bun run
  build` gera novo bundle em `dist/assets` (renomeia o CSS emitido
  para `.css` e atualiza os nomes no `index.html`).

## Modelo base — imagem de território

Aprovado por Kam em 2026-12-27 a partir da **Terra da Gênese
(Niflheim)**, aplicada no mapa. Padrão para todos os demais locais
(detalhe em `MODELO-IMAGEM-TERRITORIO.md`): print separado de cada
local; recorte só castelo + bandeira; PNG transparente sem fundo
quadrado; sem stroke/borda/sombra; proporção original sem esticar;
sem etiqueta/número/escudo/campo protetor/poring/textos; sem
quadradinho/selo vermelho; posição certa no mapa; nome do local abaixo
da imagem em caixa preta com leve transparência e fonte branca (não a
etiqueta do print). Facção por facção,
e subida pra WEB só quando Kam falar “atualize essa versão para a WEB”.
