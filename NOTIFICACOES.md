# Notificações — Central de Guerras

## O que já funciona (sem servidor)

- Botão **Ativar notificações** na Hoje (público e Guerra), com a
  permissão do navegador salva por aparelho.
- Lembrete **15, 30 ou 60 min antes**, conforme a escolha feita no
  criador do aviso do mural (campo "Enviar notificação antes", aparece
  junto do horário principal) e no criador da batalha/atividade.
- Batalha do calendário semanal (qua/sáb/dom 20:00) avisa 15 min antes
  quando não há batalha planejada no mesmo horário.
- Sem duplicar: cada lembrete dispara uma vez por aparelho (chave salva
  no aparelho + tag da notificação). Mudar a antecedência reagenda.
- Rascunho do mural nunca notifica; público só recebe aviso publicado.
- `sw.js` (service worker) + `manifest.webmanifest`: dá pra instalar o
  site como aplicativo (PWA) no celular/PC.

**Limite:** o lembrete dispara com o site aberto (aba ou aplicativo
instalado aberto/minimizado). Com tudo fechado, o navegador não acorda
sozinho.

## Problema / causa / solução — site fechado (Web Push)

- **Problema:** avisar mesmo com o site totalmente fechado.
- **Causa:** isso exige Web Push: chaves VAPID + um servidor que, na
  hora certa (evento − 15/30/60 min), envia a mensagem pros aparelhos
  inscritos. Site estático (GitHub Pages/Cloudflare Pages) não roda
  esse relógio sozinho.
- **Solução preparada:** `sw.js` já trata `push` e clique; o site já
  faz a inscrição se `config.js` trouxer `window.VAPID_PUBLIC_KEY`;
  a tabela `gw_push_subscriptions` está no SQL
  `supabase/notificacoes-2026-12-30.sql`. Falta, quando o Kam autorizar:
  1. Gerar o par de chaves VAPID (pública vai no `config.js`; a privada
     fica só no servidor, nunca no site/repo).
  2. Salvar a inscrição do aparelho na tabela (endpoint + chaves).
  3. Um agendador de minuto em minuto — Supabase Edge Function com
     pg_cron ou Cloudflare Worker com Cron Trigger — lendo
     `gw_notices`/`gw_battles` e enviando pros inscritos quando faltar
     a antecedência escolhida, marcando o que já foi enviado pra não
     duplicar.

## Publicação

Aplicar `supabase/notificacoes-2026-12-30.sql` no Supabase **antes** de
subir o bundle (sem as colunas `notify_lead_minutes`, salvar aviso ou
batalha falha). Subir junto: `index.html`, bundle/CSS novos, `sw.js`,
`manifest.webmanifest`, `assets/icone-notificacao.png` e a fonte.
