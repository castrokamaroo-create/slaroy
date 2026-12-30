// Adaptador Supabase da Central de Guerras — mesma interface de ações
// do Space (getState, save*, delete*, cargo Guerra), falando REST/Auth
// direto com o projeto Supabase configurado em config.js (raiz do site).
// Sem config preenchido, mostra demonstração pública com os territórios
// e facções de referência, sem salvar nada.

import seedFactions from "./seedFactions.json";

declare global {
  interface Window {
    SUPABASE_URL?: string;
    SUPABASE_ANON_KEY?: string;
  }
}

const SUPABASE_URL = (window.SUPABASE_URL ?? "").replace(/\/+$/, "");
const SUPABASE_KEY = window.SUPABASE_ANON_KEY ?? "";
export const SUPABASE_CONFIGURED =
  /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(SUPABASE_URL) &&
  SUPABASE_KEY.length > 20 &&
  !SUPABASE_KEY.includes("COLE_AQUI");

const DEFAULT_GUIDE = [
  "ANTES DA BATALHA",
  "• Confirmar presença de todos e fechar as legiões.",
  "• Definir alvo principal, alvo secundário e plano B.",
  "• Conferir suprimentos e quem distribui.",
  "• Publicar a ordem do dia no grupo.",
  "",
  "DURANTE",
  "• Cada legião segue seu comandante e seu objetivo.",
  "• Avisar no canal quando uma cidade cair ou precisar de reforço.",
  "• Não trocar de alvo sem ordem da liderança.",
  "",
  "DEPOIS",
  "• Registrar resultado e lições no histórico.",
  "• Atualizar dono/estado das cidades no mapa.",
].join("\n");

// ---------- tipos (iguais aos do Space) ----------
export interface Access {
  isGuerra: boolean; isOwner: boolean; isMapAdmin: boolean; loggedIn: boolean;
  pendingRequest: boolean; name: string; email: string;
}
export interface Settings {
  guildName: string; kingdom: string; battleDays: string;
  battleStart: string; battleEnd: string; meetingPoint: string;
  guideText: string; noticesGuideHtml: string; seeded: number;
}
export interface Member {
  id: number; name: string; className: string; level: number | null;
  pact: string; role: string; legionId: number | null;
  availability: string; notes: string; active: number;
}
export interface Legion {
  id: number; name: string; commander: string; objective: string;
  targetTerritoryId: number | null; color: string; notes: string;
}
export interface Territory {
  id: number; name: string; level: number | null; region: string;
  owner: string; status: "nossa" | "aliada" | "inimiga" | "neutra" | "desconhecida";
  priority: number; x: number; y: number; defender: string; notes: string;
  imageData: string; imageSize: number;
}
export interface Battle {
  id: number; title: string; startsAt: string; endsAt: string;
  targetId: number | null; secondaryTargetId: number | null;
  meetingPoint: string; strategy: string; planB: string;
  status: "planejada" | "andamento" | "concluida" | "cancelada";
  result: string; lessons: string; notifyLeadMinutes: number;
}
export interface Presence {
  id: number; battleId: number; memberId: number;
  status: "confirmado" | "talvez" | "ausente"; functionName: string;
}
export interface Supply {
  id: number; name: string; quantity: number; needed: number;
  responsible: string; status: "ok" | "baixo" | "faltando";
  destinationTerritoryId: number | null; destination: string; notes: string;
}
export interface Team {
  id: number; name: string; objective: string;
  targetTerritoryId: number | null; color: string; notes: string;
}
export interface TeamSlot {
  id: number; teamId: number; memberId: number | null;
  className: string; functionName: string; sort: number;
}
export interface Diplomacy {
  id: number; name: string;
  relation: "aliada" | "neutra" | "hostil" | "nap";
  contact: string; notes: string;
}
export interface ChecklistItem {
  id: number; battleId: number; text: string; done: number; sort: number;
}
export interface MapItem {
  id: number; name: string; faction: string; icon: string;
  x: number; y: number; size: number;
}
export interface NoticeMagnet {
  id: number; imageData: string;
  x: number; y: number; size: number; rotation: number;
}
export interface Notice {
  id: number; title: string; bodyHtml: string; imageData: string;
  icon: string; eventAt: string | null; notifyLeadMinutes: number;
  authorName: string; pinned: number; published: number;
  createdAt: string; updatedAt: string;
}
export interface Faction {
  id: number; slug: string; name: string; god: string; epithet: string;
  color: string; description: string; notes: string; sort: number;
}
export interface State {
  access: Access;
  guerraMembers: Array<{ museId: string; name: string; grantedBy: string; createdAt: string }>;
  guerraRequests: Array<{ museId: string; name: string; createdAt: string }>;
  cadastrados: Array<{ id: string; email: string; nick: string; role: string; createdAt: string }>;
  settings: Settings;
  members: Member[]; legions: Legion[]; territories: Territory[];
  battles: Battle[]; presence: Presence[]; supplies: Supply[];
  teams: Team[]; teamSlots: TeamSlot[]; diplomacy: Diplomacy[];
  checklist: ChecklistItem[]; factions: Faction[]; mapItems: MapItem[]; notices: Notice[]; noticeMagnets: NoticeMagnet[];
}

