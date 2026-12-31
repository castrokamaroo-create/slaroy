// Notificações de 15 minutos antes (mural + batalha/atividades).
//
// Como funciona hoje, sem servidor:
// - A pessoa toca em "Ativar notificações" e aceita a permissão do
//   navegador. A escolha fica salva neste aparelho (localStorage).
// - Com o site aberto (aba ou PWA instalado), um relógio agenda cada
//   aviso do mural com horário principal (event_at) e cada batalha
//   (planejada ou do calendário semanal) para disparar 15 min antes.
// - Cada lembrete dispara uma vez só por aparelho: a chave fica salva
//   e é limpa depois que o evento passa. Tag igual também faz o
//   navegador substituir em vez de duplicar.
// - Público só recebe aviso publicado (a API pública já filtra) e
//   batalha pública; rascunho do mural nunca notifica, nem pro Guerra.
//
// Limite honesto: com o site totalmente fechado, navegador nenhum
// acorda sozinho — isso exige Web Push (servidor + chaves VAPID).
// A preparação está aqui: service worker (sw.js) já trata "push" e
// clique; se config.js trouxer window.VAPID_PUBLIC_KEY, a inscrição
// push é feita e guardada. Falta o servidor que envia (ver
// NOTIFICACOES.md na raiz do pacote).

import type { State } from "./api";

export interface Reminder {
  key: string;
  title: string;
  body: string;
  at: number; // horário do evento (ms)
  leadMinutes: number; // antecedência escolhida: 15, 30 ou 60
}

export const NOTIFY_LEAD_OPTIONS = [15, 30, 60] as const;
function leadMinutes(v: unknown): number { const n = Number(v); return (NOTIFY_LEAD_OPTIONS as readonly number[]).includes(n) ? n : 15; }
const ENABLED_KEY = "slaroy-notificacoes-15min";
const FIRED_KEY = "slaroy-notificacoes-disparadas";
const PUSH_SUB_KEY = "slaroy-push-inscricao";

declare global {
  interface Window {
    VAPID_PUBLIC_KEY?: string;
  }
}

export function notificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function notificationsEnabled(): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY) === "1";
  } catch {
    return false;
  }
}

function setEnabled(on: boolean) {
  try {
    if (on) localStorage.setItem(ENABLED_KEY, "1");
    else localStorage.removeItem(ENABLED_KEY);
  } catch { /* aparelho sem storage */ }
}

