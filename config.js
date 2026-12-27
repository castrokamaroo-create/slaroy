// ============================================================
// CONFIGURAÇÃO — dados do SEU projeto Supabase
// Supabase Dashboard > Project Settings > API Keys / Data API
// - SUPABASE_URL: só "https://xxxx.supabase.co" (sem /rest/v1,
//   sem barra no fim)
// - SUPABASE_ANON_KEY: a chave "Publishable key" (sb_publishable_...)
//   ou a antiga "anon public". Ela é pública por desenho — quem
//   protege os dados é o RLS do supabase/schema.sql.
// - NUNCA coloque aqui a Secret key / service_role.
// Ao atualizar o site no GitHub, MANTÉM este arquivo como está
// (com a tua URL e chave) — não sobrescreve com o do pacote.
// ============================================================
window.SUPABASE_URL = "COLE_AQUI_A_URL_DO_PROJETO";
window.SUPABASE_ANON_KEY = "COLE_AQUI_A_CHAVE_PUBLICA";