// ---------- sessão ----------
interface Session {
  access_token: string; refresh_token: string; expires_at: number;
  user: { id: string; email?: string };
}
const SESSION_KEY = "guerras-supabase-session";
let session: Session | null = (() => {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch { return null; }
})();
function storeSession(s: Session | null) {
  session = s;
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch { /* aparelho sem storage */ }
}
export function currentUserId(): string | null {
  return session?.user?.id ?? null;
}

function friendlyError(data: unknown, fallback: string): Error {
  const d = (data ?? {}) as Record<string, unknown>;
  const msg = String(d.error_description ?? d.msg ?? d.message ?? d.error ?? "");
  if (/invalid login credentials/i.test(msg)) return new Error("E-mail ou senha incorretos.");
  if (/already registered|already exists/i.test(msg)) return new Error("Esse e-mail já tem cadastro — usa Entrar.");
  if (/email not confirmed/i.test(msg)) return new Error("Confirma o e-mail pelo link que o Supabase enviou e tenta de novo.");
  if (/password/i.test(msg) && /6|short|weak/i.test(msg)) return new Error("Senha muito curta — usa pelo menos 6 caracteres.");
  if (/row-level security|permission denied|violates/i.test(msg)) return new Error("Sem permissão para isso — precisa do cargo Guerra.");
  return new Error(msg || fallback);
}