function readFired(): Record<string, number> {
  try {
    const raw = localStorage.getItem(FIRED_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function markFired(key: string, at: number) {
  try {
    const fired = readFired();
    const now = Date.now();
    for (const [k, eventAt] of Object.entries(fired)) {
      if (eventAt < now - 24 * 3600000) delete fired[k];
    }
    fired[key] = at;
    localStorage.setItem(FIRED_KEY, JSON.stringify(fired));
  } catch { /* aparelho sem storage */ }
}

function fmtTime(at: number): string {
  return new Date(at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

// Monta a lista de lembretes a partir do estado já filtrado pela API:
// público recebe só aviso publicado; Guerra vê rascunho na tela, mas
// rascunho não notifica ninguém.
export function collectReminders(data: State, now = new Date()): Reminder[] {
  const reminders: Reminder[] = [];
  const horizon = now.getTime() + 14 * 24 * 3600000;

  for (const notice of data.notices) {
    if (notice.published !== 1 || !notice.eventAt) continue;
    const at = new Date(notice.eventAt).getTime();
    if (Number.isNaN(at) || at <= now.getTime() || at > horizon) continue;
    reminders.push({
      key: `aviso-${notice.id}-${at}-${leadMinutes(notice.notifyLeadMinutes)}`,
      leadMinutes: leadMinutes(notice.notifyLeadMinutes),
      title: `⏰ Faltam ${leadMinutes(notice.notifyLeadMinutes)} min — ${notice.title}`,
      body: `Começa às ${fmtTime(at)}. Toca pra abrir a Central de Guerras.`,
      at,
    });
  }

  const planned: number[] = [];
  for (const battle of data.battles) {
    if (battle.status !== "planejada" && battle.status !== "andamento") continue;
    const at = new Date(battle.startsAt).getTime();
    if (Number.isNaN(at) || at <= now.getTime() || at > horizon) continue;
    planned.push(at);
    reminders.push({
      key: `batalha-${battle.id}-${at}-${leadMinutes(battle.notifyLeadMinutes)}`,
      leadMinutes: leadMinutes(battle.notifyLeadMinutes),
      title: `⚔️ Faltam ${leadMinutes(battle.notifyLeadMinutes)} min — ${battle.title}`,
      body: `Guerra do Território às ${fmtTime(at)}. Prepara a legião!`,
      at,
    });
  }

  // Calendário semanal (qua/sáb/dom 20:00 por padrão): próximas
  // ocorrências em 14 dias, sem repetir a que já tem batalha planejada
  // no mesmo horário.
  const days = data.settings.battleDays.split(",").map((s) => Number(s.trim())).filter((n) => n >= 0 && n <= 6);
  const [h = 20, m = 0] = data.settings.battleStart.split(":").map(Number);
  for (let add = 0; add < 14 && days.length; add++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add, h, m, 0, 0);
    const at = d.getTime();
    if (!days.includes(d.getDay()) || at <= now.getTime()) continue;
    if (planned.some((p) => Math.abs(p - at) < 3600000)) continue;
    reminders.push({
      key: `calendario-${at}-15`,
      leadMinutes: 15,
      title: "⚔️ Faltam 15 min — Guerra do Território",
      body: `Batalha do calendário às ${fmtTime(at)}. Prepara a legião!`,
      at,
    });
  }

  return reminders.sort((a, b) => a.at - b.at);
}

let swRegistration: ServiceWorkerRegistration | null = null;

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  if (swRegistration) return swRegistration;
  try {
    swRegistration = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
    return swRegistration;
  } catch {
    return null;
  }
}

async function showReminder(reminder: Reminder) {
  const options: NotificationOptions = {
    body: reminder.body,
    tag: reminder.key,
    icon: "./assets/icone-poring-pin-512.png",
    badge: "./assets/icone-poring-pin-512.png",
    data: { url: "./" },
  };
  const reg = await registerServiceWorker();
  if (reg) {
    await reg.showNotification(reminder.title, options);
  } else {
    new Notification(reminder.title, options);
  }
}

// Agenda os lembretes enquanto a página/PWA estiver aberto. Retorna a
// função de limpeza. Dispara na hora se a pessoa ativar já dentro da
// janela de 15 min (e ainda não tiver recebido).
export function scheduleReminders(reminders: Reminder[]): () => void {
  if (!notificationsSupported() || Notification.permission !== "granted" || !notificationsEnabled()) {
    return () => {};
  }
  const timers: number[] = [];
  let cancelled = false;

  const arm = () => {
    if (cancelled) return;
    const fired = readFired();
    const now = Date.now();
    for (const reminder of reminders) {
      if (fired[reminder.key]) continue;
      const fireAt = reminder.at - reminder.leadMinutes * 60000;
      if (now >= reminder.at) continue; // já começou: não avisa atrasado
      if (now >= fireAt) {
        markFired(reminder.key, reminder.at);
        const mins = Math.max(1, Math.round((reminder.at - now) / 60000));
        void showReminder({
          ...reminder,
          title: reminder.title.replace(/Faltam \d+ min/, `Faltam ${mins} min`),
        }).catch(() => {});
      } else {
        // setTimeout estoura acima de ~24,8 dias; aqui o horizonte é
        // 14 dias, mas agenda em pedaços por segurança.
        const delay = Math.min(fireAt - now, 6 * 3600000);
        timers.push(window.setTimeout(arm, delay));
      }
    }
  };

  arm();
  const onVisible = () => { if (document.visibilityState === "visible") arm(); };
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", arm);
  return () => {
    cancelled = true;
    timers.forEach((t) => window.clearTimeout(t));
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("focus", arm);
  };
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

// Preparação Web Push: só roda se config.js trouxer a chave pública
// VAPID. A inscrição fica guardada neste aparelho; o envio com o site
// fechado depende do servidor descrito em NOTIFICACOES.md.
export async function subscribePushIfConfigured(): Promise<boolean> {
  const vapid = window.VAPID_PUBLIC_KEY?.trim();
  if (!vapid || !("PushManager" in window)) return false;
  const reg = await registerServiceWorker();
  if (!reg) return false;
  try {
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapid) as BufferSource,
    });
    try { localStorage.setItem(PUSH_SUB_KEY, JSON.stringify(sub.toJSON())); } catch { /* sem storage */ }
    return true;
  } catch {
    return false;
  }
}

export type EnableResult = "granted" | "denied" | "unsupported";

export async function enableNotifications(): Promise<EnableResult> {
  if (!notificationsSupported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    setEnabled(false);
    return "denied";
  }
  setEnabled(true);
  await registerServiceWorker();
  await subscribePushIfConfigured();
  return "granted";
}

export function disableNotifications() {
  setEnabled(false);
}