async function authFetch(path: string, body?: unknown, method = "POST"): Promise<any> {
  const res = await fetch(`${SUPABASE_URL}/auth/v1${path}`, {
    method,
    headers: {
      apikey: SUPABASE_KEY,
      "Content-Type": "application/json",
      ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw friendlyError(data, "Não deu para falar com o login do Supabase.");
  return data;
}

async function ensureSession(): Promise<Session | null> {
  if (!session) return null;
  if (session.expires_at * 1000 > Date.now() + 60000) return session;
  try {
    const data = await authFetch("/token?grant_type=refresh_token", {
      refresh_token: session.refresh_token,
    });
    storeSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at ?? Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
      user: data.user ?? session.user,
    });
  } catch {
    storeSession(null);
  }
  return session;
}

function requireConfigured() {
  if (!SUPABASE_CONFIGURED) {
    throw new Error("Site em demonstração: preenche a URL e a chave do Supabase no config.js para salvar de verdade.");
  }
}

// Home/Hoje nunca bloqueia: erro em tabela protegida (ex.: 42501 sem
// cargo Guerra) vira lista vazia, nao tela de erro. Restricao e das
// abas editaveis, nao da Home.
const safeRows = (p: Promise<any>): Promise<any> => p.catch(() => []);

// ---------- REST ----------
async function rest(
  table: string,
  opts: { method?: string; query?: string; body?: unknown; prefer?: string } = {},
  retriedAnon = false,
): Promise<any> {
  requireConfigured();
  await ensureSession();
  const hadSession = Boolean(session);
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}${opts.query ? `?${opts.query}` : ""}`, {
    method: opts.method ?? "GET",
    headers: {
      apikey: SUPABASE_KEY,
      "Content-Type": "application/json",
      ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
      ...(opts.prefer ? { Prefer: opts.prefer } : {}),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { message: text }; }
  if (!res.ok) {
    // Sessão velha/inválida no aparelho não pode travar a central:
    // limpa e tenta uma vez como público.
    if (res.status === 401 && hadSession && !retriedAnon) {
      storeSession(null);
      return rest(table, opts, true);
    }
    const err = friendlyError(data, "Não deu para falar com o Supabase.");
    const code = data?.code ? ` (${data.code})` : "";
    throw new Error(`${err.message}${code}`);
  }
  return data;
}

const toSnake = (s: string) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const toCamel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
function rowToCamel<T>(row: Record<string, unknown>, defaults: Partial<T>): T {
  const out: Record<string, unknown> = { ...(defaults as Record<string, unknown>) };
  for (const [k, v] of Object.entries(row)) out[toCamel(k)] = v;
  return out as T;
}
function argsToSnake(args: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(args)) {
    if (k === "id" || v === undefined) continue;
    out[toSnake(k)] = v;
  }
  return out;
}

async function saveRow(table: string, args: { id?: number } & Record<string, unknown>): Promise<{ id: number }> {
  const body = argsToSnake(args);
  if (args.id) {
    await rest(table, { method: "PATCH", query: `id=eq.${args.id}`, body, prefer: "return=minimal" });
    return { id: args.id };
  }
  const rows = await rest(table, { method: "POST", body, prefer: "return=representation" });
  return { id: rows?.[0]?.id ?? 0 };
}
async function deleteRow(table: string, id: number): Promise<{ ok: true }> {
  await rest(table, { method: "DELETE", query: `id=eq.${id}`, prefer: "return=minimal" });
  return { ok: true };
}

// ---------- estado ----------
function demoState(): State {
  return {
    access: { isGuerra: false, isOwner: false, isMapAdmin: false, loggedIn: false, pendingRequest: false, name: "", email: "" },
    guerraMembers: [], guerraRequests: [], cadastrados: [],
    settings: {
      guildName: "-VENDETTA-", kingdom: "", battleDays: "3,6,0",
      battleStart: "20:00", battleEnd: "21:00", meetingPoint: "",
      guideText: "", noticesGuideHtml: "", seeded: 4,
    },
    members: [], legions: [],
    territories: [],
    battles: [], presence: [], supplies: [], teams: [], teamSlots: [],
    diplomacy: [], checklist: [], mapItems: [], notices: [], noticeMagnets: [],
    factions: (seedFactions as any[]).map((f, i) => ({
      id: i + 1, slug: f.slug, name: f.name, god: f.god, epithet: "",
      color: f.color, description: "", notes: "", sort: f.sort,
    })),
  };
}

async function getState(): Promise<State> {
  if (!SUPABASE_CONFIGURED) return demoState();
  await ensureSession();

  let profile: any = null;
  if (session) {
    try {
      const rows = await safeRows(rest("profiles", { query: `id=eq.${session.user.id}&select=*` }));
      profile = rows?.[0] ?? null;
    } catch {
      profile = null; // sem cargo confirmado: Home publica carrega igual
    }
  }
  const role: string = profile?.role ?? "";
  const isGuerra = role === "guerra" || role === "admin";
  const email = (profile?.email || session?.user?.email || "").toLowerCase();
  const access: Access = {
    isGuerra,
    isOwner: role === "admin",
    isMapAdmin: email === "castro.kamaroo@gmail.com",
    email,
    loggedIn: Boolean(session),
    pendingRequest: Boolean(session) && role === "general",
    name: profile?.nick || profile?.email || session?.user?.email || "",
  };

  if (!isGuerra) {
    // Público: só as views com lista branca (o resto nem sai do banco).
    const [settings, members, legions, territories, battles, presence, supplies, teams, factions, mapItems, notices, noticeMagnets] =
      await Promise.all([
        safeRows(rest("gw_public_settings", { query: "select=*" })),
        safeRows(rest("gw_public_members", { query: "select=*&order=name.asc" })),
        safeRows(rest("gw_public_legions", { query: "select=*&order=name.asc" })),
        safeRows(rest("gw_public_territories", { query: "select=*&order=name.asc" })),
        safeRows(rest("gw_public_battles", { query: "select=*" })),
        safeRows(rest("gw_public_presence", { query: "select=*" })),
        safeRows(rest("gw_public_supplies", { query: "select=*&order=name.asc" })),
        safeRows(rest("gw_public_teams", { query: "select=*&order=name.asc" })),
        safeRows(rest("gw_public_factions", { query: "select=*&order=sort.asc" })),
        safeRows(rest("gw_public_map_items", { query: "select=*&order=id.asc" })),
        safeRows(rest("gw_public_notices", { query: "select=*&order=pinned.desc,created_at.desc" })),
        safeRows(rest("gw_public_notice_magnets", { query: "select=*&order=id.asc" })),
      ]);
    const s = settings?.[0] ?? {};
    return {
      access, guerraMembers: [], guerraRequests: [], cadastrados: [],
      settings: {
        guildName: s.guild_name ?? "-VENDETTA-", kingdom: s.kingdom ?? "",
        battleDays: s.battle_days ?? "3,6,0", battleStart: s.battle_start ?? "20:00",
        battleEnd: s.battle_end ?? "21:00", meetingPoint: s.meeting_point ?? "",
        guideText: "", noticesGuideHtml: s.notices_guide_html ?? "", seeded: 4,
      },
      members: members.map((r: any) => rowToCamel<Member>(r, { pact: "", role: "", availability: "", notes: "" })),
      legions: legions.map((r: any) => rowToCamel<Legion>(r, { commander: "", notes: "" })),
      territories: territories.map((r: any) => rowToCamel<Territory>(r, { priority: 0, defender: "", notes: "", imageData: "", imageSize: 96 })),
      battles: battles.map((r: any) => rowToCamel<Battle>(r, { strategy: "", planB: "", result: "", lessons: "", notifyLeadMinutes: 15 })),
      presence: presence.map((r: any) => rowToCamel<Presence>(r, { functionName: "" })),
      supplies: supplies.map((r: any) => rowToCamel<Supply>(r, { notes: "" })),
      teams: teams.map((r: any) => rowToCamel<Team>(r, { notes: "" })),
      teamSlots: [], diplomacy: [], checklist: [],
      factions: factions.map((r: any) => rowToCamel<Faction>(r, { epithet: "", description: "", notes: "" })),
      mapItems: (mapItems ?? []).map((r: any) => rowToCamel<MapItem>(r, { name: "", faction: "", icon: "territorio", size: 56 })),
      notices: (notices ?? []).map((r: any) => rowToCamel<Notice>(r, { bodyHtml: "", imageData: "", icon: "corneta", eventAt: null, notifyLeadMinutes: 15, authorName: "", pinned: 0, published: 1, createdAt: "", updatedAt: "" })),
      noticeMagnets: (noticeMagnets ?? []).map((r: any) => rowToCamel<NoticeMagnet>(r, { imageData: "", x: 50, y: 50, size: 120, rotation: 0 })),
    };
  }

  const [settings, members, legions, territories, battles, presence, supplies, teams, teamSlots, diplomacy, checklist, factions, profiles, mapItems, notices, noticeMagnets] =
    await Promise.all([
      safeRows(rest("gw_settings", { query: "id=eq.1&select=*" })),
      safeRows(rest("gw_members", { query: "select=*&order=name.asc" })),
      safeRows(rest("gw_legions", { query: "select=*&order=name.asc" })),
      safeRows(rest("gw_territories", { query: "select=*&order=name.asc" })),
      safeRows(rest("gw_battles", { query: "select=*&order=starts_at.asc" })),
      safeRows(rest("gw_presence", { query: "select=*" })),
      safeRows(rest("gw_supplies", { query: "select=*&order=name.asc" })),
      safeRows(rest("gw_teams", { query: "select=*&order=name.asc" })),
      safeRows(rest("gw_team_slots", { query: "select=*&order=sort.asc,id.asc" })),
      safeRows(rest("gw_diplomacy", { query: "select=*&order=name.asc" })),
      safeRows(rest("gw_checklist_items", { query: "select=*&order=sort.asc,id.asc" })),
      safeRows(rest("gw_factions", { query: "select=*&order=sort.asc,name.asc" })),
      safeRows(rest("profiles", { query: "select=*&order=created_at.asc" })),
      safeRows(rest("gw_map_items", { query: "select=*&order=id.asc" })),
      safeRows(rest("gw_notices", { query: "select=*&order=pinned.desc,created_at.desc" })),
      safeRows(rest("gw_notice_magnets", { query: "select=*&order=id.asc" })),
    ]);
  const s = settings?.[0] ?? {};
  return {
    access,
    guerraMembers: profiles
      .filter((p: any) => p.role === "guerra")
      .map((p: any) => ({ museId: p.id, name: p.nick || p.email || "", grantedBy: "", createdAt: p.created_at ?? "" })),
    guerraRequests: profiles
      .filter((p: any) => p.role === "general")
      .map((p: any) => ({ museId: p.id, name: p.nick || p.email || "", createdAt: p.created_at ?? "" })),
    cadastrados: profiles.map((p: any) => ({
      id: p.id, email: p.email ?? "", nick: p.nick ?? "", role: p.role ?? "general", createdAt: p.created_at ?? "",
    })),
    settings: {
      guildName: s.guild_name ?? "-VENDETTA-", kingdom: s.kingdom ?? "",
      battleDays: s.battle_days ?? "3,6,0", battleStart: s.battle_start ?? "20:00",
      battleEnd: s.battle_end ?? "21:00", meetingPoint: s.meeting_point ?? "",
      guideText: s.guide_text ?? DEFAULT_GUIDE, noticesGuideHtml: s.notices_guide_html ?? "", seeded: s.seeded ?? 4,
    },
    members: members.map((r: any) => rowToCamel<Member>(r, {})),
    legions: legions.map((r: any) => rowToCamel<Legion>(r, {})),
    territories: territories.map((r: any) => rowToCamel<Territory>(r, { imageData: "", imageSize: 96 })),
    battles: battles.map((r: any) => rowToCamel<Battle>(r, { notifyLeadMinutes: 15 })),
    presence: presence.map((r: any) => rowToCamel<Presence>(r, {})),
    supplies: supplies.map((r: any) => rowToCamel<Supply>(r, {})),
    teams: teams.map((r: any) => rowToCamel<Team>(r, {})),
    teamSlots: teamSlots.map((r: any) => rowToCamel<TeamSlot>(r, {})),
    diplomacy: diplomacy.map((r: any) => rowToCamel<Diplomacy>(r, {})),
    checklist: checklist.map((r: any) => rowToCamel<ChecklistItem>(r, {})),
    factions: factions.map((r: any) => rowToCamel<Faction>(r, {})),
    mapItems: (mapItems ?? []).map((r: any) => rowToCamel<MapItem>(r, { name: "", faction: "", icon: "territorio", size: 56 })),
    notices: (notices ?? []).map((r: any) => rowToCamel<Notice>(r, { bodyHtml: "", imageData: "", icon: "corneta", eventAt: null, notifyLeadMinutes: 15, authorName: "", pinned: 0, published: 1, createdAt: "", updatedAt: "" })),
    noticeMagnets: (noticeMagnets ?? []).map((r: any) => rowToCamel<NoticeMagnet>(r, { imageData: "", x: 50, y: 50, size: 120, rotation: 0 })),
  };
}

export const api = {
  getState: (_args: Record<string, never>) => getState(),

  async seedReference(_args: Record<string, never>): Promise<{ seeded: boolean; count: number }> {
    requireConfigured();
    await rest("gw_factions", {
      method: "POST",
      query: "on_conflict=slug",
      body: (seedFactions as any[]).map((f) => ({
        slug: f.slug, name: f.name, god: f.god, epithet: f.epithet,
        color: f.color, description: f.description, sort: f.sort,
      })),
      prefer: "resolution=merge-duplicates,return=minimal",
    });
    await rest("gw_settings", {
      method: "PATCH", query: "id=eq.1", body: { seeded: 4 }, prefer: "return=minimal",
    });
    return { seeded: true, count: 0 };
  },

  saveFaction: (a: { id: number; name: string; god: string; epithet: string; color: string; description: string; notes: string }) =>
    saveRow("gw_factions", a).then(() => ({ ok: true as const })),
  saveSettings: async (a: { guildName: string; kingdom: string; battleDays: string; battleStart: string; battleEnd: string; meetingPoint: string; guideText: string; noticesGuideHtml?: string }) => {
    await rest("gw_settings", { method: "PATCH", query: "id=eq.1", body: argsToSnake(a), prefer: "return=minimal" });
    return { ok: true as const };
  },
  saveMember: (a: { id?: number; name: string; className: string; level: number | null; pact: string; role: string; legionId: number | null; availability: string; notes: string; active: number }) =>
    saveRow("gw_members", a),
  deleteMember: (a: { id: number }) => deleteRow("gw_members", a.id),
  saveLegion: (a: { id?: number; name: string; commander: string; objective: string; targetTerritoryId: number | null; color: string; notes: string }) =>
    saveRow("gw_legions", a),
  deleteLegion: (a: { id: number }) => deleteRow("gw_legions", a.id),
  saveTerritory: (a: { id?: number; name: string; level: number | null; region: string; owner: string; status: Territory["status"]; priority: number; x: number; y: number; defender: string; notes: string; imageData: string; imageSize: number }) =>
    saveRow("gw_territories", a),
  deleteTerritory: (a: { id: number }) => deleteRow("gw_territories", a.id),
  saveMapItem: (a: { id?: number; name: string; faction: string; icon: string; x: number; y: number; size: number }) =>
    saveRow("gw_map_items", a),
  deleteMapItem: (a: { id: number }) => deleteRow("gw_map_items", a.id),
  saveBattle: (a: { id?: number; title: string; startsAt: string; endsAt: string; targetId: number | null; secondaryTargetId: number | null; meetingPoint: string; strategy: string; planB: string; status: Battle["status"]; result: string; lessons: string; notifyLeadMinutes: number }) =>
    saveRow("gw_battles", a),
  deleteBattle: (a: { id: number }) => deleteRow("gw_battles", a.id),

  async setPresence(a: { battleId: number; memberId: number; status: Presence["status"]; functionName: string }) {
    const found = await rest("gw_presence", {
      query: `battle_id=eq.${a.battleId}&member_id=eq.${a.memberId}&select=id`,
    });
    if (found?.[0]) {
      await rest("gw_presence", {
        method: "PATCH", query: `id=eq.${found[0].id}`,
        body: { status: a.status, function_name: a.functionName }, prefer: "return=minimal",
      });
    } else {
      await rest("gw_presence", { method: "POST", body: argsToSnake(a), prefer: "return=minimal" });
    }
    return { ok: true as const };
  },
  async clearPresence(a: { battleId: number; memberId: number }) {
    await rest("gw_presence", {
      method: "DELETE",
      query: `battle_id=eq.${a.battleId}&member_id=eq.${a.memberId}`,
      prefer: "return=minimal",
    });
    return { ok: true as const };
  },

  saveNotice: (a: { id?: number; title: string; bodyHtml: string; imageData: string; icon: string; eventAt: string | null; notifyLeadMinutes: number; authorName: string; pinned: number; published: number }) =>
    saveRow("gw_notices", a),
  deleteNotice: (a: { id: number }) => deleteRow("gw_notices", a.id),
  // Imãs do mural: escrita só do admin (RLS is_map_admin no banco).
  saveNoticeMagnet: (a: { id?: number; imageData: string; x: number; y: number; size: number; rotation: number }) =>
    saveRow("gw_notice_magnets", a),
  deleteNoticeMagnet: (a: { id: number }) => deleteRow("gw_notice_magnets", a.id),
  saveSupply: (a: { id?: number; name: string; quantity: number; needed: number; responsible: string; status: Supply["status"]; destinationTerritoryId: number | null; destination: string; notes: string }) =>
    saveRow("gw_supplies", a),
  deleteSupply: (a: { id: number }) => deleteRow("gw_supplies", a.id),
  saveDiplomacy: (a: { id?: number; name: string; relation: Diplomacy["relation"]; contact: string; notes: string }) =>
    saveRow("gw_diplomacy", a),
  deleteDiplomacy: (a: { id: number }) => deleteRow("gw_diplomacy", a.id),
  saveChecklistItem: (a: { id?: number; battleId: number; text: string; done: number }) =>
    saveRow("gw_checklist_items", a),
  deleteChecklistItem: (a: { id: number }) => deleteRow("gw_checklist_items", a.id),
  saveTeam: (a: { id?: number; name: string; objective: string; targetTerritoryId: number | null; color: string; notes: string }) =>
    saveRow("gw_teams", a),
  deleteTeam: (a: { id: number }) => deleteRow("gw_teams", a.id),
  async saveTeamSlot(a: { id?: number; teamId: number; memberId: number | null; className: string; functionName: string }) {
    if (a.id) return saveRow("gw_team_slots", a);
    const siblings = await rest("gw_team_slots", { query: `team_id=eq.${a.teamId}&select=sort` });
    const sort = (siblings ?? []).reduce((max: number, s: any) => Math.max(max, s.sort ?? 0), 0) + 1;
    return saveRow("gw_team_slots", { ...a, sort } as any);
  },
  deleteTeamSlot: (a: { id: number }) => deleteRow("gw_team_slots", a.id),

  async requestGuerraAccess(a: { nick?: string }) {
    requireConfigured();
    await ensureSession();
    if (!session) throw new Error("Entra ou cadastra-se no Login do General primeiro.");
    const rows = await rest("profiles", {
      method: "PATCH",
      query: `id=eq.${session.user.id}`,
      body: { nick: a.nick?.trim() ?? "", role: "general" },
      prefer: "return=representation",
    });
    if (!rows?.length) {
      await rest("profiles", {
        method: "POST",
        body: { id: session.user.id, email: session.user.email ?? "", nick: a.nick?.trim() ?? "", role: "general" },
        prefer: "return=minimal",
      });
    }
    return { ok: true as const };
  },
  async grantGuerraAccess(a: { museId: string; name: string }) {
    await rest("profiles", {
      method: "PATCH", query: `id=eq.${a.museId}`,
      body: { role: "guerra" }, prefer: "return=minimal",
    });
    return { ok: true as const };
  },
  async deleteProfile(a: { museId: string }) {
    await rest("profiles", { method: "DELETE", query: `id=eq.${a.museId}`, prefer: "return=minimal" });
    return { ok: true as const };
  },
  async revokeGuerraAccess(a: { museId: string }) {
    await rest("profiles", {
      method: "PATCH", query: `id=eq.${a.museId}`,
      body: { role: "recusado" }, prefer: "return=minimal",
    });
    return { ok: true as const };
  },

  // Login do General (Supabase Auth por e-mail/senha)
  async authSignUp(a: { email: string; password: string; nick: string }): Promise<{ needsConfirm: boolean }> {
    requireConfigured();
    const data = await authFetch("/signup", {
      email: a.email.trim(), password: a.password, data: { nick: a.nick.trim() },
    });
    if (data.access_token) {
      storeSession({
        access_token: data.access_token, refresh_token: data.refresh_token,
        expires_at: data.expires_at ?? Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
        user: data.user,
      });
      return { needsConfirm: false };
    }
    return { needsConfirm: true };
  },
  async authSignIn(a: { email: string; password: string }): Promise<{ ok: true }> {
    requireConfigured();
    const data = await authFetch("/token?grant_type=password", {
      email: a.email.trim(), password: a.password,
    });
    storeSession({
      access_token: data.access_token, refresh_token: data.refresh_token,
      expires_at: data.expires_at ?? Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
      user: data.user,
    });
    return { ok: true };
  },
  async authSignOut(): Promise<{ ok: true }> {
    try { if (session && SUPABASE_CONFIGURED) await authFetch("/logout", {}); } catch { /* sai local mesmo assim */ }
    storeSession(null);
    return { ok: true };
  },
};

export type ApiResponse<T, K extends keyof T> = T[K] extends (...args: any[]) => Promise<infer R> ? R : never;
