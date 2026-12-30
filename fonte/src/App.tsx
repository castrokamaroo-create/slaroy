import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle, Bell, BellOff, Bold, CalendarDays, Castle, Check, ChevronLeft, ChevronRight, ClipboardCopy, Crosshair, Crown, Eraser, Flag,
  Heading2, ImagePlus, Italic, Link2, List, ListOrdered, Pilcrow, Pin, Quote, Underline,
  Handshake, History, Map as MapIcon, MonitorSmartphone, Moon, Package, Pencil, Plus, ScrollText, Sun,
  Maximize, Settings as SettingsIcon, Shield, Swords, Trash2, Users, UsersRound, X, ZoomIn, ZoomOut,
} from "lucide-react";
import { api, currentUserId, SUPABASE_CONFIGURED, type ApiResponse } from "./api";
import {
  collectReminders, disableNotifications, enableNotifications,
  notificationsEnabled, notificationsSupported, registerServiceWorker, scheduleReminders,
} from "./notifications";
import { factionImages } from "./factionImages";

// Versão GitHub Pages + Supabase: sem os atributos gerados do Space,
// os campos usam só os atributos escritos aqui mesmo.
const FIELDS: any = new Proxy({}, { get: () => new Proxy({}, { get: () => ({}) }) });
import mapaBase from "./assets/mapa-base-reinos-4k.webp";
import guerraDoTerritorio from "./assets/guerra-do-territorio.png";
import logoYggdrasil from "./assets/logo-ragnarok-yggdrasil-transparente.png";
// Ícones das classes recortados dos prints enviados pelo usuário
// (fundo removido; Bardo e Odalisca são classes distintas).
import iconeCavaleiro from "./assets/classes/cavaleiro.png";
import iconeTemplario from "./assets/classes/templario.png";
import iconeSacerdote from "./assets/classes/sacerdote.png";
import iconeMonge from "./assets/classes/monge.png";
import iconeBruxo from "./assets/classes/bruxo.png";
import iconeSabio from "./assets/classes/sabio.png";
import iconeCacador from "./assets/classes/cacador.png";
import iconeBardo from "./assets/classes/bardo.png";
import iconeOdalisca from "./assets/classes/odalisca.png";
import iconeAssassino from "./assets/classes/assassino.png";
import iconeArruaceiro from "./assets/classes/arruaceiro.png";
import iconeFerreiro from "./assets/classes/ferreiro.png";
import iconeAlquimista from "./assets/classes/alquimista.png";
// Ícones do mural enviados pelo Kam (30/12), recortados com fundo
// transparente: corneta = geral, poring = guerra, mão = suprimentos.
import iconeAvisoCorneta from "./assets/avisos/icone-corneta.webp";
import iconeAvisoPoring from "./assets/avisos/icone-poring.webp";
import iconeAvisoMao from "./assets/avisos/icone-mao.webp";

type State = ApiResponse<typeof api, "getState">;
type Member = State["members"][number];
type Legion = State["legions"][number];
type Territory = State["territories"][number];
type Battle = State["battles"][number];
type Supply = State["supplies"][number];
type Team = State["teams"][number];
type TeamSlot = State["teamSlots"][number];
type Diplomacy = State["diplomacy"][number];
type Faction = State["factions"][number];
type MapItem = State["mapItems"][number];
type Notice = State["notices"][number];
type NoticeMagnet = State["noticeMagnets"][number];

type Tab = "hoje" | "general" | "cadastrados" | "mapa" | "faccoes" | "batalhas" | "cla" | "legioes" | "equipes" | "suprimentos" | "diplomacia" | "historico" | "guia";

const HOJE_TAB: { id: Tab; label: string; icon: ReactNode } = {
  id: "hoje", label: "Hoje", icon: <Swords size={17} />,
};

const TABS: Array<{ id: Tab; label: string; icon: ReactNode }> = [
  HOJE_TAB,
  { id: "mapa", label: "Mapa", icon: <MapIcon size={17} /> },
  { id: "faccoes", label: "Facções", icon: <Flag size={17} /> },
  { id: "batalhas", label: "Batalhas", icon: <CalendarDays size={17} /> },
  { id: "cla", label: "Clã", icon: <Users size={17} /> },
  { id: "legioes", label: "Legiões", icon: <Shield size={17} /> },
  { id: "equipes", label: "Equipes", icon: <UsersRound size={17} /> },
  { id: "suprimentos", label: "Suprimentos", icon: <Package size={17} /> },
  { id: "diplomacia", label: "Diplomacia", icon: <Handshake size={17} /> },
  { id: "historico", label: "Histórico", icon: <History size={17} /> },
  { id: "guia", label: "Guia e ajustes", icon: <ScrollText size={17} /> },
];

// Login do General: ao lado do Hoje na versão pública e no fim do
// menu na versão de quem tem o cargo Guerra.
const GENERAL_TAB: { id: Tab; label: string; icon: ReactNode } = {
  id: "general", label: "Login do General", icon: <Crown size={17} />,
};

// Cadastrados: só quem tem Guerra/admin ve (todos os cadastros,
// dar/tirar tag e excluir). Publico e general sem tag nao veem.
const CADASTRADOS_TAB: { id: Tab; label: string; icon: ReactNode } = {
  id: "cadastrados", label: "Cadastrados", icon: <Users size={17} />,
};

const STATUS_LABEL: Record<Territory["status"], string> = {
  nossa: "Nossa", aliada: "Aliada", inimiga: "Inimiga", neutra: "Neutra", desconhecida: "A confirmar",
};
const STATUS_COLOR: Record<Territory["status"], string> = {
  nossa: "#3d8b40", aliada: "#3574b8", inimiga: "#c93a36", neutra: "#5b8db8", desconhecida: "#546e85",
};
const BATTLE_STATUS: Record<Battle["status"], string> = {
  planejada: "Planejada", andamento: "Em andamento", concluida: "Concluída", cancelada: "Cancelada",
};
const DAY_NAMES = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
// Classes do jogo com o ícone de cada uma (prints do usuário).
// Bardo e Odalisca são classes distintas, cada uma com seu ícone.
const CLASSES: Array<{ name: string; icon: string }> = [
  { name: "Cavaleiro", icon: iconeCavaleiro },
  { name: "Templário", icon: iconeTemplario },
  { name: "Sacerdote", icon: iconeSacerdote },
  { name: "Monge", icon: iconeMonge },
  { name: "Bruxo", icon: iconeBruxo },
  { name: "Sábio", icon: iconeSabio },
  { name: "Caçador", icon: iconeCacador },
  { name: "Bardo", icon: iconeBardo },
  { name: "Odalisca", icon: iconeOdalisca },
  { name: "Assassino", icon: iconeAssassino },
  { name: "Arruaceiro", icon: iconeArruaceiro },
  { name: "Ferreiro", icon: iconeFerreiro },
  { name: "Alquimista", icon: iconeAlquimista },
];

function normalizeClass(name: string): string {
  return name.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

function terrainEmoji(icon?: string): string {
  return ({ cidade: "🏰", territorio: "⛺", ponte: "🛣️", trono: "🌳" } as Record<string,string>)[icon ?? ""] ?? "⛺";
}
// Evoluções mostradas na lista do clã usam o ícone da classe base.
const CLASS_ALIASES: Record<string, string> = {
  "lorde cavaleiro": "Cavaleiro",
  paladino: "Templário",
  "sumo sacerdote": "Sacerdote",
  campeao: "Monge",
  professor: "Sábio",
  sniper: "Caçador",
  palhaco: "Bardo",
  cigana: "Odalisca",
  "assassino cruzado": "Assassino",
  desordeiro: "Arruaceiro",
  "mestre ferreiro": "Ferreiro",
  criador: "Alquimista",
};

function classIcon(className: string): string | null {
  const base = CLASS_ALIASES[normalizeClass(className)] ?? className;
  const found = CLASSES.find((c) => normalizeClass(c.name) === normalizeClass(base));
  return found?.icon ?? null;
}

// Ícone da classe; sem ícone conhecido (classe escrita à mão), mostra
// um losango neutro com a inicial para a linha não desalinhar.
function ClassIcon({ className, size = 30 }: { className: string; size?: number }) {
  const icon = classIcon(className);
  if (icon) {
    return (
      <img
        src={icon}
        alt={className ? `Ícone da classe ${className}` : ""}
        width={size}
        height={size}
        draggable={false}
        className="shrink-0"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="flex shrink-0 rotate-45 items-center justify-center rounded-[22%] border border-[var(--border)] bg-[var(--surface2)] text-[var(--dim)]"
      style={{ width: size * 0.78, height: size * 0.78, margin: size * 0.11, fontSize: size * 0.42 }}
    >
      <span className="-rotate-45 font-bold">{(className.trim()[0] ?? "?").toUpperCase()}</span>
    </span>
  );
}

// Marcador do territorio: losango limpo com o nivel dentro.
// Imagens dos locais foram retiradas a pedido do Kam; quem coloca
// imagem no mapa e ele, manualmente, pelos itens do mapa.
function TerritoryThumb({ territory, width = 64 }: { territory: Territory; width?: number }) {
  if (territory.imageData) {
    return <img src={territory.imageData} alt="" draggable={false} className="shrink-0 object-contain drop-shadow" style={{ width, maxHeight: width }} />;
  }
  const size = Math.round(width * 0.75);
  return (
    <span
      aria-hidden
      className="flex shrink-0 rotate-45 items-center justify-center rounded-[22%] border-2 font-black text-white shadow-md"
      style={{
        width: size * 0.78, height: size * 0.78, margin: size * 0.11,
        background: "#334155",
        borderColor: territory.priority >= 2 ? "#7fe7ff" : "rgba(255,255,255,.85)",
        fontSize: Math.max(11, size * 0.36),
      }}
    >
      <span className="-rotate-45">{territory.level ?? "?"}</span>
    </span>
  );
}

// Facção pelo nome do reino (territories.region, settings.kingdom e
// diplomacia casam com factions.name).
function factionByName(data: State, name: string): Faction | null {
  const wanted = normalizeClass(name);
  return data.factions.find((f) => normalizeClass(f.name) === wanted) ?? null;
}

// Bandeira da facção em miniatura (recorte do print do reino), com a
// borda na cor oficial dela. Sem imagem (slug novo), cai para um
// losango na cor da facção.
function FactionBanner({ faction, height = 30 }: { faction: Faction; height?: number }) {
  const img = factionImages(faction.slug);
  const width = Math.round(height * 0.74);
  if (!img) {
    return (
      <span
        aria-hidden
        className="inline-block shrink-0 rotate-45 rounded-[22%]"
        style={{ width: height * 0.62, height: height * 0.62, margin: height * 0.19, background: faction.color }}
      />
    );
  }
  return (
    <img
      src={img.bandeira}
      alt={`Bandeira de ${faction.name}`}
      width={width}
      height={height}
      draggable={false}
      loading="lazy"
      className="shrink-0 object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]"
      style={{ width, height }}
    />
  );
}

// Destino com o marcador limpo do local (legiões, equipes, alvos).
function TerritoryTarget({ data, id, width = 56 }: { data: State; id: number | null; width?: number }) {
  const t = id ? data.territories.find((x) => x.id === id) : undefined;
  const item = id ? data.mapItems.find((x) => x.id === id) : undefined;
  if (!t && item) return <span className="inline-flex min-w-0 items-center gap-2 align-middle"><span aria-hidden className="shrink-0">{terrainEmoji(item.icon)}</span><strong className="min-w-0 break-words">{item.name}</strong>{item.faction ? <span className="text-[var(--dim)]">{item.faction}</span> : null}</span>;
  if (!t) return <span className="text-[var(--dim)]">sem destino definido</span>;
  return (
    <span className="inline-flex min-w-0 items-center gap-2 align-middle">
      <span aria-hidden className="flex shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-white shadow-sm" style={{ width: Math.max(28, width * 0.55), height: Math.max(28, width * 0.55), fontSize: Math.max(17, width * 0.34) }}>{terrainEmoji(item?.icon)}</span>
      <strong className="min-w-0 break-words">{t.name}</strong>
      {t.level ? <span className="text-[var(--dim)]">Nv. {t.level}</span> : null}
    </span>
  );
}

// Escolha de classe pelos ícones (grade tocável). allowAny adiciona a
// opção "Qualquer classe" (vaga livre), usada nas equipes.
function ClassPicker({ value, onChange, allowAny = false, ariaLabel }: {
  value: string;
  onChange: (name: string) => void;
  allowAny?: boolean;
  ariaLabel: string;
}) {
  const options = allowAny ? [{ name: "", icon: "" }, ...CLASSES] : CLASSES;
  return (
    <div role="group" aria-label={ariaLabel} className="flex flex-wrap gap-1.5">
      {options.map((c) => {
        const selected = normalizeClass(value) === normalizeClass(c.name) && (c.name !== "" || value === "");
        return (
          <button
            key={c.name || "qualquer"}
            type="button"
            aria-pressed={selected}
            aria-label={c.name || "Qualquer classe"}
            title={c.name || "Qualquer classe"}
            onClick={() => onChange(selected && !allowAny ? "" : c.name)}
            className={`flex !min-h-11 flex-col items-center gap-0.5 rounded-xl border px-2 py-1.5 text-[11px] font-medium leading-tight transition-colors ${
              selected
                ? "border-[var(--accent)] bg-[var(--surface2)] text-[var(--text)] shadow-[0_0_12px_var(--glow-soft)]"
                : "border-[var(--border)] text-[var(--dim)]"
            }`}
          >
            {c.icon ? (
              <img src={c.icon} alt="" width={34} height={34} draggable={false} style={{ width: 34, height: 34 }} />
            ) : (
              <span aria-hidden className="flex items-center justify-center text-lg" style={{ width: 34, height: 34 }}>✦</span>
            )}
            {c.name || "Qualquer"}
          </button>
        );
      })}
    </div>
  );
}

function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function nextWeekly(settings: State["settings"], now: Date): Date | null {
  const days = settings.battleDays.split(",").map((s) => Number(s.trim())).filter((n) => n >= 0 && n <= 6);
  if (!days.length) return null;
  const [h = 20, m = 0] = settings.battleStart.split(":").map(Number);
  for (let add = 0; add < 8; add++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add, h, m, 0, 0);
    if (days.includes(d.getDay()) && d.getTime() > now.getTime()) return d;
  }
  return null;
}

function countdownLabel(target: Date, now: Date): string {
  const diff = target.getTime() - now.getTime();
  if (diff <= 0) return "agora";
  const mins = Math.floor(diff / 60000);
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d > 0) return `em ${d}d ${h}h`;
  if (h > 0) return `em ${h}h ${m}min`;
  return `em ${m}min`;
}

function Btn({ children, onClick, variant = "ghost", ariaLabel, disabled, type = "button" }: {
  children: ReactNode; onClick?: () => void; variant?: "primary" | "ghost" | "danger" | "chip" | "chipOn";
  ariaLabel?: string; disabled?: boolean; type?: "button" | "submit";
}) {
  const base = "inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors disabled:opacity-50";
  const styles = {
    primary: "bg-[var(--accent)] text-[var(--on-accent)] shadow-[0_0_18px_var(--glow)]",
    ghost: "border border-[var(--border)] text-[var(--text)] bg-[var(--surface)]",
    danger: "border border-[var(--danger)] text-[var(--danger)] bg-transparent",
    chip: "border border-[var(--border)] text-[var(--dim)] bg-[var(--surface)] !min-h-9 px-2.5 py-1 text-[13px]",
    chipOn: "border border-[var(--accent)] text-[var(--on-accent)] bg-[var(--accent)] !min-h-9 px-2.5 py-1 text-[13px]",
  }[variant];
  return (
    <button type={type} aria-label={ariaLabel} disabled={disabled} onClick={onClick} className={`${base} ${styles}`}>
      {children}
    </button>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[13px] font-medium text-[var(--dim)]">{label}</span>
      {children}
    </label>
  );
}

function Panel({ title, children, action }: { title?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="panel-ice min-w-0 rounded-2xl border border-[var(--border)] p-3 sm:p-4">
      {(title || action) && (
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 sm:mb-3">
          {title && <h2 className="font-display min-w-0 text-base font-bold uppercase leading-tight tracking-wide sm:text-lg sm:tracking-wider"><span aria-hidden className="mr-1.5 text-[var(--accent)]">◆</span>{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

function Empty({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-[var(--border)] p-5 text-center">
      <p className="text-sm text-[var(--dim)]">{text}</p>
      {action && <div className="mt-3 flex justify-center">{action}</div>}
    </div>
  );
}

type ThemePref = "claro" | "escuro" | "sistema";

// A pedido do Kam, o site SEMPRE abre no tema claro — independente
// do sistema ou de escolha anterior. Trocar no seletor vale só
// durante a visita; ao reabrir, volta para o claro.
function initialThemePref(): ThemePref {
  return "claro";
}

function useTheme() {
  const [pref, setPref] = useState<ThemePref>(initialThemePref);
  const [systemDark, setSystemDark] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const resolved = pref === "sistema" ? (systemDark ? "dark" : "light") : pref === "claro" ? "light" : "dark";
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = resolved;
  }, [resolved]);
  const choose = (next: ThemePref) => {
    setPref(next); // só nesta visita: reabrir volta para o claro
  };
  return { pref, choose };
}

function ThemeToggle({ pref, choose }: { pref: ThemePref; choose: (p: ThemePref) => void }) {
  const options: Array<{ id: ThemePref; label: string; icon: ReactNode }> = [
    { id: "claro", label: "Tema claro", icon: <Sun size={15} /> },
    { id: "escuro", label: "Tema escuro", icon: <Moon size={15} /> },
    { id: "sistema", label: "Tema do sistema", icon: <MonitorSmartphone size={15} /> },
  ];
  return (
    <div
      role="group"
      aria-label="Tema da central"
      className="absolute right-3 top-3 z-10 flex rounded-full border border-[var(--border)] bg-[var(--surface)]/85 p-1 backdrop-blur"
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-label={o.label}
          aria-pressed={pref === o.id}
          title={o.label}
          onClick={() => choose(o.id)}
          className={`inline-flex !min-h-8 items-center gap-1 rounded-full px-2.5 py-1 text-[13px] font-medium transition-colors ${
            pref === o.id
              ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-[0_0_12px_var(--glow)]"
              : "text-[var(--dim)]"
          }`}
        >
          {o.icon}
          <span className="hidden sm:inline">{o.id === "sistema" ? "Sistema" : o.id === "claro" ? "Claro" : "Escuro"}</span>
        </button>
      ))}
    </div>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const theme = useTheme();
  const [tab, setTab] = useState<Tab>("hoje");
  const [mapRegion, setMapRegion] = useState<string>("todas");
  const [now, setNow] = useState(() => new Date());
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 20000);
    return () => clearInterval(t);
  }, []);

  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const onError = (e: unknown) => setNotice(e instanceof Error ? e.message : "Não deu para salvar. Tenta de novo.");
  const done = (msg: string) => () => { setNotice(msg); invalidate(); };

  const seed = useMutation({ mutationFn: () => api.seedReference({}), onSuccess: done("Facções dos reinos carregadas."), onError });
  const saveFaction = useMutation({ mutationFn: (a: Parameters<typeof api.saveFaction>[0]) => api.saveFaction(a), onSuccess: done("Facção salva."), onError });
  const saveSettings = useMutation({ mutationFn: (a: Parameters<typeof api.saveSettings>[0]) => api.saveSettings(a), onSuccess: done("Ajustes salvos."), onError });
  const saveMember = useMutation({ mutationFn: (a: Parameters<typeof api.saveMember>[0]) => api.saveMember(a), onSuccess: done("Membro salvo."), onError });
  const deleteMember = useMutation({ mutationFn: (id: number) => api.deleteMember({ id }), onSuccess: done("Membro removido."), onError });
  const saveLegion = useMutation({ mutationFn: (a: Parameters<typeof api.saveLegion>[0]) => api.saveLegion(a), onSuccess: done("Legião salva."), onError });
  const deleteLegion = useMutation({ mutationFn: (id: number) => api.deleteLegion({ id }), onSuccess: done("Legião removida."), onError });
  const saveTerritory = useMutation({ mutationFn: (a: Parameters<typeof api.saveTerritory>[0]) => api.saveTerritory(a), onSuccess: done("Território salvo."), onError });
  const deleteTerritory = useMutation({ mutationFn: (id: number) => api.deleteTerritory({ id }), onSuccess: done("Território removido."), onError });
  const saveMapItem = useMutation({ mutationFn: (a: Parameters<typeof api.saveMapItem>[0]) => api.saveMapItem(a), onSuccess: done("Terreno salvo."), onError });
  const deleteMapItem = useMutation({ mutationFn: (id: number) => api.deleteMapItem({ id }), onSuccess: done("Terreno removido."), onError });
  const saveBattle = useMutation({ mutationFn: (a: Parameters<typeof api.saveBattle>[0]) => api.saveBattle(a), onSuccess: done("Batalha salva."), onError });
  const deleteBattle = useMutation({ mutationFn: (id: number) => api.deleteBattle({ id }), onSuccess: done("Batalha removida."), onError });
  const setPresence = useMutation({ mutationFn: (a: Parameters<typeof api.setPresence>[0]) => api.setPresence(a), onSuccess: invalidate, onError });
  const clearPresence = useMutation({ mutationFn: (a: Parameters<typeof api.clearPresence>[0]) => api.clearPresence(a), onSuccess: invalidate, onError });
  const saveNotice = useMutation({ mutationFn: (a: Parameters<typeof api.saveNotice>[0]) => api.saveNotice(a), onSuccess: done("Aviso salvo."), onError });
  const deleteNotice = useMutation({ mutationFn: (id: number) => api.deleteNotice({ id }), onSuccess: done("Aviso excluído."), onError });
  const saveNoticeMagnet = useMutation({ mutationFn: (a: Parameters<typeof api.saveNoticeMagnet>[0]) => api.saveNoticeMagnet(a), onSuccess: done("Imã salvo."), onError });
  const deleteNoticeMagnet = useMutation({ mutationFn: (id: number) => api.deleteNoticeMagnet({ id }), onSuccess: done("Imã removido."), onError });
  const saveSupply = useMutation({ mutationFn: (a: Parameters<typeof api.saveSupply>[0]) => api.saveSupply(a), onSuccess: done("Suprimento salvo."), onError });
  const deleteSupply = useMutation({ mutationFn: (id: number) => api.deleteSupply({ id }), onSuccess: done("Suprimento removido."), onError });
  const saveDiplomacy = useMutation({ mutationFn: (a: Parameters<typeof api.saveDiplomacy>[0]) => api.saveDiplomacy(a), onSuccess: done("Relação salva."), onError });
  const deleteDiplomacy = useMutation({ mutationFn: (id: number) => api.deleteDiplomacy({ id }), onSuccess: done("Relação removida."), onError });
  const saveChecklist = useMutation({ mutationFn: (a: Parameters<typeof api.saveChecklistItem>[0]) => api.saveChecklistItem(a), onSuccess: invalidate, onError });
  const deleteChecklist = useMutation({ mutationFn: (id: number) => api.deleteChecklistItem({ id }), onSuccess: invalidate, onError });
  const saveTeam = useMutation({ mutationFn: (a: Parameters<typeof api.saveTeam>[0]) => api.saveTeam(a), onSuccess: done("Equipe salva."), onError });
  const deleteTeam = useMutation({ mutationFn: (id: number) => api.deleteTeam({ id }), onSuccess: done("Equipe removida."), onError });
  const saveTeamSlot = useMutation({ mutationFn: (a: Parameters<typeof api.saveTeamSlot>[0]) => api.saveTeamSlot(a), onSuccess: invalidate, onError });
  const deleteTeamSlot = useMutation({ mutationFn: (id: number) => api.deleteTeamSlot({ id }), onSuccess: invalidate, onError });
  const requestGuerra = useMutation({ mutationFn: (nick: string) => api.requestGuerraAccess({ nick }), onSuccess: done("Cadastro de General registrado. O dono ou quem tem a tag Guerra aprova no Login do General."), onError });
  const grantGuerra = useMutation({ mutationFn: (a: Parameters<typeof api.grantGuerraAccess>[0]) => api.grantGuerraAccess(a), onSuccess: done("Cargo Guerra concedido."), onError });
  const revokeGuerra = useMutation({ mutationFn: (museId: string) => api.revokeGuerraAccess({ museId }), onSuccess: done("Cargo Guerra removido."), onError });
  const deleteProfile = useMutation({ mutationFn: (museId: string) => api.deleteProfile({ museId }), onSuccess: done("Cadastro excluído."), onError });
  const authSignIn = useMutation({ mutationFn: (a: Parameters<typeof api.authSignIn>[0]) => api.authSignIn(a), onSuccess: done("Login feito. Bem-vindo, General."), onError });
  const authSignUp = useMutation({
    mutationFn: (a: Parameters<typeof api.authSignUp>[0]) => api.authSignUp(a),
    onSuccess: (r) => { setNotice(r.needsConfirm ? "Cadastro feito — confirma o e-mail pelo link do Supabase e depois entra." : "Cadastro de General registrado. O dono ou quem tem a tag Guerra aprova no Login do General."); invalidate(); },
    onError,
  });
  const authSignOut = useMutation({ mutationFn: () => api.authSignOut(), onSuccess: done("Você saiu. O público continua vendo só o Hoje."), onError });

  const data = state.data;

  // Atualiza a referência de territórios e facções uma vez (mapa base
  // dos 6 reinos + prints das facções), sem apagar dono/estado nem
  // observações já marcados pela liderança.
  const seedMutate = seed.mutate;
  const seededVersion = data?.settings.seeded;
  useEffect(() => {
    if (data?.access.isGuerra && seededVersion !== undefined && seededVersion < 4) seedMutate();
  }, [data?.access.isGuerra, seededVersion, seedMutate]);

  // Público normal só vê o Hoje; as demais áreas são do cargo Guerra.
  const isGuerra = data?.access.isGuerra ?? false;
  useEffect(() => {
    if (data && !isGuerra && tab !== "hoje" && tab !== "general") setTab("hoje");
  }, [data, isGuerra, tab]);

  // Notificações 15/30/60 min antes (mural publicado + batalhas):
  // agenda enquanto o site/PWA estiver aberto, sem duplicar.
  const remindersKey = data ? JSON.stringify(collectReminders(data).map((r) => r.key)) : "";
  useEffect(() => {
    void registerServiceWorker();
    if (!data) return;
    return scheduleReminders(collectReminders(data));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remindersKey]);

  const nextBattle = useMemo(() => {
    if (!data) return null;
    return data.battles.find(
      (b) => (b.status === "planejada" || b.status === "andamento") && new Date(b.startsAt).getTime() > now.getTime() - 3 * 3600000,
    ) ?? null;
  }, [data, now]);

  if (state.isPending) {
    return (
      <div className="ragna-bg min-h-screen text-[var(--text)]">
        <p className="p-6 text-center text-[var(--dim)]">Abrindo a mesa de guerra…</p>
      </div>
    );
  }
  if (state.error || !data) {
    return (
      <div className="ragna-bg min-h-screen text-[var(--text)]">
        <div className="p-6 text-center">
          <p className="mb-3">Não deu para carregar a central de guerra.</p>
          {state.error instanceof Error && state.error.message && (
            <p className="mx-auto mb-3 max-w-xl break-words text-sm text-[var(--dim)]">{state.error.message}</p>
          )}
          <div className="flex flex-wrap justify-center gap-2">
            <Btn variant="primary" onClick={() => state.refetch()}>Tentar de novo</Btn>
            <Btn onClick={() => window.location.reload()}>Recarregar a página</Btn>
          </div>
        </div>
      </div>
    );
  }

  const ctx: Ctx = {
    data, now, nextBattle, go: setTab,
    isGuerra, isMapAdmin: data.access.isMapAdmin,
    present: [],
    youId: currentUserId(),
    requestGuerra: (nick: string) => requestGuerra.mutate(nick),
    grantGuerra: (a) => grantGuerra.mutate(a),
    revokeGuerra: (museId) => revokeGuerra.mutate(museId),
    deleteProfile: (museId) => deleteProfile.mutate(museId),
    authSignIn: (a) => authSignIn.mutate(a),
    authSignUp: (a) => authSignUp.mutate(a),
    authSignOut: () => authSignOut.mutate(),
    openRegion: (region: string) => { setMapRegion(region); setTab("mapa"); },
    seed: () => seed.mutate(),
    saveFaction: (a) => saveFaction.mutate(a),
    saveSettings: (a) => saveSettings.mutate(a),
    saveMember: (a) => saveMember.mutate(a),
    deleteMember: (id) => deleteMember.mutate(id),
    saveLegion: (a) => saveLegion.mutate(a),
    deleteLegion: (id) => deleteLegion.mutate(id),
    saveTerritory: (a) => saveTerritory.mutate(a),
    deleteTerritory: (id) => deleteTerritory.mutate(id),
    saveMapItem: (a) => saveMapItem.mutate(a),
    deleteMapItem: (id) => deleteMapItem.mutate(id),
    saveBattle: (a) => saveBattle.mutate(a),
    deleteBattle: (id) => deleteBattle.mutate(id),
    setPresence: (a) => setPresence.mutate(a),
    clearPresence: (a) => clearPresence.mutate(a),
    saveNotice: (a) => saveNotice.mutate(a),
    deleteNotice: (id) => deleteNotice.mutate(id),
    saveNoticeMagnet: (a) => saveNoticeMagnet.mutate(a),
    deleteNoticeMagnet: (id) => deleteNoticeMagnet.mutate(id),
    saveSupply: (a) => saveSupply.mutate(a),
    deleteSupply: (id) => deleteSupply.mutate(id),
    saveDiplomacy: (a) => saveDiplomacy.mutate(a),
    deleteDiplomacy: (id) => deleteDiplomacy.mutate(id),
    saveChecklist: (a) => saveChecklist.mutate(a),
    deleteChecklist: (id) => deleteChecklist.mutate(id),
    saveTeam: (a) => saveTeam.mutate(a),
    deleteTeam: (id) => deleteTeam.mutate(id),
    saveTeamSlot: (a) => saveTeamSlot.mutate(a),
    deleteTeamSlot: (id) => deleteTeamSlot.mutate(id),
    notify: setNotice,
  };

  return (
    <div className="ragna-bg min-h-screen text-[var(--text)]">
      <header className="hero-ice relative px-4 pb-2 pt-2 text-center">
        <ThemeToggle pref={theme.pref} choose={theme.choose} />
        <img
          src={logoYggdrasil}
          alt="Ragnarok: Yggdrasil"
          className="logo-transparente mx-auto block h-24 w-auto max-w-full sm:h-44"
          draggable={false}
        />
        <p className="text-[11px] font-semibold uppercase leading-snug tracking-[0.18em] text-[var(--accent2)] sm:text-[13px] sm:tracking-[0.3em]">
          Guerra do Território · Central de guerra
        </p>
        <h1 className="font-display ice-glow break-words text-[32px] font-extrabold uppercase leading-none tracking-wide text-[var(--text)] sm:text-5xl sm:tracking-widest">
          {data.settings.guildName}
        </h1>
        {data.settings.kingdom && (() => {
          const kingdomFaction = factionByName(data, data.settings.kingdom);
          return (
            <p className="mt-1 flex items-center justify-center gap-2 text-sm text-[var(--dim)]">
              {kingdomFaction && <FactionBanner faction={kingdomFaction} height={34} />}
              <span>
                Reino:{" "}
                <span className="font-faction text-xl" style={{ color: kingdomFaction?.color }}>
                  {data.settings.kingdom}
                </span>
                {kingdomFaction?.god ? <span> · {kingdomFaction.god}</span> : null}
              </span>
            </p>
          );
        })()}
        {isGuerra && (
          <p className="mt-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)] bg-[var(--surface2)] px-3 py-1 text-xs font-semibold text-[var(--accent)]">
              <Shield size={13} /> Cargo Guerra{data.access.isOwner ? " · dono" : data.access.name ? ` · ${data.access.name}` : ""}
            </span>
          </p>
        )}
        <div aria-hidden className="knot-divider mx-auto mt-3 max-w-xl" />
        {!SUPABASE_CONFIGURED && (
          <p className="mx-auto mt-3 max-w-xl rounded-xl border border-[var(--accent)] bg-[var(--surface)] px-3 py-2 text-[13px]">
            Demonstração: preenche a URL e a chave do Supabase no <strong>config.js</strong> para login e salvamento de verdade.
          </p>
        )}
      </header>

      <nav aria-label="Seções da central de guerra" className="sticky top-0 z-20 mt-3 border-y border-[var(--border)] bg-[var(--nav-bg)] backdrop-blur">
        {/* Público: Hoje centralizado, com o Login do General ao lado.
            Guerra: menu normal (à esquerda, rolável), Login no fim. */}
        <div className={`flex gap-1 overflow-x-auto px-3 py-2 ${isGuerra ? "" : "justify-center"}`}>
          {(isGuerra ? [...TABS, CADASTRADOS_TAB, GENERAL_TAB] : [HOJE_TAB, GENERAL_TAB]).map((t) => (
            <button
              key={t.id}
              type="button"
              aria-current={tab === t.id ? "page" : undefined}
              aria-label={t.id === "general" && isGuerra && data.guerraRequests.length > 0
                ? `Login do General, ${data.guerraRequests.length} cadastro(s) aguardando aprovação`
                : undefined}
              onClick={() => setTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-[13px] font-medium sm:px-3 sm:text-sm ${
                tab === t.id ? "bg-[var(--accent)] text-[var(--on-accent)] shadow-[0_0_16px_var(--glow)]" : "text-[var(--dim)]"
              }`}
            >
              {t.icon}{t.label}
              {(t.id === "general" || t.id === "cadastrados") && isGuerra && data.guerraRequests.length > 0 && (
                <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[var(--danger)] px-1 text-[11px] font-bold text-white">
                  {data.guerraRequests.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>

      <main className="mx-auto w-full max-w-6xl px-3 pb-20 pt-3 sm:px-4 sm:pb-24 sm:pt-4">
        {notice && (
          <div role="status" className="fixed bottom-4 left-1/2 z-40 flex w-[min(92vw,480px)] -translate-x-1/2 items-center justify-between gap-2 rounded-xl border border-[var(--accent)] bg-[var(--surface)] px-4 py-3 text-sm shadow-2xl">
            <span>{notice}</span>
            <button type="button" aria-label="Fechar aviso" onClick={() => setNotice("")} className="shrink-0 p-1"><X size={16} /></button>
          </div>
        )}
        {tab === "hoje" && <Hoje ctx={ctx} />}
        {tab === "general" && <LoginGeneral ctx={ctx} />}
        {isGuerra && tab === "mapa" && <Mapa key={mapRegion} ctx={ctx} initialRegion={mapRegion} />}
        {isGuerra && tab === "faccoes" && <Faccoes ctx={ctx} />}
        {isGuerra && tab === "batalhas" && <Batalhas ctx={ctx} />}
        {isGuerra && tab === "cla" && <Cla ctx={ctx} />}
        {isGuerra && tab === "legioes" && <Legioes ctx={ctx} />}
        {isGuerra && tab === "equipes" && <Equipes ctx={ctx} />}
        {isGuerra && tab === "suprimentos" && <Suprimentos ctx={ctx} />}
        {isGuerra && tab === "diplomacia" && <Diplomacia ctx={ctx} />}
        {isGuerra && tab === "historico" && <Historico ctx={ctx} />}
        {isGuerra && tab === "guia" && <Guia ctx={ctx} />}
        {isGuerra && tab === "cadastrados" && <Cadastrados ctx={ctx} />}
      </main>
    </div>
  );
}

interface Ctx {
  data: State;
  now: Date;
  nextBattle: Battle | null;
  go: (t: Tab) => void;
  isGuerra: boolean; isMapAdmin: boolean;
  present: ReadonlyArray<{ id: string; name: string | null; role: string; owner: boolean }>;
  youId: string | null;
  requestGuerra: (nick: string) => void;
  grantGuerra: (a: Parameters<typeof api.grantGuerraAccess>[0]) => void;
  revokeGuerra: (museId: string) => void;
  deleteProfile: (museId: string) => void;
  authSignIn: (a: Parameters<typeof api.authSignIn>[0]) => void;
  authSignUp: (a: Parameters<typeof api.authSignUp>[0]) => void;
  authSignOut: () => void;
  openRegion: (region: string) => void;
  seed: () => void;
  saveFaction: (a: Parameters<typeof api.saveFaction>[0]) => void;
  saveSettings: (a: Parameters<typeof api.saveSettings>[0]) => void;
  saveMember: (a: Parameters<typeof api.saveMember>[0]) => void;
  deleteMember: (id: number) => void;
  saveLegion: (a: Parameters<typeof api.saveLegion>[0]) => void;
  deleteLegion: (id: number) => void;
  saveTerritory: (a: Parameters<typeof api.saveTerritory>[0]) => void;
  deleteTerritory: (id: number) => void;
  saveMapItem: (a: Parameters<typeof api.saveMapItem>[0]) => void;
  deleteMapItem: (id: number) => void;
  saveBattle: (a: Parameters<typeof api.saveBattle>[0]) => void;
  deleteBattle: (id: number) => void;
  setPresence: (a: Parameters<typeof api.setPresence>[0]) => void;
  clearPresence: (a: Parameters<typeof api.clearPresence>[0]) => void;
  saveNotice: (a: Parameters<typeof api.saveNotice>[0]) => void;
  deleteNotice: (id: number) => void;
  saveNoticeMagnet: (a: Parameters<typeof api.saveNoticeMagnet>[0]) => void;
  deleteNoticeMagnet: (id: number) => void;
  saveSupply: (a: Parameters<typeof api.saveSupply>[0]) => void;
  deleteSupply: (id: number) => void;
  saveDiplomacy: (a: Parameters<typeof api.saveDiplomacy>[0]) => void;
  deleteDiplomacy: (id: number) => void;
  saveChecklist: (a: Parameters<typeof api.saveChecklistItem>[0]) => void;
  deleteChecklist: (id: number) => void;
  saveTeam: (a: Parameters<typeof api.saveTeam>[0]) => void;
  deleteTeam: (id: number) => void;
  saveTeamSlot: (a: Parameters<typeof api.saveTeamSlot>[0]) => void;
  deleteTeamSlot: (id: number) => void;
  notify: (msg: string) => void;
}

function territoryName(data: State, id: number | null): string {
  if (!id) return "—";
  const item=data.mapItems.find((t) => t.id === id); return item ? `${terrainEmoji(item.icon)} ${item.name}` : data.territories.find((t) => t.id === id)?.name ?? "—";
}

// Para onde levar um suprimento: cidade do mapa + complemento livre.
function supplyDestinationLabel(data: State, s: Supply): string {
  const city = s.destinationTerritoryId ? territoryName(data, s.destinationTerritoryId) : "";
  const parts = [city === "—" ? "" : city, s.destination.trim()].filter(Boolean);
  return parts.join(" · ");
}

function presenceCounts(data: State, battleId: number) {
  const rows = data.presence.filter((p) => p.battleId === battleId);
  const active = data.members.filter((m) => m.active === 1);
  return {
    confirmado: rows.filter((p) => p.status === "confirmado").length,
    talvez: rows.filter((p) => p.status === "talvez").length,
    ausente: rows.filter((p) => p.status === "ausente").length,
    semResposta: Math.max(0, active.length - rows.length),
  };
}

// ---------- Avisos da equipe (blog na Home/Hoje) ----------
// Público lê só publicados (view gw_public_notices); Guerra cria,
// edita, fixa, despublica e exclui. Corpo é HTML formatado, sempre
// sanitizado por lista branca antes de mostrar/salvar.
//
// Timestamp do Discord (sesh.fyi/timestamp): <t:unix> ou
// <t:unix:estilo>, estilos t T d D f F s S R. O código fica guardado
// como texto no HTML (no editor ele aparece literal, editável) e só
// vira data/hora na leitura, no fuso de quem está vendo; R é relativo
// ("em 2 horas") e atualiza com o relógio da tela.
const DISCORD_TS_RE = /<t:(-?\d{1,12})(?::([tTdDfFsSR]))?>/g;

function formatDiscordTimestamp(unix: number, style: string, now: Date): string | null {
  const d = new Date(unix * 1000);
  if (!Number.isFinite(unix) || Number.isNaN(d.getTime())) return null;
  const time: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit" };
  const timeSec: Intl.DateTimeFormatOptions = { ...time, second: "2-digit" };
  const dateNum: Intl.DateTimeFormatOptions = { day: "2-digit", month: "2-digit", year: "numeric" };
  const dateLong: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" };
  switch (style) {
    case "t": return d.toLocaleString("pt-BR", time);
    case "T": return d.toLocaleString("pt-BR", timeSec);
    case "d": return d.toLocaleString("pt-BR", dateNum);
    case "D": return d.toLocaleString("pt-BR", dateLong);
    case "F": return d.toLocaleString("pt-BR", { weekday: "long", ...dateLong, ...time });
    case "s": return `${d.toLocaleString("pt-BR", dateNum)}, ${d.toLocaleString("pt-BR", time)}`;
    case "S": return `${d.toLocaleString("pt-BR", dateNum)}, ${d.toLocaleString("pt-BR", timeSec)}`;
    case "R": {
      const diffSec = Math.round((d.getTime() - now.getTime()) / 1000);
      const abs = Math.abs(diffSec);
      const rtf = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });
      if (abs < 60) return rtf.format(diffSec, "second");
      if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
      if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
      if (abs < 2592000) return rtf.format(Math.round(diffSec / 86400), "day");
      if (abs < 31536000) return rtf.format(Math.round(diffSec / 2592000), "month");
      return rtf.format(Math.round(diffSec / 31536000), "year");
    }
    case "f":
    default: return d.toLocaleString("pt-BR", { ...dateLong, ...time });
  }
}

// HTML já sanitizado -> troca os códigos <t:...> do texto por <time>.
function renderDiscordTimestamps(html: string, now: Date): string {
  // No HTML guardado o código vai escapado (&lt;t:...&gt;); ele só
  // volta a ser texto "<t:...>" depois do parse, nos nós de texto.
  if (!html.includes("t:")) return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  while (walker.nextNode()) textNodes.push(walker.currentNode as Text);
  for (const node of textNodes) {
    const text = node.nodeValue ?? "";
    if (!text.includes("<t:")) continue;
    const frag = doc.createDocumentFragment();
    let last = 0;
    for (const m of text.matchAll(DISCORD_TS_RE)) {
      const unix = Number(m[1]);
      const style = m[2] ?? "f";
      const label = formatDiscordTimestamp(unix, style, now);
      if (label === null) continue;
      frag.append(doc.createTextNode(text.slice(last, m.index)));
      const el = doc.createElement("time");
      el.className = "discord-ts";
      el.dateTime = new Date(unix * 1000).toISOString();
      el.title = formatDiscordTimestamp(unix, "F", now) ?? label;
      el.textContent = label;
      frag.append(el);
      last = m.index + m[0].length;
    }
    if (last === 0) continue;
    frag.append(doc.createTextNode(text.slice(last)));
    node.replaceWith(frag);
  }
  return doc.body.innerHTML;
}

function noticeHtmlForDisplay(html: string, now: Date): string {
  return renderDiscordTimestamps(sanitizeNoticeHtml(html), now);
}

// Título do cartaz também entende timestamp.
function renderDiscordTimestampsText(text: string, now: Date): ReactNode {
  if (!text.includes("<t:")) return text;
  const parts: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(DISCORD_TS_RE)) {
    const unix = Number(m[1]);
    const label = formatDiscordTimestamp(unix, m[2] ?? "f", now);
    if (label === null) continue;
    if (m.index > last) parts.push(text.slice(last, m.index));
    parts.push(
      <time key={m.index} className="discord-ts" dateTime={new Date(unix * 1000).toISOString()}
        title={formatDiscordTimestamp(unix, "F", now) ?? label}>{label}</time>,
    );
    last = m.index + m[0].length;
  }
  if (last === 0) return text;
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

function sanitizeNoticeHtml(html: string): string {
  // Protege o código do timestamp: sem isto o navegador lê <t:...>
  // como uma tag desconhecida e o sanitizador apaga o código.
  // Guardado escapado, ele volta como texto literal no editor.
  html = (html || "")
    .replace(/&lt;t:(-?\d{1,12})(?::([A-Za-z]+))?&gt;/g, (_m, unix, style) => `&lt;t:${unix}${style ? `:${style}` : ""}&gt;`)
    .replace(/<t:(-?\d{1,12})(?::([A-Za-z]+))?>/g, (_m, unix, style) => `&lt;t:${unix}${style ? `:${style}` : ""}&gt;`);
  const allowed = new Set(["P","BR","STRONG","B","EM","I","U","S","H2","H3","UL","OL","LI","BLOCKQUOTE","A","IMG","DIV","SPAN"]);
  const doc = new DOMParser().parseFromString(html || "", "text/html");
  const walk = (node: Node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as HTMLElement;
        if (!allowed.has(el.tagName)) {
          el.replaceWith(...[...el.childNodes]);
          continue;
        }
        for (const attr of [...el.attributes]) {
          const keep =
            (el.tagName === "A" && attr.name === "href" && /^https?:\/\//i.test(attr.value)) ||
            (el.tagName === "IMG" && attr.name === "src" && /^(data:image\/|https?:\/\/)/i.test(attr.value)) ||
            (el.tagName === "IMG" && attr.name === "alt");
          if (!keep) el.removeAttribute(attr.name);
        }
        if (el.tagName === "A") { el.setAttribute("target", "_blank"); el.setAttribute("rel", "noopener noreferrer"); }
        if (el.tagName === "IMG") { el.setAttribute("loading", "lazy"); el.className = "my-2 max-h-[420px] w-full rounded-xl object-cover"; }
        walk(el);
      } else if (child.nodeType !== Node.TEXT_NODE) {
        child.remove();
      }
    }
  };
  walk(doc.body);
  return doc.body.innerHTML.trim();
}

async function noticeImageDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Escolhe um arquivo de imagem.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const g = canvas.getContext("2d");
  if (!g) throw new Error("Não deu para preparar a imagem.");
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.82);
}

type NoticeIcon = "corneta" | "poring" | "mao";
const NOTICE_ICONS: Array<{ id: NoticeIcon; label: string; category: string }> = [
  { id: "corneta", label: "Corneta", category: "Aviso geral" },
  { id: "poring", label: "Poring com espadas", category: "Aviso de Guerra" },
  { id: "mao", label: "Mão", category: "Suprimentos" },
];
function noticeIconMeta(icon: string) {
  return NOTICE_ICONS.find((i) => i.id === icon) ?? NOTICE_ICONS[0];
}
// Ícones do mural: imagens enviadas pelo Kam, fundo transparente
// (a mancha bege com a silhueta já vem na própria imagem).
const NOTICE_ICON_SRC: Record<NoticeIcon, string> = {
  corneta: iconeAvisoCorneta,
  poring: iconeAvisoPoring,
  mao: iconeAvisoMao,
};
function NoticeIconArt({ icon, size = 74 }: { icon: string; size?: number }) {
  const meta = noticeIconMeta(icon);
  return (
    <img src={NOTICE_ICON_SRC[meta.id]} alt={meta.label} width={size} height={size}
      draggable={false} className="notice-icon-img" style={{ width: size, height: size }} />
  );
}

const DEFAULT_NOTICES_GUIDE = [
  "<p><strong>Ler aviso</strong> — toque em um cartaz para abrir o aviso completo.</p>",
  "<p><strong>Fixado</strong> — aviso importante fica no topo do mural.</p>",
  "<p><strong>Ícones</strong> — corneta: geral · poring: guerra · mão: suprimentos.</p>",
  "<p><strong>Horário</strong> — timestamp do Discord no aviso vira data/hora de quem lê; o relativo mostra quanto falta.</p>",
  "<p>Os 6 cartazes mais recentes ficam visíveis no mural.</p>",
].join("");

// Imã de geladeira do mural: imagem decorativa sobre o quadro.
// Só o admin (castro.kamaroo@gmail.com, ctx.isMapAdmin) adiciona,
// arrasta, redimensiona, gira e remove — trava igual na UI e no RLS.
// Público e Guerra só veem (camada sem clique).
async function magnetImageDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Escolhe um arquivo de imagem.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const g = canvas.getContext("2d");
  if (!g) throw new Error("Não deu para preparar a imagem.");
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  // PNG para preservar a transparência do recorte.
  return canvas.toDataURL("image/png");
}

function NoticeMagnets({ ctx, boardRef }: { ctx: Ctx; boardRef: React.RefObject<HTMLDivElement | null> }) {
  const canEdit = ctx.isMapAdmin;
  const [selectedId, setSelectedId] = useState<number | null>(null);
  // Valor local otimista: fica valendo até o servidor devolver o mesmo
  // valor. Sem isso, ao soltar o imã ele voltava pra posição antiga
  // até a mutação + refetch terminarem (o "delay" que o Kam sentia).
  const [overrides, setOverrides] = useState<Record<number, Partial<NoticeMagnet>>>({});
  const els = useRef(new Map<number, HTMLDivElement>());
  const sizeLabel = useRef<HTMLSpanElement | null>(null);
  const gesture = useRef<{
    mode: "move" | "resize"; pointerId: number;
    startX: number; startY: number; orig: NoticeMagnet;
    boardW: number; boardH: number;
    cur: { x: number; y: number; size: number };
    raf: number; lastX: number; lastY: number;
  } | null>(null);
  const slider = useRef<{ orig: NoticeMagnet; size: number } | null>(null);

  const magnets = ctx.data.noticeMagnets.map((m) => (overrides[m.id] ? { ...m, ...overrides[m.id] } : m));
  const selected = magnets.find((m) => m.id === selectedId) ?? null;

  // Limpa o override quando o servidor confirma o mesmo valor.
  useEffect(() => {
    setOverrides((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const m of ctx.data.noticeMagnets) {
        const o = prev[m.id];
        if (o && Math.abs((o.x ?? m.x) - m.x) < 0.05 && Math.abs((o.y ?? m.y) - m.y) < 0.05
          && (o.size ?? m.size) === m.size && (o.rotation ?? m.rotation) === m.rotation) {
          delete next[m.id]; changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [ctx.data.noticeMagnets]);

  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const baseTransform = (m: NoticeMagnet) => `translate(-50%, -50%) rotate(${m.rotation}deg)`;

  const commit = (m: NoticeMagnet) => {
    const next = { ...m, x: Math.round(m.x * 10) / 10, y: Math.round(m.y * 10) / 10 };
    setOverrides((prev) => ({ ...prev, [next.id]: { x: next.x, y: next.y, size: next.size, rotation: next.rotation } }));
    ctx.saveNoticeMagnet({
      id: next.id, imageData: next.imageData, x: next.x, y: next.y,
      size: next.size, rotation: next.rotation,
    });
  };

  // Arrastar/redimensionar 1:1: nenhum setState por pointermove (era
  // rerender da camada inteira a cada movimento). O gesto escreve
  // direto no DOM via transform (compositor, sem layout), coalescido
  // por requestAnimationFrame; salva uma vez só, ao soltar.
  const applyGesture = () => {
    const g = gesture.current;
    if (!g) return;
    g.raf = 0;
    const el = els.current.get(g.orig.id);
    if (!el) return;
    const dx = g.lastX - g.startX;
    const dy = g.lastY - g.startY;
    if (g.mode === "move") {
      g.cur.x = clamp(g.orig.x + (dx / g.boardW) * 100, 0, 100);
      g.cur.y = clamp(g.orig.y + (dy / g.boardH) * 100, 0, 100);
      const px = ((g.cur.x - g.orig.x) / 100) * g.boardW;
      const py = ((g.cur.y - g.orig.y) / 100) * g.boardH;
      el.style.transform = `translate(-50%, -50%) translate(${px}px, ${py}px) rotate(${g.orig.rotation}deg)`;
    } else {
      g.cur.size = clamp(Math.round(g.orig.size + dx), 32, 360);
      el.style.transform = `${baseTransform(g.orig)} scale(${g.cur.size / g.orig.size})`;
      if (sizeLabel.current) sizeLabel.current.textContent = `${g.cur.size}px`;
    }
  };
  const begin = (e: React.PointerEvent, m: NoticeMagnet, mode: "move" | "resize") => {
    if (!canEdit || gesture.current) return;
    e.preventDefault();
    e.stopPropagation();
    setSelectedId(m.id);
    const rect = boardRef.current?.getBoundingClientRect();
    gesture.current = {
      mode, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, orig: m,
      boardW: rect?.width || 1, boardH: rect?.height || 1,
      cur: { x: m.x, y: m.y, size: m.size }, raf: 0, lastX: e.clientX, lastY: e.clientY,
    };
    const el = els.current.get(m.id);
    if (el) {
      el.style.willChange = "transform";
      const img = el.querySelector("img");
      if (img) (img as HTMLImageElement).style.filter = "none";
    }
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g || e.pointerId !== g.pointerId) return;
    g.lastX = e.clientX; g.lastY = e.clientY;
    if (!g.raf) g.raf = requestAnimationFrame(applyGesture);
  };
  const end = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g || e.pointerId !== g.pointerId) return;
    if (g.raf) cancelAnimationFrame(g.raf);
    g.lastX = e.clientX; g.lastY = e.clientY;
    applyGesture();
    gesture.current = null;
    const final: NoticeMagnet = { ...g.orig, x: g.cur.x, y: g.cur.y, size: g.cur.size };
    const el = els.current.get(g.orig.id);
    if (el) {
      // Assenta o DOM no valor final antes do rerender do override,
      // pra não piscar nem dobrar o deslocamento do gesto.
      el.style.left = `${final.x}%`;
      el.style.top = `${final.y}%`;
      el.style.width = `${final.size}px`;
      el.style.transform = baseTransform(final);
      el.style.willChange = "";
      const img = el.querySelector("img");
      if (img) (img as HTMLImageElement).style.filter = "";
    }
    if (final.x !== g.orig.x || final.y !== g.orig.y || final.size !== g.orig.size) commit(final);
  };
  const patchSelected = (patch: Partial<NoticeMagnet>) => {
    if (!selected) return;
    commit({ ...selected, ...patch });
  };
  // Slider de tamanho: DOM direto durante o arraste, salva ao soltar.
  const sliderInput = (value: number) => {
    if (!selected) return;
    if (!slider.current) slider.current = { orig: selected, size: selected.size };
    slider.current.size = value;
    const el = els.current.get(selected.id);
    if (el) {
      el.style.willChange = "transform";
      el.style.transform = `${baseTransform(slider.current.orig)} scale(${value / slider.current.orig.size})`;
    }
    if (sizeLabel.current) sizeLabel.current.textContent = `${value}px`;
  };
  const sliderCommit = () => {
    const s = slider.current;
    slider.current = null;
    if (!s) return;
    const el = els.current.get(s.orig.id);
    if (el) {
      el.style.width = `${s.size}px`;
      el.style.transform = baseTransform(s.orig);
      el.style.willChange = "";
    }
    if (s.size !== s.orig.size) commit({ ...s.orig, size: s.size });
  };

  return (
    <>
      <div className="pointer-events-none absolute inset-0 z-10" aria-hidden={!canEdit}>
        {magnets.map((m) => (
          <div
            key={m.id}
            ref={(el) => { if (el) els.current.set(m.id, el); else els.current.delete(m.id); }}
            className={`notice-magnet absolute ${canEdit ? "pointer-events-auto cursor-grab touch-none active:cursor-grabbing" : ""} ${selectedId === m.id && canEdit ? "outline-2 outline-dashed outline-[#8a5a2b] outline-offset-2" : ""}`}
            style={{
              left: `${m.x}%`, top: `${m.y}%`, width: m.size,
              transform: baseTransform(m),
            }}
            onPointerDown={canEdit ? (e) => begin(e, m, "move") : undefined}
            onPointerMove={canEdit ? move : undefined}
            onPointerUp={canEdit ? end : undefined}
            onPointerCancel={canEdit ? end : undefined}
            role={canEdit ? "button" : undefined}
            aria-label={canEdit ? "Imã do mural: arrasta para mover" : undefined}
          >
            <img src={m.imageData} alt="" draggable={false}
              className="block h-auto w-full select-none drop-shadow-[0_3px_4px_rgba(70,45,10,0.45)]" />
            {canEdit && selectedId === m.id && (
              <span
                aria-hidden="true"
                className="absolute -bottom-2 -right-2 flex h-6 w-6 cursor-nwse-resize touch-none items-center justify-center rounded-full bg-[#8a5a2b] text-[11px] font-bold text-white shadow"
                onPointerDown={(e) => begin(e, m, "resize")}
                onPointerMove={move}
                onPointerUp={end}
                onPointerCancel={end}
              >↘</span>
            )}
          </div>
        ))}
      </div>
      {canEdit && selected && (
        <div className="relative z-20 mt-3 flex flex-wrap items-center gap-1.5 rounded-xl bg-[#fff8e8]/95 px-2.5 py-2 text-sm text-[#4a3517] shadow sm:gap-2 sm:px-3">
          <span className="font-bold">Imã</span>
          <Btn variant="chip" ariaLabel="Diminuir imã" onClick={() => patchSelected({ size: clamp(selected.size - 16, 32, 360) })}>−</Btn>
          <input type="range" min={32} max={360} value={selected.size} aria-label="Tamanho do imã"
            onInput={(e) => sliderInput(Number((e.target as HTMLInputElement).value))}
            onPointerUp={sliderCommit}
            onKeyUp={sliderCommit}
            onBlur={sliderCommit}
            className="w-24 min-w-0 flex-1 sm:w-28 sm:flex-none" />
          <Btn variant="chip" ariaLabel="Aumentar imã" onClick={() => patchSelected({ size: clamp(selected.size + 16, 32, 360) })}>+</Btn>
          <span ref={sizeLabel} className="text-xs font-semibold">{selected.size}px</span>
          <Btn variant="chip" onClick={() => patchSelected({ rotation: selected.rotation - 5 })}>⟲ Girar</Btn>
          <Btn variant="chip" onClick={() => patchSelected({ rotation: selected.rotation + 5 })}>⟳ Girar</Btn>
          <Btn variant="chip" onClick={() => { if (confirm("Remover esse imã do mural?")) { ctx.deleteNoticeMagnet(selected.id); setSelectedId(null); } }}>
            <Trash2 size={14} /> Remover
          </Btn>
          <Btn variant="chip" onClick={() => setSelectedId(null)}>Fechar</Btn>
        </div>
      )}
    </>
  );
}

// Horário principal do aviso: campo próprio no editor; no cartaz e
// no pop-up ele aparece como timestamp relativo ("em 2 horas"),
// atualizando com o relógio da tela, com a data completa no title.
function noticeEventDate(eventAt: string | null | undefined): Date | null {
  if (!eventAt) return null;
  const d = new Date(eventAt);
  return Number.isNaN(d.getTime()) ? null : d;
}
function NoticeRelativeTime({ eventAt, now, className }: { eventAt: string | null | undefined; now: Date; className?: string }) {
  const d = noticeEventDate(eventAt);
  if (!d) return null;
  const unix = Math.floor(d.getTime() / 1000);
  return (
    <time className={className} dateTime={d.toISOString()}
      title={formatDiscordTimestamp(unix, "F", now) ?? undefined}>
      🕒 {formatDiscordTimestamp(unix, "R", now)}
    </time>
  );
}
// ISO guardado -> valor do input datetime-local (fuso de quem edita).
function toLocalInputValue(iso: string | null | undefined): string {
  const d = noticeEventDate(iso);
  if (!d) return "";
  const pad = (v: number) => String(v).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}


// Só mobile: miniatura otimizada do carrossel. A capa guardada pode
// ter 1280px, mas aparece com ~300px; gera cópia de no máximo 640px
// (WebP quando aceito), com cache, só p/ card atual e vizinhos.
const noticeThumbCache = new Map<string, string>();
function NoticePosterThumb({ src }: { src: string }) {
  const [thumb, setThumb] = useState(() => noticeThumbCache.get(src) ?? (src.length < 180_000 ? src : ""));
  useEffect(() => {
    const cached = noticeThumbCache.get(src);
    if (cached) { setThumb(cached); return; }
    if (src.length < 180_000) { setThumb(src); return; }
    let cancelled = false;
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      try {
        const scale = Math.min(1, 640 / Math.max(1, img.naturalWidth));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const g = canvas.getContext("2d");
        if (!g) throw new Error("canvas");
        g.fillStyle = "#f3dfae";
        g.fillRect(0, 0, canvas.width, canvas.height);
        g.drawImage(img, 0, 0, canvas.width, canvas.height);
        let out = canvas.toDataURL("image/webp", 0.78);
        if (!out.startsWith("data:image/webp")) out = canvas.toDataURL("image/jpeg", 0.78);
        noticeThumbCache.set(src, out);
        if (!cancelled) setThumb(out);
      } catch { if (!cancelled) setThumb(src); }
    };
    img.onerror = () => { if (!cancelled) setThumb(src); };
    img.src = src;
    return () => { cancelled = true; };
  }, [src]);
  if (!thumb) return <span className="notice-poster-thumb notice-poster-thumb-loading" aria-hidden="true" />;
  return <img src={thumb} alt="" width={640} height={360} loading="lazy" decoding="async"
    fetchPriority="low" draggable={false} className="notice-poster-thumb" />;
}

// Mobile/webapp (<=640px) tem mural próprio; desktop fica como está.
function useIsMobile() {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" && window.matchMedia("(max-width: 640px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return isMobile;
}

function Avisos({ ctx }: { ctx: Ctx }) {
  const [editing, setEditing] = useState<Notice | null | "novo">(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [showOlder, setShowOlder] = useState(false);
  const isMobile = useIsMobile();
  const [carouselIndex, setCarouselIndex] = useState(0);
  const carouselRef = useRef<HTMLDivElement>(null);
  const carouselScrollRaf = useRef(0);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const [editingGuide, setEditingGuide] = useState(false);
  const guideRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const addMagnet = async (file: File | undefined) => {
    if (!file) return;
    try {
      const imageData = await magnetImageDataUrl(file);
      ctx.saveNoticeMagnet({ imageData, x: 50, y: 16, size: 120, rotation: -3 });
    } catch (e) {
      ctx.notify(e instanceof Error ? e.message : "Não deu para usar essa imagem.");
    }
  };
  const notices = ctx.data.notices;
  // Desktop: como estava (6 + anteriores). Mobile: carrossel, máx. 6.
  const visible = isMobile ? notices.slice(0, 6) : (showOlder ? notices : notices.slice(0, 6));
  const activeIndex = Math.min(carouselIndex, Math.max(0, visible.length - 1));
  const goToCarousel = (index: number) => {
    const next = Math.min(Math.max(index, 0), Math.max(0, visible.length - 1));
    setCarouselIndex(next);
    const track = carouselRef.current;
    if (track) track.scrollTo({ left: next * track.clientWidth, behavior: "smooth" });
  };
  const onCarouselScroll = () => {
    if (carouselScrollRaf.current) return;
    carouselScrollRaf.current = requestAnimationFrame(() => {
      carouselScrollRaf.current = 0;
      const track = carouselRef.current;
      if (!track || track.clientWidth === 0) return;
      const next = Math.min(Math.max(Math.round(track.scrollLeft / track.clientWidth), 0), Math.max(0, visible.length - 1));
      setCarouselIndex((prev) => (prev === next ? prev : next));
    });
  };
  const selected = notices.find((n) => n.id === selectedId) ?? null;
  const guideHtml = sanitizeNoticeHtml(ctx.data.settings.noticesGuideHtml || DEFAULT_NOTICES_GUIDE);
  const guideDisplayHtml = renderDiscordTimestamps(guideHtml, ctx.now);
  useEffect(() => {
    if (editingGuide && guideRef.current) guideRef.current.innerHTML = guideHtml;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingGuide]);
  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSelectedId(null); };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prevOverflow; };
  }, [selected]);
  const saveGuide = () => {
    const s = ctx.data.settings;
    ctx.saveSettings({
      guildName: s.guildName, kingdom: s.kingdom, battleDays: s.battleDays,
      battleStart: s.battleStart, battleEnd: s.battleEnd, meetingPoint: s.meetingPoint,
      guideText: s.guideText,
      noticesGuideHtml: sanitizeNoticeHtml(guideRef.current?.innerHTML ?? ""),
    });
    setEditingGuide(false);
  };
  return (
    <Panel
      title="Mural de avisos"
      action={editing === null && (ctx.isGuerra || (!isMobile && ctx.isMapAdmin)) ? (
        <span className="flex flex-wrap gap-2">
          {!isMobile && ctx.isMapAdmin && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm font-medium">
              <ImagePlus size={15} /> Adicionar imã
              <input type="file" accept="image/*" className="sr-only"
                onChange={(e) => { void addMagnet(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
          )}
          {ctx.isGuerra && <Btn variant="chip" onClick={() => setEditing("novo")}><Plus size={15} /> Novo aviso</Btn>}
        </span>
      ) : undefined}
    >
      {editing !== null && ctx.isGuerra && (
        <AvisoForm
          key={editing === "novo" ? "novo" : editing.id}
          ctx={ctx}
          initial={editing === "novo" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
      <div ref={boardRef} className="notice-board relative overflow-hidden rounded-2xl p-2.5 sm:p-4">
        <div className="grid gap-3 sm:gap-4 lg:grid-cols-[1fr_300px]">
          {isMobile ? (
          <div className="notice-carousel-wrap">
            <div
              ref={carouselRef}
              className="notice-carousel"
              role="region"
              aria-roledescription="carrossel"
              aria-label="Cartazes do mural de avisos"
              tabIndex={0}
              onScroll={onCarouselScroll}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft") { e.preventDefault(); goToCarousel(activeIndex - 1); }
                if (e.key === "ArrowRight") { e.preventDefault(); goToCarousel(activeIndex + 1); }
              }}
              onPointerDown={(e) => { pointerStart.current = { x: e.clientX, y: e.clientY }; }}
            >
              {visible.length === 0 ? (
                <div className="notice-carousel-slide">
                  <div className="notice-poster notice-poster-empty -rotate-[0.6deg]" aria-hidden="true">
                    <span className="notice-blob opacity-40"><NoticeIconArt icon="corneta" size={84} /></span>
                    <span className="mt-2 block text-[13px] font-semibold text-[#8a7350]">Sem aviso</span>
                  </div>
                </div>
              ) : visible.map((n, idx) => {
                const meta = noticeIconMeta(n.icon);
                const active = selected?.id === n.id;
                const near = Math.abs(idx - activeIndex) <= 1;
                return (
                  <div key={n.id} className="notice-carousel-slide" aria-hidden={idx !== activeIndex}>
                    <button
                      type="button"
                      tabIndex={idx === activeIndex ? 0 : -1}
                      onClick={(e) => {
                        const start = pointerStart.current;
                        if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) return;
                        setSelectedId(n.id);
                      }}
                      aria-pressed={active}
                      aria-label={`${idx + 1} de ${visible.length}: ${n.title}`}
                      className={`notice-poster ${idx % 2 ? "rotate-[0.6deg]" : "-rotate-[0.6deg]"} ${active ? "notice-poster-active" : ""} ${n.published !== 1 ? "opacity-75 saturate-50" : ""}`}
                    >
                      <NoticeRelativeTime eventAt={n.eventAt} now={ctx.now} className="notice-poster-relative" />
                      <span className="notice-blob"><NoticeIconArt icon={n.icon} size={84} /></span>
                      <span className="mt-1 block text-[11px] font-semibold leading-tight text-[#6d5433]">📍 {meta.category}</span>
                      <span className="notice-poster-title">{renderDiscordTimestampsText(n.title, ctx.now)}</span>
                      <span className="mt-2 block text-[12px] font-bold leading-tight text-[#7a5c33]">
                        {n.published !== 1 ? "Rascunho" : n.pinned === 1 ? "📌 Fixado" : "Em andamento…"}
                      </span>
                      {n.imageData && (near
                        ? <NoticePosterThumb src={n.imageData} />
                        : <span className="notice-poster-thumb notice-poster-thumb-loading" aria-hidden="true" />)}
                    </button>
                  </div>
                );
              })}
            </div>
            {visible.length > 1 && (
              <>
                <button type="button" className="notice-carousel-arrow notice-carousel-arrow-prev"
                  aria-label="Cartaz anterior" disabled={activeIndex === 0}
                  onClick={() => goToCarousel(activeIndex - 1)}>
                  <ChevronLeft size={22} />
                </button>
                <button type="button" className="notice-carousel-arrow notice-carousel-arrow-next"
                  aria-label="Próximo cartaz" disabled={activeIndex >= visible.length - 1}
                  onClick={() => goToCarousel(activeIndex + 1)}>
                  <ChevronRight size={22} />
                </button>
                <div className="notice-carousel-dots" aria-label={`Cartaz ${activeIndex + 1} de ${visible.length}`}>
                  {visible.map((n, idx) => (
                    <button key={n.id} type="button"
                      className={`notice-carousel-dot ${idx === activeIndex ? "notice-carousel-dot-active" : ""}`}
                      aria-label={`Ir para o cartaz ${idx + 1}`}
                      aria-current={idx === activeIndex || undefined}
                      onClick={() => goToCarousel(idx)} />
                  ))}
                </div>
                <p className="notice-carousel-hint">{activeIndex + 1}/{visible.length} · deslize para ver os outros cartazes</p>
              </>
            )}
          </div>
          ) : (
          <div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
              {visible.map((n, idx) => {
                const meta = noticeIconMeta(n.icon);
                const active = selected?.id === n.id;
                return (
                  <button
                    key={n.id} type="button" onClick={() => setSelectedId(n.id)}
                    aria-pressed={active}
                    className={`notice-poster ${idx % 2 ? "rotate-[0.6deg] sm:rotate-[1.1deg]" : "-rotate-[0.6deg] sm:-rotate-[1.1deg]"} ${active ? "notice-poster-active" : ""} ${n.published !== 1 ? "opacity-75 saturate-50" : ""}`}
                  >
                    <NoticeRelativeTime eventAt={n.eventAt} now={ctx.now} className="notice-poster-relative" />
                    <span className="notice-blob"><NoticeIconArt icon={n.icon} size={84} /></span>
                    <span className="mt-0.5 block text-[10px] font-semibold leading-tight text-[#6d5433] sm:mt-1 sm:text-[11px]">📍 {meta.category}</span>
                    <span className="notice-poster-title">{renderDiscordTimestampsText(n.title, ctx.now)}</span>
                    <span className="mt-1.5 block text-[11px] font-bold leading-tight text-[#7a5c33] sm:mt-2 sm:text-[12px]">
                      {n.published !== 1 ? "Rascunho" : n.pinned === 1 ? "📌 Fixado" : "Em andamento…"}
                    </span>
                    {n.imageData && (
                      <img src={n.imageData} alt="" loading="lazy" draggable={false} className="notice-poster-thumb" />
                    )}
                  </button>
                );
              })}
              {Array.from({ length: Math.max(0, 6 - visible.length) }).map((_, i) => (
                <div key={`vazio-${i}`} className={`notice-poster notice-poster-empty ${i % 2 ? "rotate-[0.6deg] sm:rotate-[1deg]" : "-rotate-[0.6deg] sm:-rotate-[1deg]"}`} aria-hidden="true">
                  <span className="notice-blob opacity-40"><NoticeIconArt icon="corneta" size={72} /></span>
                  <span className="mt-2 block text-[12px] font-semibold text-[#8a7350]">Sem aviso</span>
                </div>
              ))}
            </div>
            {notices.length > 6 && (
              <div className="mt-3 text-center">
                <Btn variant="chip" onClick={() => setShowOlder(!showOlder)}>
                  {showOlder ? "Mostrar só os 6 do mural" : `Ver avisos anteriores (${notices.length - 6})`}
                </Btn>
              </div>
            )}
          </div>
          )}
          <aside className="notice-paper relative h-fit p-3.5 sm:p-4">
            <h3 className="notice-guide-title">Guia do mural</h3>
            {editingGuide && ctx.isGuerra ? (
              <div className="mt-3 space-y-2">
                <div ref={guideRef} contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true"
                  aria-label="Informações do mural"
                  className="notice-body min-h-36 rounded-lg border border-[#c9a86a] bg-white/70 px-3 py-2 text-sm leading-relaxed text-[#4a3517] outline-none" />
                <TimestampInserter editorRef={guideRef} />
                <div className="flex flex-wrap gap-2">
                  <Btn variant="primary" onClick={saveGuide}><Check size={15} /> Salvar guia</Btn>
                  <Btn onClick={() => setEditingGuide(false)}>Cancelar</Btn>
                </div>
              </div>
            ) : (
              <>
                <div className="notice-body notice-guide-body mt-2.5 text-[13px] leading-[1.55] text-[#4a3517] sm:mt-3 sm:text-sm sm:leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: guideDisplayHtml }} />
                <div className="mt-2.5 flex items-start justify-between gap-1.5 border-t border-[#d8bd85] pt-2.5 sm:mt-3 sm:gap-2 sm:pt-3">
                  {NOTICE_ICONS.map((opt) => (
                    <span key={opt.id} className="notice-guide-icon flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
                      <NoticeIconArt icon={opt.id} size={52} />
                      <span className="text-[10px] font-bold leading-tight text-[#6d5433] sm:text-[11px]">{opt.category}</span>
                    </span>
                  ))}
                </div>
                {ctx.isGuerra && (
                  <div className="mt-3">
                    <Btn variant="chip" onClick={() => setEditingGuide(true)}><Pencil size={14} /> Editar informações</Btn>
                  </div>
                )}
              </>
            )}
          </aside>
        </div>
        {!isMobile && <NoticeMagnets ctx={ctx} boardRef={boardRef} />}
      </div>
      {selected && (
        <div className="notice-modal-backdrop" role="presentation" onClick={() => setSelectedId(null)}>
          <div className="notice-modal-wrap" role="dialog" aria-modal="true" aria-label={selected.title}
            onClick={(e) => e.stopPropagation()}>
            <div className="notice-modal-board" aria-hidden="true" />
            <article className="notice-modal-paper">
              <span className="notice-modal-clip" aria-hidden="true" />
              <button type="button" className="notice-modal-close" aria-label="Fechar aviso"
                onClick={() => setSelectedId(null)}><X size={20} /></button>
              <div className="notice-modal-scroll">
                <div className="flex justify-center pt-1">
                  <span className="notice-blob notice-modal-blob"><NoticeIconArt icon={selected.icon} size={104} /></span>
                </div>
                <p className="mt-2 text-center text-xs font-bold text-[#7a5c33]">📍 {noticeIconMeta(selected.icon).category}</p>
                <h3 className="notice-modal-title">{renderDiscordTimestampsText(selected.title, ctx.now)}</h3>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-center text-xs text-[#7a5c33]">
                  {selected.pinned === 1 && <span className="inline-flex items-center gap-1 rounded-full bg-[#8a5a2b] px-2 py-0.5 font-bold text-white"><Pin size={12} /> Fixado</span>}
                  {ctx.isGuerra && selected.published !== 1 && <span className="rounded-full border border-[var(--danger)] px-2 py-0.5 font-bold text-[var(--danger)]">Rascunho</span>}
                  <span>{selected.createdAt ? fmtDateTime(selected.createdAt) : ""}{selected.authorName ? ` · ${selected.authorName}` : ""}</span>
                  {noticeEventDate(selected.eventAt) && (
                    <span className="inline-flex flex-wrap items-center justify-center gap-1 rounded-full bg-[rgba(138,90,43,.16)] px-2.5 py-0.5 font-bold text-[#6d4c1e]">
                      <NoticeRelativeTime eventAt={selected.eventAt} now={ctx.now} />
                      <span>· {fmtDateTime(selected.eventAt ?? "")}</span>
                    </span>
                  )}
                </div>
                {selected.imageData && <img src={selected.imageData} alt="" loading="lazy" className="notice-modal-cover" />}
                <div className="notice-body notice-modal-body"
                  dangerouslySetInnerHTML={{ __html: noticeHtmlForDisplay(selected.bodyHtml, ctx.now) }} />
                {ctx.isGuerra && (
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <Btn variant="chip" onClick={() => { setSelectedId(null); setEditing(selected); }}><Pencil size={14} /> Editar</Btn>
                    <Btn variant="chip" onClick={() => { if (confirm(`Excluir o aviso “${selected.title}”?`)) { ctx.deleteNotice(selected.id); setSelectedId(null); } }}>
                      <Trash2 size={14} /> Excluir
                    </Btn>
                  </div>
                )}
                <div className="mt-5 text-center">
                  <button type="button" className="notice-modal-accept" onClick={() => setSelectedId(null)}>Fechar</button>
                </div>
              </div>
            </article>
          </div>
        </div>
      )}
    </Panel>
  );
}

// Ajudante do editor: monta o código <t:unix:estilo> a partir de
// data/hora + formato, ou a equipe cola o código pronto do
// sesh.fyi/timestamp — os dois são lidos igual na exibição.
function TimestampInserter({ editorRef }: { editorRef: React.RefObject<HTMLDivElement | null> }) {
  const [when, setWhen] = useState("");
  const [style, setStyle] = useState("F");
  const insert = () => {
    const d = when ? new Date(when) : null;
    if (!d || Number.isNaN(d.getTime())) return;
    const code = `<t:${Math.floor(d.getTime() / 1000)}:${style}>`;
    editorRef.current?.focus();
    document.execCommand("insertText", false, code);
  };
  return (
    <div className="flex flex-wrap items-end gap-2 text-sm">
      <label className="block">
        <span className="mb-1 block text-[13px] font-medium text-[var(--dim)]">Timestamp (data/hora)</span>
        <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5" />
      </label>
      <label className="block">
        <span className="mb-1 block text-[13px] font-medium text-[var(--dim)]">Formato</span>
        <select value={style} onChange={(e) => setStyle(e.target.value)}
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5">
          <option value="F">Data completa + hora</option>
          <option value="f">Data + hora</option>
          <option value="R">Relativo (quanto falta)</option>
          <option value="t">Só hora</option>
          <option value="d">Só data</option>
          <option value="D">Data por extenso</option>
          <option value="s">Data curta + hora</option>
        </select>
      </label>
      <Btn variant="chip" onClick={insert} disabled={!when}>Inserir timestamp</Btn>
      <span className="w-full text-xs text-[var(--dim)]">
        Ou cola o código pronto do Discord/sesh, ex. {"<t:1798678800:F>"} ou {"<t:1798678800:R>"} — no mural ele vira a data/hora de quem lê.
      </span>
    </div>
  );
}

// Antecedência da notificação programada: 15, 30 ou 60 min antes.
function NotifyLeadField({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <span className="mb-1 block text-[13px] font-medium text-[var(--dim)]">🔔 Enviar notificação antes</span>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Antecedência da notificação">
        {[15, 30, 60].map((mins) => (
          <button key={mins} type="button" role="radio" aria-checked={value === mins}
            onClick={() => onChange(mins)}
            className={`rounded-xl border px-3 py-2 text-sm font-medium ${value === mins ? "border-[var(--accent)] bg-[var(--surface2)]" : "border-[var(--border)] bg-[var(--surface)]"}`}>
            {mins} min antes
          </button>
        ))}
      </div>
      <span className="mt-1 block text-xs text-[var(--dim)]">Quem ativou as notificações na Hoje recebe o aviso nesse tempo antes do horário programado.</span>
    </div>
  );
}

function AvisoForm({ ctx, initial, onClose }: { ctx: Ctx; initial: Notice | null; onClose: () => void }) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [imageData, setImageData] = useState(initial?.imageData ?? "");
  const [pinned, setPinned] = useState(initial?.pinned === 1);
  const [published, setPublished] = useState(initial ? initial.published === 1 : true);
  const [icon, setIcon] = useState<NoticeIcon>((initial?.icon as NoticeIcon) || "corneta");
  const [eventAt, setEventAt] = useState(() => toLocalInputValue(initial?.eventAt));
  const [notifyLeadMinutes, setNotifyLeadMinutes] = useState(initial?.notifyLeadMinutes ?? 15);
  const editorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (editorRef.current) editorRef.current.innerHTML = sanitizeNoticeHtml(initial?.bodyHtml ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const exec = (cmd: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
  };
  const pickImage = async (file: File | undefined, inline: boolean) => {
    if (!file) return;
    try {
      const url = await noticeImageDataUrl(file);
      if (inline) exec("insertImage", url);
      else setImageData(url);
    } catch (e) {
      ctx.notify(e instanceof Error ? e.message : "Não deu para usar essa imagem.");
    }
  };
  const tools: Array<{ label: string; icon: ReactNode; run: () => void }> = [
    { label: "Negrito", icon: <Bold size={15} />, run: () => exec("bold") },
    { label: "Itálico", icon: <Italic size={15} />, run: () => exec("italic") },
    { label: "Sublinhado", icon: <Underline size={15} />, run: () => exec("underline") },
    { label: "Título", icon: <Heading2 size={15} />, run: () => exec("formatBlock", "h2") },
    { label: "Parágrafo", icon: <Pilcrow size={15} />, run: () => exec("formatBlock", "p") },
    { label: "Lista", icon: <List size={15} />, run: () => exec("insertUnorderedList") },
    { label: "Lista numerada", icon: <ListOrdered size={15} />, run: () => exec("insertOrderedList") },
    { label: "Citação", icon: <Quote size={15} />, run: () => exec("formatBlock", "blockquote") },
    { label: "Link", icon: <Link2 size={15} />, run: () => { const u = prompt("Endereço do link (https://…)"); if (u) exec("createLink", u); } },
    { label: "Limpar formatação", icon: <Eraser size={15} />, run: () => exec("removeFormat") },
  ];
  return (
    <form
      className="mb-4 space-y-3 rounded-2xl border border-[var(--accent)] bg-[var(--surface2)] p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const bodyHtml = sanitizeNoticeHtml(editorRef.current?.innerHTML ?? "");
        if (!title.trim()) { ctx.notify("Dá um título ao aviso."); return; }
        if (!bodyHtml.replace(/<[^>]+>/g, "").trim() && !bodyHtml.includes("<img")) { ctx.notify("Escreve o texto do aviso."); return; }
        ctx.saveNotice({
          ...(initial ? { id: initial.id } : {}),
          title: title.trim(), bodyHtml, imageData, icon,
          eventAt: eventAt ? new Date(eventAt).toISOString() : null, notifyLeadMinutes,
          authorName: initial?.authorName || ctx.data.access.name || "Equipe",
          pinned: pinned ? 1 : 0, published: published ? 1 : 0,
        });
        onClose();
      }}
    >
      <Field label="Título do aviso">
        <input {...FIELDS.notice.title} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140}
          placeholder="Ex.: Mudança no horário da guerra" className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2" />
      </Field>
      <div>
        <span className="mb-1 block text-[13px] font-medium text-[var(--dim)]">Ícone do cartaz</span>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Ícone do cartaz">
          {NOTICE_ICONS.map((opt) => (
            <button key={opt.id} type="button" role="radio" aria-checked={icon === opt.id}
              onClick={() => setIcon(opt.id)}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium ${icon === opt.id ? "border-[var(--accent)] bg-[var(--surface2)]" : "border-[var(--border)] bg-[var(--surface)]"}`}>
              <span className="notice-blob notice-blob-sm"><NoticeIconArt icon={opt.id} size={42} /></span>
              {opt.label} · {opt.category}
            </button>
          ))}
        </div>
      </div>
      <div>
        <span className="mb-1 block text-[13px] font-medium text-[var(--dim)]">Horário principal do evento (opcional)</span>
        <div className="flex flex-wrap items-center gap-2">
          <input type="datetime-local" value={eventAt} onChange={(e) => setEventAt(e.target.value)}
            aria-label="Data e hora principal do evento"
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2" />
          {eventAt && <Btn variant="chip" onClick={() => setEventAt("")}>Limpar horário</Btn>}
          {eventAt && !Number.isNaN(new Date(eventAt).getTime()) && (
            <span className="text-sm font-semibold text-[var(--dim)]">
              No cartaz: <NoticeRelativeTime eventAt={new Date(eventAt).toISOString()} now={ctx.now} />
            </span>
          )}
        </div>
        <span className="mt-1 block text-xs text-[var(--dim)]">A data/hora colocada aqui aparece automaticamente como tempo relativo no canto do cartaz e no pop-up.</span>
      </div>
      {eventAt && <NotifyLeadField value={notifyLeadMinutes} onChange={setNotifyLeadMinutes} />}
      <div>
        <span className="mb-1 block text-[13px] font-medium text-[var(--dim)]">Imagem de capa (opcional) — vira a miniatura embaixo do cartaz</span>
        {imageData ? (
          <div className="space-y-2">
            <img src={imageData} alt="Prévia da capa do aviso" className="aspect-[16/9] w-full rounded-xl object-cover sm:max-w-md" />
            <Btn variant="chip" onClick={() => setImageData("")}><Trash2 size={14} /> Tirar capa</Btn>
          </div>
        ) : (
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-medium">
            <ImagePlus size={16} /> Escolher imagem
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => void pickImage(e.target.files?.[0], false)} />
          </label>
        )}
      </div>
      <div>
        <span className="mb-1 block text-[13px] font-medium text-[var(--dim)]">Texto do aviso</span>
        <div className="flex flex-wrap gap-1 rounded-t-lg border border-b-0 border-[var(--border)] bg-[var(--surface)] p-1.5" role="toolbar" aria-label="Formatação do aviso">
          {tools.map((t) => (
            <button key={t.label} type="button" title={t.label} aria-label={t.label} onMouseDown={(e) => e.preventDefault()} onClick={t.run}
              className="inline-flex !min-h-9 items-center justify-center rounded-md px-2 text-[var(--dim)] hover:bg-[var(--surface2)] hover:text-[var(--text)]">
              {t.icon}
            </button>
          ))}
          <label title="Inserir imagem no texto" aria-label="Inserir imagem no texto"
            className="inline-flex !min-h-9 cursor-pointer items-center justify-center rounded-md px-2 text-[var(--dim)] hover:bg-[var(--surface2)] hover:text-[var(--text)]">
            <ImagePlus size={15} />
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => void pickImage(e.target.files?.[0], true)} />
          </label>
        </div>
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label="Texto do aviso"
          data-placeholder="Escreve o aviso aqui…"
          className="notice-body min-h-36 rounded-b-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm leading-relaxed outline-none focus:border-[var(--accent)]"
        />
        <div className="mt-2"><TimestampInserter editorRef={editorRef} /></div>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="inline-flex items-center gap-2"><input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} /> Fixar no topo</label>
        <label className="inline-flex items-center gap-2"><input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} /> Publicado (público vê)</label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Btn type="submit" variant="primary"><Check size={16} /> {initial ? "Salvar aviso" : "Publicar aviso"}</Btn>
        <Btn onClick={onClose}>Cancelar</Btn>
      </div>
    </form>
  );
}

// Botão de notificações: público e Guerra, na Hoje. A permissão é
// do navegador/aparelho; a antecedência (15/30/60) vem de cada
// aviso/batalha programada.
function NotificationsButton({ ctx }: { ctx: Ctx }) {
  const [on, setOn] = useState(() => notificationsEnabled() && notificationsSupported() && Notification.permission === "granted");
  if (!notificationsSupported()) {
    return <p className="mt-2 text-[13px] text-[var(--dim)]">🔔 Este navegador não suporta notificações.</p>;
  }
  const toggle = async () => {
    if (on) { disableNotifications(); setOn(false); ctx.notify("Notificações desligadas neste aparelho."); return; }
    const result = await enableNotifications();
    if (result === "granted") {
      setOn(true);
      ctx.notify("Notificações ativadas! Você recebe o aviso 15, 30 ou 60 min antes, conforme o programado. Mantém o site aberto ou instalado como aplicativo.");
    } else {
      ctx.notify("Permissão negada — libera as notificações nas configurações do navegador pra receber os avisos.");
    }
  };
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <Btn variant={on ? "chipOn" : "primary"} onClick={() => void toggle()}>
        {on ? <BellOff size={16} /> : <Bell size={16} />}
        {on ? "Notificações ativadas — tocar pra desligar" : "Ativar notificações"}
      </Btn>
      <span className="text-[13px] text-[var(--dim)]">Aviso antes da batalha e dos eventos do mural.</span>
    </div>
  );
}

function Hoje({ ctx }: { ctx: Ctx }) {
  const { data, now, nextBattle } = ctx;
  const weekly = nextWeekly(data.settings, now);
  const targetDate = nextBattle ? new Date(nextBattle.startsAt) : weekly;
  const counts = nextBattle ? presenceCounts(data, nextBattle.id) : null;
  const lowSupplies = data.supplies.filter((s) => s.status !== "ok" || (s.needed > 0 && s.quantity < s.needed));
  const priorityTargets = data.territories.filter((t) => t.priority >= 2).sort((a, b) => b.priority - a.priority);
  const ours = data.territories.filter((t) => t.status === "nossa");
  const noLegion = data.members.filter((m) => m.active === 1 && !m.legionId);
  const activeMembers = data.members.filter((m) => m.active === 1);
  const inactiveMembers = data.members.filter((m) => m.active !== 1);
  // Suprimentos agrupados pelo destino; sem destino vai por último.
  const supplyGroups = useMemo(() => {
    const groups = new Map<string, Supply[]>();
    for (const s of data.supplies) {
      const label = supplyDestinationLabel(data, s) || "Sem destino definido";
      groups.set(label, [...(groups.get(label) ?? []), s]);
    }
    return [...groups.entries()]
      .map(([label, items]) => ({ label, items, semDestino: label === "Sem destino definido" }))
      .sort((a, b) => Number(a.semDestino) - Number(b.semDestino) || a.label.localeCompare(b.label));
  }, [data]);
  const [claOpen, setClaOpen] = useState(false);
  const daysLabel = data.settings.battleDays.split(",").map((s) => DAY_NAMES[Number(s.trim())] ?? "").filter(Boolean).join(", ");

  return (
    <div className="space-y-3 sm:space-y-4">
      <section className="panel-ice rounded-2xl border border-[var(--accent)] p-4 sm:p-5 shadow-[0_0_32px_var(--glow-soft)]">
        <p className="text-[13px] font-medium uppercase tracking-widest text-[var(--dim)]">Próxima batalha</p>
        {targetDate ? (
          <>
            <p className="font-display ice-glow mt-1 text-[40px] font-extrabold uppercase leading-none text-[var(--accent)] sm:text-5xl">{countdownLabel(targetDate, now)}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--dim)]">
              {nextBattle ? `${nextBattle.title} · ` : "Pelo calendário semanal · "}
              {fmtDateTime(targetDate.toISOString())}
              {nextBattle?.targetId ? ` · Alvo: ${territoryName(data, nextBattle.targetId)}` : ""}
            </p>
          </>
        ) : (
          <p className="mt-1 text-sm text-[var(--dim)]">Sem batalha planejada e sem dias no calendário.{ctx.isGuerra ? " Ajusta em Guia e ajustes." : ""}</p>
        )}
        <p className="mt-2 text-[13px] text-[var(--dim)]">
          Calendário: {daysLabel || "—"} · {data.settings.battleStart}–{data.settings.battleEnd}
          {data.settings.meetingPoint ? ` · Encontro: ${data.settings.meetingPoint}` : ""}
        </p>
        <NotificationsButton ctx={ctx} />
        {ctx.isGuerra && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Btn variant="primary" onClick={() => ctx.go("batalhas")}><Swords size={16} /> Planejar batalha</Btn>
          </div>
        )}
      </section>

      <Avisos ctx={ctx} />

      {/* Mapa já aberto na tela Hoje, com a mesma navegação da aba Mapa */}
      <MapaHoje ctx={ctx} />


      {/* Área Batalha: para onde ir */}
      <Panel
        title="Batalha — para onde ir"
        action={ctx.isGuerra ? <Btn variant="chip" onClick={() => ctx.go("batalhas")}>Abrir batalhas</Btn> : undefined}
      >
        {nextBattle ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {nextBattle.targetId ? (
                <span className="inline-flex w-full min-w-0 items-center gap-2 rounded-xl border border-[var(--accent)] bg-[var(--surface2)] px-3 py-2 text-sm sm:w-auto">
                  <Crosshair size={16} className="shrink-0 text-[var(--accent)]" />
                  <span>Alvo principal:</span>
                  <TerritoryTarget data={data} id={nextBattle.targetId} width={64} />
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-[var(--border)] px-3 py-2 text-sm text-[var(--dim)]">
                  <Crosshair size={16} /> Alvo principal ainda não definido
                </span>
              )}
              {nextBattle.secondaryTargetId && (
                <span className="inline-flex w-full min-w-0 items-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-sm sm:w-auto">
                  <span className="shrink-0">2º alvo:</span>
                  <TerritoryTarget data={data} id={nextBattle.secondaryTargetId} width={64} />
                </span>
              )}
              {(nextBattle.meetingPoint || data.settings.meetingPoint) && (
                <span className="inline-flex w-full min-w-0 flex-wrap items-center gap-1.5 rounded-xl border border-[var(--border)] px-3 py-2 text-sm sm:w-auto">
                  📍 Encontro: <strong>{nextBattle.meetingPoint || data.settings.meetingPoint}</strong>
                </span>
              )}
            </div>
            {(nextBattle.strategy || nextBattle.planB) && (
              <div className="grid gap-3 text-sm sm:grid-cols-2">
                {nextBattle.strategy && (
                  <div><p className="font-semibold text-[var(--accent)]">Estratégia</p><p className="line-clamp-4 whitespace-pre-wrap">{nextBattle.strategy}</p></div>
                )}
                {nextBattle.planB && (
                  <div><p className="font-semibold text-[var(--accent)]">Plano B</p><p className="line-clamp-4 whitespace-pre-wrap">{nextBattle.planB}</p></div>
                )}
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-[var(--dim)]">
            {ctx.isGuerra
              ? "Nenhuma batalha planejada. Cria o plano com alvo principal e segundo alvo para todo mundo saber para onde ir."
              : "Nenhuma batalha planejada ainda. Quando a liderança fechar o plano, os alvos aparecem aqui."}
          </p>
        )}

        {(data.legions.length > 0 || data.teams.length > 0) && (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {data.legions.length > 0 && (
              <div>
                <h3 className="font-display mb-1.5 font-bold">Destino das legiões</h3>
                <ul className="space-y-1.5 text-sm">
                  {data.legions.map((l) => (
                    <li key={l.id} className="flex flex-wrap items-center gap-2">
                      <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: l.color }} />
                      <strong>{l.name}</strong>
                      <span aria-hidden className="text-[var(--dim)]">→</span>
                      <TerritoryTarget data={data} id={l.targetTerritoryId} width={52} />
                      {l.objective && <span className="basis-full pl-5 text-[var(--dim)] sm:basis-auto sm:pl-0">· {l.objective}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {data.teams.length > 0 && (
              <div>
                <h3 className="font-display mb-1.5 font-bold">Destino das equipes</h3>
                <ul className="space-y-1.5 text-sm">
                  {data.teams.map((t) => {
                    const slots = data.teamSlots.filter((s) => s.teamId === t.id);
                    const filled = slots.filter((s) => s.memberId).length;
                    return (
                      <li key={t.id} className="flex flex-wrap items-center gap-2">
                        <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: t.color }} />
                        <span aria-hidden>{terrainEmoji(data.mapItems.find((x) => x.id === t.targetTerritoryId)?.icon)}</span><strong>{t.name}</strong>
                        <span aria-hidden className="text-[var(--dim)]">→</span>
                        <TerritoryTarget data={data} id={t.targetTerritoryId} width={52} />
                        <span className="basis-full pl-5 text-[var(--dim)] sm:basis-auto sm:pl-0">
                          {slots.length > 0 ? `${filled}/${slots.length} vagas preenchidas` : ""}
                          {t.objective ? ` · ${t.objective}` : ""}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}

        {priorityTargets.length > 0 && (
          <div className="mt-4">
            <h3 className="font-display mb-1.5 font-bold">Alvos prioritários no mapa</h3>
            <ul className="divide-y divide-[var(--border)]">
              {priorityTargets.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span className="inline-flex items-center gap-2">
                    <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-white text-lg shadow-sm">{terrainEmoji(data.mapItems.find((x) => x.id === t.id)?.icon)}</span>
                    <span>🎯 <strong>{t.name}</strong>{t.level ? ` · Nv. ${t.level}` : ""} · {t.region}</span>
                  </span>
                  <span className="rounded-full px-2 py-0.5 text-xs font-semibold text-white" style={{ background: STATUS_COLOR[t.status] }}>
                    {STATUS_LABEL[t.status]}{t.owner ? ` · ${t.owner}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {ctx.isGuerra && !nextBattle && data.legions.length === 0 && data.teams.length === 0 && priorityTargets.length === 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn variant="primary" onClick={() => ctx.go("batalhas")}><Swords size={16} /> Planejar batalha</Btn>
            <Btn onClick={() => ctx.go("mapa")}><MapIcon size={16} /> Marcar alvos no mapa</Btn>
          </div>
        )}
      </Panel>

      {/* Área Suprimentos: para onde levar */}
      <Panel
        title="Suprimentos — para onde levar"
        action={ctx.isGuerra ? <Btn variant="chip" onClick={() => ctx.go("suprimentos")}>Abrir suprimentos</Btn> : undefined}
      >
        {data.supplies.length === 0 ? (
          <div>
            <p className="mb-3 text-sm text-[var(--dim)]">
              {ctx.isGuerra
                ? "Nenhum suprimento controlado. Cadastra os itens com responsável e destino para todo mundo saber o que levar e para onde."
                : "Nenhum suprimento controlado ainda."}
            </p>
            {ctx.isGuerra && <Btn variant="primary" onClick={() => ctx.go("suprimentos")}><Package size={16} /> Cadastrar suprimento</Btn>}
          </div>
        ) : (
          <div className="space-y-4">
            {supplyGroups.map((group) => (
              <div key={group.label}>
                <h3 className="font-display mb-1.5 flex flex-wrap items-center gap-2 font-bold">
                  📍 {group.label}
                  {group.semDestino && (
                    <span className="rounded-full border border-[var(--danger)] px-2 py-0.5 text-xs font-semibold text-[var(--danger)]">
                      definir destino
                    </span>
                  )}
                </h3>
                <ul className="divide-y divide-[var(--border)]">
                  {group.items.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                      <span>
                        <strong>{s.name}</strong>
                        <span className="text-[var(--dim)]">
                          {" "}· {s.quantity}{s.needed ? ` de ${s.needed}` : ""}
                          {s.responsible ? ` · leva: ${s.responsible}` : " · sem responsável"}
                        </span>
                      </span>
                      <span>{SUPPLY_STATUS[s.status]}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {/* Área Clã: quem está ativo ou não */}
      <Panel
        title="Clã — quem está ativo"
        action={<span className="flex shrink-0 gap-2"><Btn variant="chip" onClick={() => setClaOpen(!claOpen)} aria-expanded={claOpen}>{claOpen ? "Fechar ▴" : "Abrir ▾"}</Btn>{ctx.isGuerra && <Btn variant="chip" onClick={() => ctx.go("cla")}>Abrir clã</Btn>}</span>}
      >
        {data.members.length === 0 ? (
          <div>
            <p className="mb-3 text-sm text-[var(--dim)]">
              {ctx.isGuerra
                ? "Nenhum membro cadastrado. Cadastra a galera com a classe de cada um para todo mundo ver quem está ativo."
                : "Nenhum membro cadastrado ainda."}
            </p>
            {ctx.isGuerra && <Btn variant="primary" onClick={() => ctx.go("cla")}><Users size={16} /> Cadastrar membros</Btn>}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-[var(--dim)]">
              <strong className="text-[var(--text)]">{activeMembers.length} ativos</strong>
              {" · "}{inactiveMembers.length} inativos
              {" · "}{data.legions.length} legiões · {data.teams.length} equipes
              {noLegion.length > 0 ? ` · ${noLegion.length} sem legião` : ""}
              {nextBattle && counts
                ? ` · presença: ✅ ${counts.confirmado} · 🤔 ${counts.talvez} · ❌ ${counts.ausente} · ⏳ ${counts.semResposta}`
                : ""}
            </p>
            {!claOpen ? null : activeMembers.length > 0 ? (
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {activeMembers.map((m) => {
                  const p = nextBattle ? data.presence.find((x) => x.battleId === nextBattle.id && x.memberId === m.id) : undefined;
                  const legion = data.legions.find((l) => l.id === m.legionId);
                  return (
                    <li key={m.id} className="flex items-center gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface2)] px-3 py-2 text-sm">
                      <ClassIcon className={m.className} size={34} />
                      <span className="min-w-0 flex-1">
                        <strong className="block truncate">{m.name}</strong>
                        <span className="block truncate text-xs text-[var(--dim)]">
                          {m.className || "classe não definida"}
                          {m.level ? ` · Nv. ${m.level}` : ""}
                          {legion ? ` · ${legion.name}` : ""}
                        </span>
                      </span>
                      {nextBattle && (
                        <span
                          className="shrink-0 text-base"
                          title={p ? { confirmado: "Confirmado na próxima batalha", talvez: "Talvez na próxima batalha", ausente: "Ausente na próxima batalha" }[p.status] : "Sem resposta para a próxima batalha"}
                          aria-label={p ? { confirmado: "Confirmado", talvez: "Talvez", ausente: "Ausente" }[p.status] : "Sem resposta"}
                        >
                          {p ? { confirmado: "✅", talvez: "🤔", ausente: "❌" }[p.status] : "⏳"}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-[var(--dim)]">Ninguém ativo no momento.</p>
            )}
            {claOpen && inactiveMembers.length > 0 && (
              <details>
                <summary className="cursor-pointer text-sm font-medium text-[var(--dim)]">
                  Inativos / afastados ({inactiveMembers.length})
                </summary>
                <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {inactiveMembers.map((m) => (
                    <li key={m.id} className="flex items-center gap-2.5 rounded-xl border border-dashed border-[var(--border)] px-3 py-2 text-sm opacity-70">
                      <ClassIcon className={m.className} size={30} />
                      <span className="min-w-0">
                        <strong className="block truncate line-through">{m.name}</strong>
                        <span className="block truncate text-xs text-[var(--dim)]">{m.className || "classe não definida"}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}
      </Panel>

      <div className="grid gap-4 sm:grid-cols-2">
        <Panel title="Território">
          <ul className="space-y-1 text-sm">
            <li>Cidades nossas: <strong>{ours.length}</strong></li>
            <li>Aliadas: <strong>{data.territories.filter((t) => t.status === "aliada").length}</strong></li>
            <li>Inimigas: <strong>{data.territories.filter((t) => t.status === "inimiga").length}</strong></li>
            <li>A confirmar: <strong>{data.territories.filter((t) => t.status === "desconhecida").length}</strong></li>
          </ul>
        </Panel>
        <Panel title="Alertas">
          {lowSupplies.length === 0 && priorityTargets.length === 0 ? (
            <p className="text-sm text-[var(--dim)]">Nada pegando fogo. 🔥</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {lowSupplies.map((s) => (
                <li key={s.id} className="flex gap-1.5"><AlertTriangle size={15} className="mt-0.5 shrink-0 text-[var(--danger)]" />{s.name}: {s.quantity}/{s.needed || "?"}</li>
              ))}
              {priorityTargets.slice(0, 3).map((t) => (
                <li key={t.id} className="flex gap-1.5"><Crosshair size={15} className="mt-0.5 shrink-0 text-[var(--accent)]" />Alvo prioritário: {t.name}</li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

    </div>
  );
}

// Login do General: onde o general se cadastra (logado, pelo convite
// do dono) para o dono ou quem tem a tag dar o cargo Guerra. Quem já
// tem o cargo vê aqui o registro de quem se cadastrou e aprova.
function LoginGeneral({ ctx }: { ctx: Ctx }) {
  const access = ctx.data.access;
  const [nick, setNick] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  if (ctx.isGuerra) {
    return (
      <div className="space-y-4">
        <Panel title="Login do General">
          <p className="text-sm text-[var(--dim)]">
            Você já tem o cargo <strong className="text-[var(--text)]">Guerra</strong>
            {access.isOwner ? " (dono da central)" : access.name ? ` (${access.name})` : ""}.
            Abaixo fica o registro de quem se cadastrou como General: aprova para dar o cargo Guerra
            ou recusa o cadastro. Só o dono ou quem já tem a tag pode dar o cargo.
          </p>
          <div className="mt-3">
            <Btn onClick={ctx.authSignOut}>Sair</Btn>
          </div>
        </Panel>
        <CargoGuerra ctx={ctx} />
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <Panel title="Login do General">
        <p className="text-sm text-[var(--dim)]">
          Área dos generais da liderança. O público normal vê só a tela <strong className="text-[var(--text)]">Hoje</strong>;
          Mapa, Facções, Batalhas, Clã, Legiões, Equipes, Suprimentos, Diplomacia, Histórico e Guia e ajustes
          só abrem para quem tem o cargo <strong className="text-[var(--text)]">Guerra</strong>.
        </p>
        {access.loggedIn ? (
          <div className="mt-4 space-y-3">
            <p className="flex items-center gap-2 rounded-xl border border-[var(--accent)] bg-[var(--surface2)] px-3 py-2 text-sm">
              <Shield size={16} className="shrink-0 text-[var(--accent)]" />
              {access.pendingRequest
                ? <>Cadastro de General registrado{access.name ? ` (${access.name})` : ""} — aguardando o dono ou quem tem a tag Guerra aprovar. Quando aprovarem, as áreas da liderança abrem aqui mesmo.</>
                : <>Você está logado{access.name ? ` como ${access.name}` : ""}. Cadastra-se como General para o dono ver seu nome na lista e te dar o cargo Guerra.</>}
            </p>
            <form
              onSubmit={(e: FormEvent) => { e.preventDefault(); ctx.requestGuerra(nick.trim()); }}
              className="flex flex-wrap items-end gap-2"
            >
              <div className="min-w-52 flex-1">
                <Field label="Nick no jogo (opcional)">
                  <input value={nick} onChange={(e) => setNick(e.target.value)} maxLength={60} placeholder="Ex.: kamaroo" />
                </Field>
              </div>
              <Btn variant="primary" type="submit">
                <Crown size={16} /> {access.pendingRequest ? "Atualizar nick" : "Cadastrar-se como General"}
              </Btn>
              <Btn onClick={ctx.authSignOut}>Sair</Btn>
            </form>
          </div>
        ) : (
          <form
            className="mt-4 space-y-3"
            onSubmit={(e: FormEvent) => { e.preventDefault(); ctx.authSignIn({ email, password }); }}
          >
            <Field label="Nick no jogo (só no cadastro)">
              <input value={nick} onChange={(e) => setNick(e.target.value)} maxLength={60} placeholder="Ex.: kamaroo" autoComplete="nickname" />
            </Field>
            <Field label="E-mail">
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@exemplo.com" autoComplete="email" />
            </Field>
            <Field label="Senha">
              <input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </Field>
            <div className="flex flex-wrap gap-2">
              <Btn variant="primary" type="submit"><Crown size={16} /> Entrar</Btn>
              <Btn onClick={() => ctx.authSignUp({ email, password, nick })}>Cadastrar</Btn>
            </div>
            <p className="text-[13px] text-[var(--dim)]">
              Quem se cadastra fica registrado aqui para o dono (ou quem já tem a tag Guerra) dar o cargo.
              Sem o cargo, continua vendo só a tela Hoje.
            </p>
          </form>
        )}
      </Panel>
    </div>
  );
}

const REGIONS: Array<{ id: string; label: string; color: string; cx: number; cy: number }> = [
  { id: "Muspelheim", label: "Muspelheim", color: "#d64541", cx: 22, cy: 36 },
  { id: "Niflheim", label: "Niflheim", color: "#35a8dd", cx: 54, cy: 18 },
  { id: "Helheim", label: "Helheim", color: "#9b59d0", cx: 74, cy: 40 },
  { id: "Asgard", label: "Asgard", color: "#d9a441", cx: 23, cy: 68 },
  { id: "Vanaheim", label: "Vanaheim", color: "#e07b39", cx: 41, cy: 86 },
  { id: "Alfheim", label: "Alfheim", color: "#57ab5a", cx: 70, cy: 72 },
  { id: "Recursos", label: "Recursos", color: "#7fd8cf", cx: 48, cy: 54 },
  { id: "Núcleo", label: "Núcleo", color: "#ffd94d", cx: 48, cy: 50 },
];

// Navegação do mapa: escala + deslocamento (px) do conteúdo dentro da
// janela. Zoom pelos botões de lupa (+/−) e, opcionalmente, pelo
// scroll do mouse — este só com a caixa "ativar scroll do mouse"
// marcada E o mapa clicado/focado; fora isso o scroll é o da página.
// Pinça e clique duplo não dão zoom.
// Arrastar com o mouse/dedo move o mapa quando ampliado.
// Usado na aba Mapa e na caixa de mapa da tela Hoje.
function useMapView() {
  const [view, setView] = useState({ scale: 1, tx: 0, ty: 0 });
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const dragState = useRef<{ moved: boolean }>({ moved: false });

  const clampView = (v: { scale: number; tx: number; ty: number }) => {
    const el = viewportRef.current;
    const scale = Math.min(6, Math.max(1, v.scale));
    if (!el) return { scale, tx: v.tx, ty: v.ty };
    const w = el.clientWidth;
    const h = el.clientHeight;
    return {
      scale,
      tx: Math.min(0, Math.max(w - w * scale, v.tx)),
      ty: Math.min(0, Math.max(h - h * scale, v.ty)),
    };
  };

  const zoomAt = (factor: number, px?: number, py?: number) => {
    const el = viewportRef.current;
    if (!el) return;
    const cx = px ?? el.clientWidth / 2;
    const cy = py ?? el.clientHeight / 2;
    setView((v) => {
      const scale = Math.min(6, Math.max(1, v.scale * factor));
      const k = scale / v.scale;
      return clampView({ scale, tx: cx - (cx - v.tx) * k, ty: cy - (cy - v.ty) * k });
    });
  };

  const goRegion = (r: (typeof REGIONS)[number]) => {
    const el = viewportRef.current;
    if (!el) return;
    const scale = r.id === "Núcleo" ? 3.2 : 2.4;
    setView(clampView({
      scale,
      tx: el.clientWidth / 2 - (r.cx / 100) * el.clientWidth * scale,
      ty: el.clientHeight / 2 - (r.cy / 100) * el.clientHeight * scale,
    }));
  };

  const resetView = () => setView({ scale: 1, tx: 0, ty: 0 });

  const focusTerritory = (t: Territory) => {
    const el = viewportRef.current;
    if (!el) return;
    setView((v) => {
      const scale = Math.max(v.scale, 2.4);
      return clampView({
        scale,
        tx: el.clientWidth / 2 - (t.x / 100) * el.clientWidth * scale,
        ty: el.clientHeight / 2 - (t.y / 100) * el.clientHeight * scale,
      });
    });
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragState.current.moved = false;
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (Math.abs(dx) + Math.abs(dy) > 2) dragState.current.moved = true;
    if (view.scale > 1) {
      setView((v) => clampView({ ...v, tx: v.tx + dx, ty: v.ty + dy }));
    }
  };

  const endPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
  };

  return {
    view, viewportRef, dragState, zoomAt, goRegion, resetView, focusTerritory,
    onPointerDown, onPointerMove, endPointer,
    commitView: (v: { scale: number; tx: number; ty: number }) => setView(clampView(v)),
  };
}

type MapView = ReturnType<typeof useMapView>;

const TERRAIN_ICONS = [
  { id: "cidade", label: "Cidade", emoji: "🏰" },
  { id: "territorio", label: "Terreno", emoji: "⛺" },
  { id: "ponte", label: "Ponte", emoji: "🛣️" },
  { id: "trono", label: "Trono do Esplendor", emoji: "🌳" },
] as const;

// Mapa interativo com marcador limpo em cada local (sem imagem
// pequena do território): losango na cor do estado com o nível
// dentro; borda de gelo = alvo prioritário, borda branca =
// selecionado. Mesmo comportamento na aba Mapa e na tela Hoje.
function MapaInterativo({ territories, selectedId, onSelect, map, placing = false, onPlace, items = [], factions = [], selectedItemId = null, onSelectItem, onMoveItem, onEditItem, onClearItemSelection }: {
  territories: Territory[];
  selectedId: number | null;
  onSelect: (t: Territory) => void;
  map: MapView;
  placing?: boolean;
  onPlace?: (x: number, y: number) => void;
  items?: MapItem[]; factions?: Faction[];
  selectedItemId?: number | null;
  onSelectItem?: (item: MapItem) => void;
  onMoveItem?: (item: MapItem, x: number, y: number, size: number) => void;
  onEditItem?: (item: MapItem) => void;
  onClearItemSelection?: () => void;
}) {
  const { view, viewportRef, dragState, zoomAt, resetView } = map;
  // Escala proporcional sem estourar: o plano ja multiplica tudo por
  // view.scale, entao o tamanho interno e alvo-na-tela / escala.
  // Alvo cresce com sqrt(zoom) e tem teto (pin 22->34px, imagem ate
  // 1,6x o tamanho escolhido, rotulo 9->12px).
  const [vpSize, setVpSize] = useState({ w: 0, h: 0 });
  // Mobile: o mapa tem ~330px de largura, então círculo/rótulo no
  // tamanho do desktop viram poluição (76 terrenos um sobre o outro).
  // Itens encolhem proporcionalmente e o nome só aparece ao aproximar
  // (ou no terreno selecionado); no desktop nada muda.
  const isNarrow = vpSize.w > 0 && vpSize.w < 640;
  const itemScale = isNarrow ? Math.max(0.42, vpSize.w / 760) : 1;
  const growth = Math.min(1.6, Math.sqrt(view.scale));
  const pinScreen = (isNarrow ? 16 : 22) * Math.min(1.55, Math.sqrt(view.scale));
  const pinWidth = pinScreen / view.scale;
  const labelFont = (9 * Math.min(1.33, Math.sqrt(view.scale))) / view.scale;
  // Zoom por scroll: desligado por padrão; só funciona com a caixa
  // marcada E o mapa clicado/focado. Sem isso, scroll = página.
  const [scrollZoom, setScrollZoom] = useState(false);
  const [mapFocused, setMapFocused] = useState(false);
  const scrollZoomRef = useRef(false);
  const mapFocusedRef = useRef(false);
  scrollZoomRef.current = scrollZoom;
  mapFocusedRef.current = mapFocused;
  useEffect(() => {
    const el = viewportRef.current; if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!scrollZoomRef.current || !mapFocusedRef.current) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const delta = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * el.clientHeight : e.deltaY;
      const factor = Math.min(1.6, Math.max(0.625, Math.exp(-delta * 0.0016)));
      zoomAt(factor, e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [viewportRef]); // eslint-disable-line react-hooks/exhaustive-deps
  // Posição/tamanho já soltos, aguardando o banco confirmar: evita o
  // terreno "voltar" entre soltar e o refetch (soltou, colou).
  const [released, setReleased] = useState<{ id: number; x: number; y: number; size: number } | null>(null);
  useEffect(() => {
    if (!released) return;
    const it = items.find((i) => i.id === released.id);
    if (it && Math.abs(it.x - released.x) < 0.05 && Math.abs(it.y - released.y) < 0.05 && it.size === released.size) setReleased(null);
  }, [items, released]);
  useEffect(() => {
    const el = viewportRef.current; if (!el) return;
    const update = () => setVpSize({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update); ro.observe(el);
    return () => ro.disconnect();
  }, [viewportRef]);
  // Arrastar em tempo real sem trava: durante o gesto nada de
  // setState/re-render dos 76 terrenos — move só o elemento no DOM
  // (transform/left/top) e salva uma vez, ao soltar.
  const itemEls = useRef(new Map<number, HTMLDivElement>());
  const planeEl = useRef<HTMLDivElement | null>(null);
  const itemsLayerEl = useRef<HTMLDivElement | null>(null);
  const itemGesture = useRef<{ id: number; mode: "move" | "resize"; startX: number; startY: number; origX: number; origY: number; origSize: number; curX: number; curY: number; curSize: number; startLeft: number; startTop: number; moved: boolean; rectW: number; rectH: number } | null>(null);
  const sizeDraft = useRef<{ id: number; size: number } | null>(null);
  // Terreno não selecionado não captura o gesto: o arrastar continua
  // sendo pan do mapa. Só um toque/clique sem mover seleciona; depois
  // de selecionado (e só admin, pois onMoveItem só vem p/ ele) o
  // arrastar move o terreno.
  const pendingItemSelect = useRef<{ item: MapItem; startX: number; startY: number } | null>(null);
  const suppressClearClick = useRef(false);
  const applyItemSizeDom = (id: number, size: number) => {
    const el = itemEls.current.get(id); if (!el) return;
    const circle = Math.min(220, Math.max(isNarrow ? 20 : 30, size * growth * itemScale));
    el.style.width = `${circle}px`;
    const circ = el.querySelector<HTMLElement>("[data-terrain-circle]");
    if (circ) { circ.style.width = `${circle}px`; circ.style.height = `${circle}px`; circ.style.fontSize = `${circle * 0.52}px`; }
    const label = el.querySelector<HTMLElement>("[data-terrain-label]");
    if (label) label.style.fontSize = `${isNarrow ? Math.max(9, Math.min(11, circle * 0.3)) : Math.max(11, Math.min(15, circle * 0.24))}px`;
    const banner = el.querySelector<HTMLElement>("[data-terrain-banner]");
    if (banner) {
      banner.style.left = `${-circle * 0.42}px`;
      const img = banner.querySelector<HTMLElement>("img, span");
      const h = Math.max(14, circle * 0.62);
      if (img) { img.style.height = `${h}px`; img.style.width = `${Math.round(h * 0.74)}px`; }
    }
    const val = el.querySelector<HTMLElement>("[data-terrain-size]");
    if (val) val.textContent = `${size}px`;
  };
  const beginItem = (e: React.PointerEvent, item: MapItem, mode: "move" | "resize") => {
    if (!onMoveItem) return;
    e.stopPropagation(); e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const vp = viewportRef.current; if (!vp) return;
    const el = itemEls.current.get(item.id);
    const cur = released?.id === item.id ? released : item;
    itemGesture.current = {
      id: item.id, mode, startX: e.clientX, startY: e.clientY,
      origX: cur.x, origY: cur.y, origSize: cur.size,
      curX: cur.x, curY: cur.y, curSize: cur.size,
      startLeft: el ? parseFloat(el.style.left) || 0 : 0,
      startTop: el ? parseFloat(el.style.top) || 0 : 0,
      moved: false, rectW: vp.clientWidth * view.scale, rectH: vp.clientHeight * view.scale,
    };
    if (el) { el.style.zIndex = "60"; el.style.willChange = "left, top, width"; }
  };
  const moveItemGesture = (e: React.PointerEvent, item: MapItem) => {
    const g = itemGesture.current; if (!g || g.id !== item.id) return;
    e.stopPropagation();
    const dx = e.clientX - g.startX, dy = e.clientY - g.startY;
    if (Math.abs(dx) + Math.abs(dy) > 3) g.moved = true;
    const el = itemEls.current.get(item.id);
    if (g.mode === "move") {
      g.curX = Math.min(100, Math.max(0, g.origX + (dx / g.rectW) * 100));
      g.curY = Math.min(100, Math.max(0, g.origY + (dy / g.rectH) * 100));
      if (el) {
        // left/top na camada (sem tx/ty): acompanha o dedo 1:1.
        el.style.left = `${(g.curX / 100) * g.rectW}px`;
        el.style.top = `${(g.curY / 100) * g.rectH}px`;
      }
    } else {
      g.curSize = Math.min(200, Math.max(24, Math.round(g.origSize + dx / growth)));
      applyItemSizeDom(item.id, g.curSize);
    }
  };
  const endItemGesture = (e: React.PointerEvent, item: MapItem) => {
    const g = itemGesture.current; if (!g || g.id !== item.id) return;
    e.stopPropagation();
    itemGesture.current = null;
    const el = itemEls.current.get(item.id);
    if (el) el.style.willChange = "";
    if (g.moved) {
      const final = { id: item.id, x: Math.round(g.curX * 10) / 10, y: Math.round(g.curY * 10) / 10, size: g.curSize };
      setReleased(final);
      onMoveItem?.(item, final.x, final.y, final.size);
    } else if (g.mode === "move") onSelectItem?.(item);
  };
  // Pan do mapa também direto no DOM (transform das duas camadas),
  // commit no estado só ao soltar: sem re-render durante o arrastar.
  const panGesture = useRef<{ pointerId: number; lastX: number; lastY: number; tx: number; ty: number; total: number } | null>(null);
  const applyPanDom = (tx: number, ty: number) => {
    if (planeEl.current) planeEl.current.style.transform = `translate(${tx}px, ${ty}px) scale(${view.scale})`;
    if (itemsLayerEl.current) itemsLayerEl.current.style.transform = `translate(${tx}px, ${ty}px)`;
  };
  const clampPan = (tx: number, ty: number) => ({
    tx: Math.min(0, Math.max(vpSize.w - vpSize.w * view.scale, tx)),
    ty: Math.min(0, Math.max(vpSize.h - vpSize.h * view.scale, ty)),
  });
  return (
    <div className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface2)]">
      <div
        ref={viewportRef}
        role="application"
        tabIndex={0}
        aria-label="Mapa base dos territórios. Arrasta para navegar e usa os botões de lupa para dar zoom. Com a caixa ativar scroll do mouse marcada e o mapa clicado, o scroll também dá zoom."
        className={`relative h-[268px] w-full touch-none select-none outline-none sm:aspect-[3840/2170] sm:h-auto ${mapFocused && scrollZoom ? "ring-2 ring-inset ring-cyan-500" : ""} ${placing ? "cursor-crosshair" : view.scale > 1 ? "cursor-grab active:cursor-grabbing" : ""}`}
        onFocus={() => setMapFocused(true)}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setMapFocused(false); }}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLDivElement).focus({ preventScroll: true });
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          panGesture.current = { pointerId: e.pointerId, lastX: e.clientX, lastY: e.clientY, tx: view.tx, ty: view.ty, total: 0 };
          dragState.current.moved = false;
        }}
        onPointerMove={(e) => {
          const g = panGesture.current;
          if (!g || g.pointerId !== e.pointerId || view.scale <= 1) return;
          const dx = e.clientX - g.lastX, dy = e.clientY - g.lastY;
          g.lastX = e.clientX; g.lastY = e.clientY;
          g.total += Math.abs(dx) + Math.abs(dy);
          if (g.total > 4) dragState.current.moved = true;
          const c = clampPan(g.tx + dx, g.ty + dy);
          g.tx = c.tx; g.ty = c.ty;
          applyPanDom(g.tx, g.ty);
        }}
        onPointerUp={(e) => {
          const g = panGesture.current;
          panGesture.current = null;
          if (g && (g.tx !== view.tx || g.ty !== view.ty)) map.commitView({ scale: view.scale, tx: g.tx, ty: g.ty });
          const pending = pendingItemSelect.current;
          pendingItemSelect.current = null;
          if (pending && !dragState.current.moved && Math.abs(e.clientX - pending.startX) + Math.abs(e.clientY - pending.startY) <= 5) {
            suppressClearClick.current = true;
            onSelectItem?.(pending.item);
          }
        }}
        onPointerCancel={() => {
          const g = panGesture.current;
          panGesture.current = null; pendingItemSelect.current = null;
          if (g) map.commitView({ scale: view.scale, tx: g.tx, ty: g.ty });
        }}
        onClick={(e) => {
          if (suppressClearClick.current) { suppressClearClick.current = false; return; }
          if (!dragState.current.moved && !(e.target as HTMLElement).closest("[data-map-item]")) onClearItemSelection?.();
        }}
      >
        <div
          ref={planeEl}
          data-map-plane
          className="absolute inset-0 will-change-transform"
          style={{ transform: `translate(${view.tx}px, ${view.ty}px) scale(${view.scale})`, transformOrigin: "0 0" }}
          onClick={(e) => {
            if (dragState.current.moved || !placing || !onPlace) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
            const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
            onPlace(Math.round(x * 10) / 10, Math.round(y * 10) / 10);
          }}
        >
          <img src={mapaBase} alt="Mapa base dos territórios do Ragnarok Yggdrasil: Muspelheim, Niflheim, Helheim, Asgard, Vanaheim e Alfheim" className="block h-full w-full" draggable={false} />
          {/* Banner "Guerra do Território" (imagem enviada pelo usuário) sobre o "Select a Realm" do mapa base */}
          <img
            src={guerraDoTerritorio}
            alt="Guerra do Território"
            draggable={false}
            className="pointer-events-none absolute left-0 top-0 block w-[24%] rounded-r-full"
          />
          {territories.map((t) => {
            const selected = selectedId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                aria-label={`${t.name}, ${STATUS_LABEL[t.status]}${t.level ? `, nível ${t.level}` : ""}, ${t.region}`}
                title={`${t.name} — ${STATUS_LABEL[t.status]}`}
                onClick={(e) => { e.stopPropagation(); if (!dragState.current.moved) onSelect(t); }}
                className="absolute -translate-x-1/2 -translate-y-1/2 !min-h-0 p-0"
                style={{
                  left: `${t.x}%`, top: `${t.y}%`,
                  width: t.imageData ? Math.min(180, (t.imageSize || 96) * growth) / view.scale : pinWidth,
                  height: t.imageData ? "auto" : pinWidth,
                  zIndex: selected ? 30 : t.priority >= 2 ? 20 : 10,
                }}
              >
                {t.imageData ? (
                  <span className="relative block">
                    <img src={t.imageData} alt="" draggable={false} className="pointer-events-none block h-auto w-full drop-shadow"
                      style={{ outline: selected ? "2px dashed #0891b2" : undefined, outlineOffset: 2 }} />
                    <span aria-hidden className="absolute -left-1 -top-1 flex items-center justify-center rounded-full border border-white bg-[#334155] font-black text-white shadow"
                      style={{ width: (18 * Math.min(1.33, Math.sqrt(view.scale))) / view.scale, height: (18 * Math.min(1.33, Math.sqrt(view.scale))) / view.scale, fontSize: (10 * Math.min(1.33, Math.sqrt(view.scale))) / view.scale }}>{t.level ?? "?"}</span>
                  </span>
                ) : (
                <span
                  aria-hidden
                  className="flex h-full w-full rotate-45 items-center justify-center rounded-[24%] font-black text-white shadow-md"
                  style={{
                    background: "#334155",
                    border: selected ? "3px solid #fff" : t.priority >= 2 ? "3px solid #7fe7ff" : "2px solid rgba(255,255,255,.9)",
                    fontSize: pinWidth * 0.42,
                  }}
                >
                  <span className="-rotate-45">{t.level ?? "?"}</span>
                </span>
                )}

                {t.priority >= 2 && (
                  <span aria-hidden className="absolute -right-2 -top-2.5 drop-shadow" style={{ fontSize: pinWidth * 0.5 }}>🎯</span>
                )}
                {(t.imageData || view.scale >= 1.7) && (
                  <span
                    className="pointer-events-none absolute left-1/2 top-full mt-0.5 w-max -translate-x-1/2 whitespace-nowrap rounded bg-black/55 px-1 py-px text-center font-semibold leading-tight text-white"
                    style={{ fontSize: labelFont }}
                  >
                    {t.name}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div ref={itemsLayerEl} className="pointer-events-none absolute inset-0 will-change-transform" style={{ transform: `translate(${view.tx}px, ${view.ty}px)` }}>
          {items.map((item) => {
            const pos = released?.id === item.id ? released : item;
            const selected = selectedItemId === item.id;
            const faction = factions.find((f) => f.slug === item.faction) ?? null;
            const emoji = TERRAIN_ICONS.find((i) => i.id === item.icon)?.emoji ?? "⛺";
            const effSize = pos.size;
            const circle = Math.min(220, Math.max(isNarrow ? 20 : 30, effSize * growth * itemScale));
            const screenX = (pos.x / 100) * vpSize.w * view.scale;
            const screenY = view.ty + (pos.y / 100) * vpSize.h * view.scale;
            return (
            <div key={`item-${item.id}`} ref={(el) => { if (el) itemEls.current.set(item.id, el); else itemEls.current.delete(item.id); }} data-map-item role={onMoveItem ? "button" : undefined}
              aria-label={item.name || "Terreno"} title={onMoveItem ? `${item.name} — arrasta p/ mover, canto ↘ tamanho, ✎ editar` : item.name}
              onPointerDown={(e) => {
                if (!onMoveItem) return;
                if (selected) beginItem(e, item, "move");
                else pendingItemSelect.current = { item, startX: e.clientX, startY: e.clientY };
              }} onPointerMove={(e) => moveItemGesture(e, item)}
              onPointerUp={(e) => endItemGesture(e, item)} onPointerCancel={(e) => endItemGesture(e, item)}
              onClick={(e) => { if (selected) e.stopPropagation(); }}
              className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 touch-none select-none ${onMoveItem && selected ? "cursor-grab active:cursor-grabbing" : onMoveItem ? "cursor-pointer" : ""}`}
              style={{ left: screenX, top: (pos.y / 100) * vpSize.h * view.scale, width: circle, zIndex: selected ? 40 : 25 }}>
              <span data-terrain-circle className={`relative mx-auto flex items-center justify-center rounded-full bg-white shadow-md ${onMoveItem ? "pointer-events-auto" : ""}`}
                style={{ width: circle, height: circle, border: selected ? "3px solid #0891b2" : "2px solid rgba(15,23,42,.25)", fontSize: circle * 0.52, lineHeight: 1 }}>
                <span aria-hidden style={{ fontFamily: "\"Apple Color Emoji\", \"Segoe UI Emoji\", \"Noto Color Emoji\", sans-serif", textRendering: "optimizeLegibility" }}>{emoji}</span>
                {faction && <span data-terrain-banner className="absolute top-1/2 -translate-y-1/2" style={{ left: -circle * 0.42 }}><FactionBanner faction={faction} height={Math.max(14, circle * 0.62)} /></span>}
              </span>
              {item.name && (!isNarrow || view.scale >= 1.6 || selected) && <span data-terrain-label className="pointer-events-none absolute left-1/2 top-full mt-1 block w-max max-w-[min(240px,72vw)] -translate-x-1/2 whitespace-normal break-words rounded-md bg-white px-1.5 py-0.5 text-center font-semibold leading-tight text-black shadow-md ring-1 ring-black/10 sm:mt-1.5 sm:px-2 sm:py-1 sm:leading-snug"
                style={{ fontSize: isNarrow ? Math.max(9, Math.min(11, circle * 0.3)) : Math.max(11, Math.min(15, circle * 0.24)) }}>{item.name}</span>}
              {onMoveItem && selected && (
                <span className={`pointer-events-auto absolute left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-white/95 p-1 shadow-lg ring-1 ring-black/15 ${screenY < 110 ? "top-full mt-16" : "bottom-full mb-2"}`}
                  onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
                  <button type="button" aria-label="Diminuir terreno" title="Diminuir"
                    onClick={() => { const ns = Math.max(24, effSize - 8); setReleased({ id: item.id, x: pos.x, y: pos.y, size: ns }); onMoveItem(item, pos.x, pos.y, ns); }}
                    className="flex h-8 w-8 !min-h-0 items-center justify-center rounded-full bg-slate-100 p-0 text-lg font-black text-slate-800">−</button>
                  <input type="range" min={24} max={200} step={2} value={effSize} aria-label="Tamanho do terreno"
                    className="w-16 accent-cyan-700 sm:w-24"
                    onChange={(e) => { const ns = Number(e.target.value); sizeDraft.current = { id: item.id, size: ns }; applyItemSizeDom(item.id, ns); }}
                    onPointerUp={() => { if (sizeDraft.current?.id === item.id) { const ns = sizeDraft.current.size; sizeDraft.current = null; setReleased({ id: item.id, x: pos.x, y: pos.y, size: ns }); onMoveItem(item, pos.x, pos.y, ns); } }}
                    onBlur={() => { if (sizeDraft.current?.id === item.id) { const ns = sizeDraft.current.size; sizeDraft.current = null; setReleased({ id: item.id, x: pos.x, y: pos.y, size: ns }); onMoveItem(item, pos.x, pos.y, ns); } }} />
                  <button type="button" aria-label="Aumentar terreno" title="Aumentar"
                    onClick={() => { const ns = Math.min(200, effSize + 8); setReleased({ id: item.id, x: pos.x, y: pos.y, size: ns }); onMoveItem(item, pos.x, pos.y, ns); }}
                    className="flex h-8 w-8 !min-h-0 items-center justify-center rounded-full bg-slate-100 p-0 text-lg font-black text-slate-800">+</button>
                  <span data-terrain-size className="min-w-10 text-center text-xs font-bold text-slate-700">{effSize}px</span>
                  {onEditItem && <button type="button" aria-label="Editar terreno" title="Editar terreno"
                    onClick={() => onEditItem(item)}
                    className="flex h-8 w-8 !min-h-0 items-center justify-center rounded-full bg-cyan-600 p-0 text-sm text-white">✎</button>}
                  <span aria-label="Arrastar para aumentar ou diminuir" title="Arrastar: tamanho"
                    onPointerDown={(e) => beginItem(e, item, "resize")} onPointerMove={(e) => moveItemGesture(e, item)}
                    onPointerUp={(e) => endItemGesture(e, item)} onPointerCancel={(e) => endItemGesture(e, item)}
                    className="flex h-8 w-8 cursor-nwse-resize touch-none items-center justify-center rounded-full bg-slate-100 text-sm font-black text-slate-800">↘</span>
                </span>)}
            </div>); })}
        </div>
      </div>
      <div className="map-controls absolute right-1.5 top-1.5 flex flex-col gap-1 sm:right-2 sm:top-2 sm:gap-1.5">
        <Btn variant="chip" ariaLabel="Aproximar mapa" onClick={() => zoomAt(1.4)}><ZoomIn size={16} /></Btn>
        <Btn variant="chip" ariaLabel="Afastar mapa" onClick={() => zoomAt(1 / 1.4)}><ZoomOut size={16} /></Btn>
        <Btn variant="chip" ariaLabel="Ver mapa inteiro" onClick={resetView}><Maximize size={16} /></Btn>
      </div>
      <p className="absolute bottom-1.5 left-1.5 max-w-[52%] rounded bg-black/60 px-2 py-1 text-[10px] font-medium leading-tight text-white sm:bottom-2 sm:left-2 sm:max-w-none sm:text-[11px]">
        {Math.round(view.scale * 100)}%<span className="hidden sm:inline"> · arrasta p/ navegar · {scrollZoom ? (mapFocused ? "scroll p/ zoom" : "clica no mapa p/ scroll dar zoom") : "lupa p/ zoom"}</span><span className="sm:hidden"> · arrasta · lupa p/ zoom</span>
      </p>
      <label className="absolute bottom-2 right-2 hidden cursor-pointer md:flex items-center gap-2 rounded-full bg-white/95 px-3 py-2 text-xs font-semibold text-slate-800 shadow-md ring-1 ring-black/15">
        <input type="checkbox" checked={scrollZoom} onChange={(e) => setScrollZoom(e.target.checked)}
          aria-label="ativar scroll do mouse" className="h-4 w-4 shrink-0 accent-cyan-700" />
        ativar scroll do mouse
      </label>
    </div>
  );
}

// Caixa de mapa da tela Hoje: o mapa já aberto embaixo do banner da
// próxima batalha, navegando igual ao da aba Mapa. Tocar num local
// mostra o marcador e o estado dele logo abaixo.
function MapaHoje({ ctx }: { ctx: Ctx }) {
  const { data } = ctx; const map = useMapView();
  return (<Panel title="Mapa dos territórios"><div className="space-y-3">
    <MapaInterativo territories={[]} selectedId={null} onSelect={() => {}} map={map} items={data.mapItems} factions={data.factions} />
    <p className="text-xs leading-relaxed text-[var(--dim)] sm:text-[13px]">Mapa limpo: os terrenos são adicionados manualmente pelo admin. Arrasta para navegar e usa a lupa (+/−) para dar zoom.</p>
  </div></Panel>);
}

function MapItemForm({ initial, factions, onSave, onCancel, onDelete }: {
  initial: { id?: number; name: string; faction: string; icon: string; x: number; y: number; size: number };
  factions: Faction[];
  onSave: (v: { id?: number; name: string; faction: string; icon: string; x: number; y: number; size: number }) => void;
  onCancel: () => void; onDelete?: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [faction, setFaction] = useState(initial.faction);
  const [icon, setIcon] = useState(initial.icon || "territorio");
  const [size, setSize] = useState(initial.size || 56);
  const [error, setError] = useState("");
  const chosenFaction = factions.find((f) => f.slug === faction) ?? null;
  const emoji = TERRAIN_ICONS.find((i) => i.id === icon)?.emoji ?? "⛺";
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-2 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={initial.id ? "Editar terreno" : "Adicionar terreno"}
      onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="max-h-[94vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xl">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold">{initial.id ? "Editar terreno" : "Adicionar terreno"}</h2>
          <Btn variant="chip" ariaLabel="Fechar" onClick={onCancel}><X size={16} /></Btn>
        </div>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) { setError("Dá um nome para o terreno."); return; } onSave({ ...(initial.id ? { id: initial.id } : {}), name: name.trim(), faction, icon, x: initial.x, y: initial.y, size }); }}>
          <div className="flex flex-col items-center py-2" aria-label="Prévia do terreno">
            <span className="relative flex items-center justify-center rounded-full bg-white shadow-md" style={{ width: size, height: size, fontSize: size * 0.52, border: "2px solid rgba(15,23,42,.25)" }}>
              {emoji}{chosenFaction && <span className="absolute top-1/2 -translate-y-1/2" style={{ left: -size * 0.42 }}><FactionBanner faction={chosenFaction} height={Math.max(16, size * 0.62)} /></span>}
            </span>
            <span className="mt-1.5 block w-max max-w-[min(280px,80vw)] whitespace-normal break-words rounded-md bg-white px-2.5 py-1 text-center text-sm font-semibold leading-snug text-black shadow-md ring-1 ring-black/10">{name.trim() || "Nome do terreno"}</span>
          </div>
          <Field label="1. Nome do terreno *"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Terra da Gênese" autoFocus /></Field>
          <Field label="2. Facção">
            <select value={faction} onChange={(e) => setFaction(e.target.value)} aria-label="Facção do terreno">
              <option value="">Não conquistado</option>
              {factions.map((f) => <option key={f.slug} value={f.slug}>{f.name}</option>)}
            </select>
          </Field>
          <Field label="3. Ícone">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Ícone do terreno">
              {TERRAIN_ICONS.map((i) => (
                <button key={i.id} type="button" aria-pressed={icon === i.id} onClick={() => setIcon(i.id)}
                  className={`flex !min-h-16 flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-medium ${icon === i.id ? "border-[var(--accent)] bg-[var(--surface2)]" : "border-[var(--border)] text-[var(--dim)]"}`}>
                  <span className="text-2xl" aria-hidden>{i.emoji}</span>{i.label}
                </button>))}
            </div>
          </Field>
          <Field label={`Tamanho: ${size}px`}>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="Diminuir tamanho" onClick={() => setSize((v) => Math.max(24, v - 8))} className="flex h-10 w-10 shrink-0 !min-h-0 items-center justify-center rounded-full bg-[var(--surface2)] p-0 text-xl font-black">−</button>
              <input type="range" min={24} max={200} step={2} value={size} aria-label="Tamanho do terreno" className="min-w-0 flex-1" onChange={(e) => setSize(Number(e.target.value))} />
              <button type="button" aria-label="Aumentar tamanho" onClick={() => setSize((v) => Math.min(200, v + 8))} className="flex h-10 w-10 shrink-0 !min-h-0 items-center justify-center rounded-full bg-[var(--surface2)] p-0 text-xl font-black">+</button>
            </div>
          </Field>
          {error && <p role="alert" className="text-sm text-[var(--danger)]">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <Btn variant="primary" type="submit"><Check size={16} /> {initial.id ? "Salvar terreno" : "Adicionar ao mapa"}</Btn>
            <Btn onClick={onCancel}>Cancelar</Btn>
            {onDelete && <Btn variant="danger" onClick={onDelete}><Trash2 size={15} /> Remover terreno</Btn>}
          </div>
        </form>
      </div>
    </div>);
}

function Mapa({ ctx, initialRegion = "todas" }: { ctx: Ctx; initialRegion?: string }) {
  const { data } = ctx; const map = useMapView();
  const goRegionInitial = map.goRegion;
  useEffect(() => { if (initialRegion === "todas") return; const region = REGIONS.find((r) => r.id === initialRegion); if (!region) return; const raf = requestAnimationFrame(() => goRegionInitial(region)); return () => cancelAnimationFrame(raf); }, [initialRegion]); // eslint-disable-line
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const [draft, setDraft] = useState<{ id?: number; name: string; faction: string; icon: string; x: number; y: number; size: number } | null>(null);
  const [search, setSearch] = useState("");
  const items = data.mapItems.filter((i) => i.name.toLowerCase().includes(search.toLowerCase()));
  return (<div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      <input aria-label="Buscar terreno" placeholder="Buscar terreno…" value={search} onChange={(e) => setSearch(e.target.value)} className="min-w-48 flex-1" />
      {ctx.isMapAdmin && <Btn variant="primary" onClick={() => setDraft({ name: "", faction: "", icon: "territorio", x: 50, y: 50, size: 56 })}><Plus size={16} /> Adicionar Terreno</Btn>}
    </div>
    <MapaInterativo territories={[]} selectedId={null} onSelect={() => {}} map={map} items={items} factions={data.factions}
      selectedItemId={selectedItemId}
      onSelectItem={ctx.isMapAdmin ? (item) => setSelectedItemId(item.id) : undefined}
      onEditItem={ctx.isMapAdmin ? (item) => { setSelectedItemId(item.id); setDraft({ ...item }); } : undefined}
      onMoveItem={ctx.isMapAdmin ? (item, x, y, size) => ctx.saveMapItem({ ...item, x, y, size }) : undefined}
      onClearItemSelection={() => { setSelectedItemId(null); setDraft(null); }} />
    <p className="text-[13px] text-[var(--dim)]">{ctx.isMapAdmin ? "Arrasta em qualquer lugar para navegar no mapa. Toca num terreno para selecionar e arrasta o selecionado para posicionar; canto ↘ ou slider aumenta/diminui. Clicar fora fecha a edição." : "Mapa limpo: só o admin adiciona, move ou remove terrenos. Você pode navegar e dar zoom."} {data.mapItems.length} terreno(s) no mapa.</p>
    {draft && ctx.isMapAdmin && <MapItemForm key={`${draft.id ?? "new"}-${draft.x}-${draft.y}`} initial={draft} factions={data.factions} onCancel={() => setDraft(null)}
      onSave={(v) => { ctx.saveMapItem(v); setDraft(null); }}
      onDelete={draft.id ? () => { ctx.deleteMapItem(draft.id!); setDraft(null); setSelectedItemId(null); } : undefined} />}
  </div>);
}

function TerritoryForm({ initial, onSave, onCancel, onDelete }: {
  initial: Territory | null;
  onSave: (v: Parameters<typeof api.saveTerritory>[0]) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [level, setLevel] = useState(initial?.level?.toString() ?? "");
  const [region, setRegion] = useState(initial?.region ?? "");
  const [owner, setOwner] = useState(initial?.owner ?? "");
  const [status, setStatus] = useState<Territory["status"]>(initial?.status ?? "desconhecida");
  const [priority, setPriority] = useState(initial?.priority ?? 0);
  const [defender, setDefender] = useState(initial?.defender ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [error, setError] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError("Dá um nome para a cidade."); return; }
    onSave({
      ...(initial ? { id: initial.id } : {}),
      name: name.trim(),
      level: level ? Number(level) : null,
      region, owner, status, priority,
      x: initial?.x ?? 50, y: initial?.y ?? 50,
      defender, notes,
      imageData: initial?.imageData ?? "", imageSize: initial?.imageSize ?? 96,
    });
  };

  return (
    <Panel title={initial ? `Editar ${initial.name}` : "Novo território"}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome da cidade *"><input value={name} onChange={(e) => setName(e.target.value)} {...FIELDS.saveTerritory.name} /></Field>
        <Field label="Nível"><input type="number" {...FIELDS.saveTerritory.level} value={level} onChange={(e) => setLevel(e.target.value)} /></Field>
        <Field label="Região / reino do mapa">
          <input value={region} onChange={(e) => setRegion(e.target.value)} {...FIELDS.saveTerritory.region} placeholder="Muspelheim, Asgard, Recursos, Núcleo…" list="regioes-mapa" />
          <datalist id="regioes-mapa">
            {REGIONS.map((r) => <option key={r.id} value={r.id} />)}
          </datalist>
        </Field>
        <Field label="Dono atual (guild/reino)"><input value={owner} onChange={(e) => setOwner(e.target.value)} {...FIELDS.saveTerritory.owner} /></Field>
        <Field label="Estado para nós">
          <select value={status} onChange={(e) => setStatus(e.target.value as Territory["status"])}>
            {Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Prioridade de alvo (0–3)">
          <select value={priority} onChange={(e) => setPriority(Number(e.target.value))}>
            <option value={0}>0 — nenhuma</option>
            <option value={1}>1 — baixa</option>
            <option value={2}>2 — alta 🎯</option>
            <option value={3}>3 — máxima 🎯🎯</option>
          </select>
        </Field>
        <Field label="Defesa conhecida"><input value={defender} onChange={(e) => setDefender(e.target.value)} {...FIELDS.saveTerritory.defender} placeholder="Quem defende, força estimada…" /></Field>
        <Field label="Observações"><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} {...FIELDS.saveTerritory.notes} /></Field>
        {error && <p role="alert" className="text-sm text-[var(--danger)] sm:col-span-2">{error}</p>}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Btn variant="primary" type="submit"><Check size={16} /> Salvar</Btn>
          <Btn onClick={onCancel}>Cancelar</Btn>
          {onDelete && <Btn variant="danger" onClick={onDelete}><Trash2 size={15} /> Excluir</Btn>}
        </div>
      </form>
    </Panel>
  );
}

function Batalhas({ ctx }: { ctx: Ctx }) {
  const { data } = ctx;
  const [editing, setEditing] = useState<Battle | "new" | null>(null);
  const [openId, setOpenId] = useState<number | null>(ctx.nextBattle?.id ?? null);
  const upcoming = data.battles.filter((b) => b.status === "planejada" || b.status === "andamento");
  const open = data.battles.find((b) => b.id === openId) ?? null;

  const newFromSchedule = (): Battle | "new" => "new";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Calendário e planos</h2>
        <Btn variant="primary" onClick={() => setEditing(newFromSchedule())}><Plus size={16} /> Nova batalha</Btn>
      </div>

      {editing !== null && (
        <BattleForm
          key={editing === "new" ? "new" : editing.id}
          ctx={ctx}
          initial={editing === "new" ? null : editing}
          onCancel={() => setEditing(null)}
          onSave={(v) => { ctx.saveBattle(v); setEditing(null); }}
          onDelete={editing !== "new" ? () => { ctx.deleteBattle(editing.id); setEditing(null); setOpenId(null); } : undefined}
        />
      )}

      {upcoming.length === 0 && editing === null && (
        <Empty text="Nenhuma batalha planejada. Cria o plano da próxima guerra: alvo, estratégia, plano B e presença." />
      )}

      <ul className="space-y-3">
        {upcoming.map((b) => {
          const c = presenceCounts(data, b.id);
          return (
            <li key={b.id} className="panel-ice rounded-2xl border border-[var(--border)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-display text-lg font-bold">{b.title}</p>
                  <p className="text-sm text-[var(--dim)]">
                    {fmtDateTime(b.startsAt)} · {BATTLE_STATUS[b.status]}
                  </p>
                  {(b.targetId || b.secondaryTargetId) && (
                    <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                      {b.targetId && (
                        <span className="inline-flex items-center gap-2">
                          <span aria-hidden>🎯</span>
                          <TerritoryTarget data={data} id={b.targetId} width={64} />
                        </span>
                      )}
                      {b.secondaryTargetId && (
                        <span className="inline-flex items-center gap-2">
                          <span className="text-[var(--dim)]">2º alvo:</span>
                          <TerritoryTarget data={data} id={b.secondaryTargetId} width={64} />
                        </span>
                      )}
                    </p>
                  )}
                  <p className="mt-1 text-sm">✅ {c.confirmado} · 🤔 {c.talvez} · ❌ {c.ausente} · ⏳ {c.semResposta} sem resposta</p>
                </div>
                <div className="flex gap-2">
                  <Btn variant="chip" onClick={() => setOpenId(openId === b.id ? null : b.id)}>
                    {openId === b.id ? "Fechar" : "Abrir plano"}
                  </Btn>
                  <Btn variant="chip" onClick={() => setEditing(b)}><Pencil size={14} /> Editar</Btn>
                </div>
              </div>
              {open?.id === b.id && <BattleDetail ctx={ctx} battle={b} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function BattleDetail({ ctx, battle }: { ctx: Ctx; battle: Battle }) {
  const { data } = ctx;
  const [checkText, setCheckText] = useState("");
  const [copied, setCopied] = useState(false);
  const items = data.checklist.filter((i) => i.battleId === battle.id);
  const activeMembers = data.members.filter((m) => m.active === 1);

  const orderText = useMemo(() => buildOrder(ctx, battle), [ctx, battle]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(orderText);
      setCopied(true);
      ctx.notify("Ordem do dia copiada. Cola no WhatsApp/Discord do clã.");
    } catch {
      ctx.notify("Não deu para copiar automaticamente — seleciona o texto e copia manualmente.");
    }
  };

  return (
    <div className="mt-4 space-y-4 border-t border-[var(--border)] pt-4">
      {(battle.meetingPoint || battle.strategy || battle.planB) && (
        <div className="grid gap-3 text-sm sm:grid-cols-3">
          {battle.meetingPoint && <div><p className="font-semibold text-[var(--accent)]">Ponto de encontro</p><p className="whitespace-pre-wrap">{battle.meetingPoint}</p></div>}
          {battle.strategy && <div><p className="font-semibold text-[var(--accent)]">Estratégia</p><p className="whitespace-pre-wrap">{battle.strategy}</p></div>}
          {battle.planB && <div><p className="font-semibold text-[var(--accent)]">Plano B</p><p className="whitespace-pre-wrap">{battle.planB}</p></div>}
        </div>
      )}

      <div>
        <h3 className="font-display mb-2 font-bold">Presença</h3>
        {activeMembers.length === 0 ? (
          <Empty text="Cadastra os membros na aba Clã para marcar presença." action={<Btn onClick={() => ctx.go("cla")}>Ir para o Clã</Btn>} />
        ) : (
          <ul className="divide-y divide-[var(--border)]">
            {activeMembers.map((m) => {
              const p = data.presence.find((x) => x.battleId === battle.id && x.memberId === m.id);
              const legion = data.legions.find((l) => l.id === m.legionId);
              return (
                <li key={m.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                  <ClassIcon className={m.className} size={32} />
                  <span className="min-w-36 flex-1">
                    <strong>{m.name}</strong>
                    <span className="text-[var(--dim)]">
                      {m.className ? ` · ${m.className}` : ""}{legion ? ` · ${legion.name}` : ""}
                    </span>
                  </span>
                  <span className="flex gap-1" role="group" aria-label={`Presença de ${m.name}`}>
                    {([
                      ["confirmado", "✅ Vai"], ["talvez", "🤔 Talvez"], ["ausente", "❌ Não vai"],
                    ] as const).map(([status, label]) => (
                      <Btn
                        key={status}
                        variant={p?.status === status ? "chipOn" : "chip"}
                        onClick={() =>
                          p?.status === status
                            ? ctx.clearPresence({ battleId: battle.id, memberId: m.id })
                            : ctx.setPresence({ battleId: battle.id, memberId: m.id, status, functionName: p?.functionName ?? "" })
                        }
                      >
                        {label}
                      </Btn>
                    ))}
                  </span>
                  <input
                    aria-label={`Função de ${m.name} nesta batalha`}
                    placeholder="Função (ex.: suporte)"
                    defaultValue={p?.functionName ?? ""}
                    key={`${m.id}-${p?.functionName ?? ""}`}
                    className="!w-44"
                    {...FIELDS.setPresence.functionName}
                    onBlur={(e) => {
                      if (p && e.target.value !== p.functionName) {
                        ctx.setPresence({ battleId: battle.id, memberId: m.id, status: p.status, functionName: e.target.value });
                      }
                    }}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div>
        <h3 className="font-display mb-2 font-bold">Checklist de preparação</h3>
        <ul className="space-y-1.5">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-2 text-sm">
              <label className="flex flex-1 cursor-pointer items-center gap-2 py-1">
                <input
                  type="checkbox"
                  className="!w-5 shrink-0"
                  checked={item.done === 1}
                  onChange={(e) => ctx.saveChecklist({ id: item.id, battleId: battle.id, text: item.text, done: e.target.checked ? 1 : 0 })}
                />
                <span className={item.done === 1 ? "text-[var(--dim)] line-through" : ""}>{item.text}</span>
              </label>
              <Btn variant="chip" ariaLabel={`Remover item ${item.text}`} onClick={() => ctx.deleteChecklist(item.id)}>
                <Trash2 size={14} />
              </Btn>
            </li>
          ))}
          {items.length === 0 && <li className="text-sm text-[var(--dim)]">Nenhum item ainda. Ex.: “Distribuir suprimentos”, “Fechar legiões”.</li>}
        </ul>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!checkText.trim()) return;
            ctx.saveChecklist({ battleId: battle.id, text: checkText.trim(), done: 0 });
            setCheckText("");
          }}
        >
          <input aria-label="Novo item do checklist" placeholder="Novo item…" value={checkText} onChange={(e) => setCheckText(e.target.value)} {...FIELDS.saveChecklistItem.text} />
          <Btn variant="primary" type="submit"><Plus size={16} /> Adicionar</Btn>
        </form>
      </div>

      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display font-bold">Ordem do dia (WhatsApp/Discord)</h3>
          <Btn variant="primary" onClick={copy}><ClipboardCopy size={16} /> {copied ? "Copiada!" : "Copiar ordem do dia"}</Btn>
        </div>
        <textarea aria-label="Texto da ordem do dia" readOnly rows={12} value={orderText} className="font-mono !text-[13px]" />
      </div>
    </div>
  );
}

function buildOrder(ctx: Ctx, battle: Battle): string {
  const { data } = ctx;
  const lines: string[] = [];
  lines.push(`⚔️ ${data.settings.guildName} — ${battle.title}`);
  lines.push(`🗓️ ${fmtDateTime(battle.startsAt)}`);
  if (battle.targetId) lines.push(`🎯 Alvo principal: ${territoryName(data, battle.targetId)}`);
  if (battle.secondaryTargetId) lines.push(`🎯 Segundo alvo: ${territoryName(data, battle.secondaryTargetId)}`);
  const meeting = battle.meetingPoint || data.settings.meetingPoint;
  if (meeting) lines.push(`📍 Encontro: ${meeting}`);
  if (battle.strategy) lines.push(`\n📜 Estratégia:\n${battle.strategy}`);
  if (battle.planB) lines.push(`\n🛡️ Plano B:\n${battle.planB}`);

  const confirmed = data.presence.filter((p) => p.battleId === battle.id && p.status === "confirmado");
  if (data.legions.length > 0) {
    lines.push("\n🛡️ Legiões:");
    for (const legion of data.legions) {
      const members = data.members.filter((m) => m.legionId === legion.id && m.active === 1);
      const names = members.map((m) => {
        const p = confirmed.find((x) => x.memberId === m.id);
        return p ? `${m.name} ✅` : m.name;
      });
      const target = legion.targetTerritoryId ? ` → ${territoryName(data, legion.targetTerritoryId)}` : "";
      lines.push(`• ${legion.name}${legion.commander ? ` (cmd. ${legion.commander})` : ""}${target}: ${names.join(", ") || "—"}`);
      if (legion.objective) lines.push(`  Objetivo: ${legion.objective}`);
    }
    const semLegiao = data.members.filter((m) => m.active === 1 && !m.legionId);
    if (semLegiao.length) lines.push(`• Sem legião: ${semLegiao.map((m) => m.name).join(", ")}`);
  }
  if (data.teams.length > 0) {
    lines.push("\n👥 Equipes:");
    for (const team of data.teams) {
      const target = team.targetTerritoryId ? ` → ${territoryName(data, team.targetTerritoryId)}` : "";
      lines.push(`• ${team.name}${target}${team.objective ? ` — ${team.objective}` : ""}`);
      for (const slot of data.teamSlots.filter((s) => s.teamId === team.id)) {
        const member = data.members.find((m) => m.id === slot.memberId);
        const classLabel = slot.className || member?.className || "Qualquer classe";
        lines.push(`  - ${classLabel}: ${member ? member.name : "vaga aberta"}${slot.functionName ? ` (${slot.functionName})` : ""}`);
      }
    }
  }
  const c = presenceCounts(data, battle.id);
  lines.push(`\n👥 Presença: ✅ ${c.confirmado} confirmados · 🤔 ${c.talvez} talvez · ⏳ ${c.semResposta} sem resposta`);
  if (data.supplies.length > 0) {
    lines.push("\n📦 Suprimentos — para onde levar:");
    for (const s of data.supplies) {
      const dest = supplyDestinationLabel(data, s);
      lines.push(`• ${s.name} (${s.quantity}${s.needed ? `/${s.needed}` : ""})${dest ? ` → ${dest}` : " → destino a definir"}${s.responsible ? ` · leva: ${s.responsible}` : ""}${s.status !== "ok" ? ` · ${SUPPLY_STATUS[s.status]}` : ""}`);
    }
  }
  return lines.join("\n");
}

function BattleForm({ ctx, initial, onSave, onCancel, onDelete }: {
  ctx: Ctx;
  initial: Battle | null;
  onSave: (v: Parameters<typeof api.saveBattle>[0]) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const { data } = ctx;
  const defaultStart = useMemo(() => {
    const weekly = nextWeekly(data.settings, new Date());
    const d = weekly ?? new Date(Date.now() + 86400000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }, [data.settings]);

  const [title, setTitle] = useState(initial?.title ?? "Guerra do Território");
  const [startsAt, setStartsAt] = useState(initial?.startsAt.slice(0, 16) ?? defaultStart);
  const [targetId, setTargetId] = useState<string>(initial?.targetId?.toString() ?? "");
  const [secondaryTargetId, setSecondaryTargetId] = useState<string>(initial?.secondaryTargetId?.toString() ?? "");
  const [meetingPoint, setMeetingPoint] = useState(initial?.meetingPoint ?? data.settings.meetingPoint);
  const [strategy, setStrategy] = useState(initial?.strategy ?? "");
  const [planB, setPlanB] = useState(initial?.planB ?? "");
  const [status, setStatus] = useState<Battle["status"]>(initial?.status ?? "planejada");
  const [result, setResult] = useState(initial?.result ?? "");
  const [lessons, setLessons] = useState(initial?.lessons ?? "");
  const [notifyLeadMinutes, setNotifyLeadMinutes] = useState(initial?.notifyLeadMinutes ?? 15);
  const [error, setError] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setError("Dá um título para a batalha."); return; }
    if (!startsAt) { setError("Escolhe a data e hora da batalha."); return; }
    onSave({
      ...(initial ? { id: initial.id } : {}),
      title: title.trim(), startsAt, endsAt: initial?.endsAt ?? "",
      targetId: targetId ? Number(targetId) : null,
      secondaryTargetId: secondaryTargetId ? Number(secondaryTargetId) : null,
      meetingPoint, strategy, planB, status, result, lessons, notifyLeadMinutes,
    });
  };

  const territoryOptions = (
    <>
      <option value="">— nenhum —</option>
      {[...data.mapItems].filter((t)=>!data.settings.kingdom || normalizeClass(t.faction)!==normalizeClass(data.settings.kingdom)).sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")).map((t) => (
        <option key={t.id} value={t.id}>{terrainEmoji(t.icon)} {t.name}{t.faction ? ` — ${t.faction}` : ""}</option>
      ))}
    </>
  );

  return (
    <Panel title={initial ? `Editar ${initial.title}` : "Nova batalha"}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Título *"><input value={title} onChange={(e) => setTitle(e.target.value)} {...FIELDS.saveBattle.title} /></Field>
        <Field label="Data e hora *"><input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} /></Field>
        <div className="sm:col-span-2"><NotifyLeadField value={notifyLeadMinutes} onChange={setNotifyLeadMinutes} /></div>
        <Field label="Alvo principal"><select value={targetId} onChange={(e) => setTargetId(e.target.value)}>{territoryOptions}</select></Field>
        <Field label="Segundo alvo"><select value={secondaryTargetId} onChange={(e) => setSecondaryTargetId(e.target.value)}>{territoryOptions}</select></Field>
        <Field label="Ponto de encontro"><input value={meetingPoint} onChange={(e) => setMeetingPoint(e.target.value)} {...FIELDS.saveBattle.meetingPoint} /></Field>
        <Field label="Estado">
          <select value={status} onChange={(e) => setStatus(e.target.value as Battle["status"])}>
            {Object.entries(BATTLE_STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Estratégia"><textarea rows={3} value={strategy} onChange={(e) => setStrategy(e.target.value)} {...FIELDS.saveBattle.strategy} placeholder="Rota, ordem de ataque, quem segura o quê…" /></Field>
        <Field label="Plano B"><textarea rows={3} value={planB} onChange={(e) => setPlanB(e.target.value)} {...FIELDS.saveBattle.planB} placeholder="Se o alvo estiver defendido demais…" /></Field>
        {(status === "concluida" || initial?.status === "concluida") && (
          <>
            <Field label="Resultado"><textarea rows={2} value={result} onChange={(e) => setResult(e.target.value)} {...FIELDS.saveBattle.result} placeholder="Cidades ganhas/perdidas, placar…" /></Field>
            <Field label="Lições aprendidas"><textarea rows={2} value={lessons} onChange={(e) => setLessons(e.target.value)} {...FIELDS.saveBattle.lessons} /></Field>
          </>
        )}
        {error && <p role="alert" className="text-sm text-[var(--danger)] sm:col-span-2">{error}</p>}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Btn variant="primary" type="submit"><Check size={16} /> Salvar batalha</Btn>
          <Btn onClick={onCancel}>Cancelar</Btn>
          {onDelete && <Btn variant="danger" onClick={onDelete}><Trash2 size={15} /> Excluir</Btn>}
        </div>
      </form>
    </Panel>
  );
}

function Cla({ ctx }: { ctx: Ctx }) {
  const { data } = ctx;
  const [editing, setEditing] = useState<Member | "new" | null>(null);
  const [search, setSearch] = useState("");
  const [onlyActive, setOnlyActive] = useState(true);
  const members = data.members.filter(
    (m) => (!onlyActive || m.active === 1) && m.name.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Membros do clã ({data.members.filter((m) => m.active === 1).length} ativos)</h2>
        <Btn variant="primary" onClick={() => setEditing("new")}><Plus size={16} /> Novo membro</Btn>
      </div>
      <div className="flex flex-wrap gap-2">
        <input aria-label="Buscar membro" placeholder="Buscar membro…" value={search} onChange={(e) => setSearch(e.target.value)} className="!w-auto min-w-52 flex-1" />
        <Btn variant={onlyActive ? "chipOn" : "chip"} onClick={() => setOnlyActive(!onlyActive)}>Só ativos</Btn>
      </div>

      {editing !== null && (
        <MemberForm
          key={editing === "new" ? "new" : editing.id}
          ctx={ctx}
          initial={editing === "new" ? null : editing}
          onCancel={() => setEditing(null)}
          onSave={(v) => { ctx.saveMember(v); setEditing(null); }}
          onDelete={editing !== "new" ? () => { ctx.deleteMember(editing.id); setEditing(null); } : undefined}
        />
      )}

      {members.length === 0 && editing === null ? (
        <Empty text="Nenhum membro cadastrado ainda. Cadastra a galera com classe, pacto e legião para montar a presença das guerras." />
      ) : (
        <Panel>
          <ul className="divide-y divide-[var(--border)]">
            {members.map((m) => {
              const legion = data.legions.find((l) => l.id === m.legionId);
              return (
                <li key={m.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
                  <ClassIcon className={m.className} size={36} />
                  <span className="min-w-44 flex-1">
                    <strong className={m.active === 0 ? "text-[var(--dim)] line-through" : ""}>{m.name}</strong>
                    <span className={m.active === 1 ? "ml-2 rounded-full border border-[var(--ok)] px-2 py-0.5 text-xs font-semibold text-[var(--ok)]" : "ml-2 rounded-full border border-[var(--border)] px-2 py-0.5 text-xs font-semibold text-[var(--dim)]"}>
                      {m.active === 1 ? "Ativo" : "Inativo"}
                    </span>
                    <span className="text-[var(--dim)]">
                      {m.className ? ` · ${m.className}` : ""}{m.level ? ` Nv. ${m.level}` : ""}
                      {m.pact ? ` · Pacto: ${m.pact}` : ""} · {m.role}
                      {m.availability ? ` · ${m.availability}` : ""}
                    </span>
                    {m.notes && <span className="block text-[13px] text-[var(--dim)]">{m.notes}</span>}
                  </span>
                  {legion ? (
                    <span className="rounded-full px-2.5 py-1 text-xs font-semibold text-white" style={{ background: legion.color }}>{legion.name}</span>
                  ) : (
                    <span className="rounded-full border border-dashed border-[var(--border)] px-2.5 py-1 text-xs text-[var(--dim)]">sem legião</span>
                  )}
                  <Btn variant="chip" ariaLabel={`Editar ${m.name}`} onClick={() => setEditing(m)}><Pencil size={14} /> Editar</Btn>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
    </div>
  );
}

function MemberForm({ ctx, initial, onSave, onCancel, onDelete }: {
  ctx: Ctx;
  initial: Member | null;
  onSave: (v: Parameters<typeof api.saveMember>[0]) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [className, setClassName] = useState(initial?.className ?? "");
  const [level, setLevel] = useState(initial?.level?.toString() ?? "");
  const defaultLegion = ctx.data.legions.find((l) => l.name.toLowerCase() === "helheim");
  const [pact, setPact] = useState(initial?.pact ?? "Helheim");
  const [role, setRole] = useState(initial?.role ?? "Membro");
  const [legionId, setLegionId] = useState(initial?.legionId?.toString() ?? defaultLegion?.id.toString() ?? "");
  const [availability, setAvailability] = useState(initial?.availability ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [active, setActive] = useState(initial?.active ?? 1);
  const [error, setError] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError("Qual o nick do membro?"); return; }
    onSave({
      ...(initial ? { id: initial.id } : {}),
      name: name.trim(), className, level: level ? Number(level) : null,
      pact, role, legionId: legionId ? Number(legionId) : null,
      availability, notes, active,
    });
  };

  return (
    <Panel title={initial ? `Editar ${initial.name}` : "Novo membro"}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Nick *"><input value={name} onChange={(e) => setName(e.target.value)} {...FIELDS.saveMember.name} /></Field>
        <div className="sm:col-span-2">
          <span className="mb-1 block text-[13px] font-medium text-[var(--dim)]">
            Classe — escolhe pelo ícone (Bardo e Odalisca são classes distintas)
          </span>
          <ClassPicker value={className} onChange={setClassName} ariaLabel="Classe do membro" />
          <input
            aria-label="Outra classe ou evolução (texto livre)"
            className="mt-2"
            value={className}
            onChange={(e) => setClassName(e.target.value)}
            {...FIELDS.saveMember.className}
            placeholder="Ou escreve outra classe/evolução…"
          />
        </div>
        <Field label="Nível"><input type="number" {...FIELDS.saveMember.level} value={level} onChange={(e) => setLevel(e.target.value)} /></Field>
        <Field label="Pacto"><input value={pact} onChange={(e) => setPact(e.target.value)} {...FIELDS.saveMember.pact} /></Field>
        <Field label="Função no clã">
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            {Array.from(new Set([role, "Líder da Clã", "MASTER", "CMDT", "SDO", "Liderança", "Comandante de legião", "Membro", "Recruta"])).map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </Field>
        <Field label="Legião">
          <select value={legionId} onChange={(e) => setLegionId(e.target.value)}>
            <option value="">— sem legião —</option>
            {ctx.data.legions.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </Field>
        <Field label="Disponibilidade"><input value={availability} onChange={(e) => setAvailability(e.target.value)} {...FIELDS.saveMember.availability} placeholder="Ex.: qua e sáb, chega 19h30" /></Field>
        <Field label="Estado">
          <select value={active} onChange={(e) => setActive(Number(e.target.value))}>
            <option value={1}>Ativo</option>
            <option value={0}>Inativo / afastado</option>
          </select>
        </Field>
        <Field label="Observações"><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} {...FIELDS.saveMember.notes} /></Field>
        {error && <p role="alert" className="text-sm text-[var(--danger)] sm:col-span-2">{error}</p>}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Btn variant="primary" type="submit"><Check size={16} /> Salvar membro</Btn>
          <Btn onClick={onCancel}>Cancelar</Btn>
          {onDelete && <Btn variant="danger" onClick={onDelete}><Trash2 size={15} /> Excluir</Btn>}
        </div>
      </form>
    </Panel>
  );
}

function Legioes({ ctx }: { ctx: Ctx }) {
  const { data } = ctx;
  const [editing, setEditing] = useState<Legion | "new" | null>(null);

  const assign = (member: Member, legionId: number | null) => {
    ctx.saveMember({
      id: member.id, name: member.name, className: member.className, level: member.level,
      pact: member.pact, role: member.role, legionId,
      availability: member.availability, notes: member.notes, active: member.active,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Legiões</h2>
        <Btn variant="primary" onClick={() => setEditing("new")}><Plus size={16} /> Nova legião</Btn>
      </div>

      {editing !== null && (
        <LegionForm
          key={editing === "new" ? "new" : editing.id}
          ctx={ctx}
          initial={editing === "new" ? null : editing}
          onCancel={() => setEditing(null)}
          onSave={(v) => { ctx.saveLegion(v); setEditing(null); }}
          onDelete={editing !== "new" ? () => { ctx.deleteLegion(editing.id); setEditing(null); } : undefined}
        />
      )}

      {data.legions.length === 0 && editing === null && (
        <Empty text="Nenhuma legião montada. Cria as legiões de ataque/defesa e distribui os membros nelas." />
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {data.legions.map((legion) => {
          const members = data.members.filter((m) => m.legionId === legion.id && m.active === 1);
          return (
            <section key={legion.id} className="panel-ice rounded-2xl border border-[var(--border)] p-4" style={{ borderTop: `4px solid ${legion.color}` }}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-bold">{legion.name}</h3>
                  <p className="text-sm text-[var(--dim)]">
                    {legion.commander ? `Comandante: ${legion.commander} · ` : ""}
                    {members.length} membro(s)
                  </p>
                  <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                    <span aria-hidden>🎯</span>
                    <TerritoryTarget data={data} id={legion.targetTerritoryId} width={72} />
                  </p>
                  {legion.objective && <p className="mt-1 text-sm">{legion.objective}</p>}
                  {legion.notes && <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--dim)]">{legion.notes}</p>}
                </div>
                <Btn variant="chip" ariaLabel={`Editar legião ${legion.name}`} onClick={() => setEditing(legion)}><Pencil size={14} /></Btn>
              </div>
              <ul className="mt-3 space-y-1.5">
                {members.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="flex items-center gap-2">
                      <ClassIcon className={m.className} size={28} />
                      <span><strong>{m.name}</strong>{m.className ? <span className="text-[var(--dim)]"> · {m.className}</span> : null}</span>
                    </span>
                    <Btn variant="chip" ariaLabel={`Tirar ${m.name} da legião`} onClick={() => assign(m, null)}>Tirar</Btn>
                  </li>
                ))}
                {members.length === 0 && <li className="text-sm text-[var(--dim)]">Sem membros ainda.</li>}
              </ul>
              <AddToLegion ctx={ctx} legion={legion} onAssign={assign} />
            </section>
          );
        })}
      </div>

      {data.members.some((m) => m.active === 1 && !m.legionId) && (
        <Panel title="Sem legião">
          <p className="text-sm">
            {data.members.filter((m) => m.active === 1 && !m.legionId).map((m) => m.name).join(", ")}
          </p>
        </Panel>
      )}
    </div>
  );
}

function AddToLegion({ ctx, legion, onAssign }: {
  ctx: Ctx; legion: Legion; onAssign: (m: Member, legionId: number | null) => void;
}) {
  const [memberId, setMemberId] = useState("");
  const candidates = ctx.data.members.filter((m) => m.active === 1 && m.legionId !== legion.id);
  if (candidates.length === 0) return null;
  return (
    <form
      className="mt-3 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const m = candidates.find((c) => c.id === Number(memberId));
        if (m) { onAssign(m, legion.id); setMemberId(""); }
      }}
    >
      <select aria-label={`Adicionar membro à legião ${legion.name}`} value={memberId} onChange={(e) => setMemberId(e.target.value)}>
        <option value="">Adicionar membro…</option>
        {candidates.map((m) => (
          <option key={m.id} value={m.id}>{m.name}{m.className ? ` (${m.className})` : ""}</option>
        ))}
      </select>
      <Btn variant="primary" type="submit" disabled={!memberId}><Plus size={16} /></Btn>
    </form>
  );
}

function LegionForm({ ctx, initial, onSave, onCancel, onDelete }: {
  ctx: Ctx;
  initial: Legion | null;
  onSave: (v: Parameters<typeof api.saveLegion>[0]) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [commander, setCommander] = useState(initial?.commander ?? "");
  const [objective, setObjective] = useState(initial?.objective ?? "");
  const [targetId, setTargetId] = useState(initial?.targetTerritoryId?.toString() ?? "");
  const [color, setColor] = useState(initial?.color ?? "#3ecdf2");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [error, setError] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError("Dá um nome para a legião."); return; }
    onSave({
      ...(initial ? { id: initial.id } : {}),
      name: name.trim(), commander, objective,
      targetTerritoryId: targetId ? Number(targetId) : null,
      color, notes,
    });
  };

  return (
    <Panel title={initial ? `Editar ${initial.name}` : "Nova legião"}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome da legião *"><input value={name} onChange={(e) => setName(e.target.value)} {...FIELDS.saveLegion.name} placeholder="Ex.: Legião de Ataque" /></Field>
        <Field label="Comandante"><input value={commander} onChange={(e) => setCommander(e.target.value)} {...FIELDS.saveLegion.commander} /></Field>
        <Field label="Objetivo"><input value={objective} onChange={(e) => setObjective(e.target.value)} {...FIELDS.saveLegion.objective} placeholder="Ex.: tomar e segurar a cidade-alvo" /></Field>
        <Field label="Cidade-alvo">
          <select value={targetId} onChange={(e) => setTargetId(e.target.value)}>
            <option value="">— nenhuma —</option>
            {[...ctx.data.mapItems].sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")).map((t) => <option key={t.id} value={t.id}>{terrainEmoji(t.icon)} {t.name}{t.faction ? ` — ${t.faction}` : ""}</option>)}
          </select>
        </Field>
        <Field label="Cor da legião"><input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="!h-11 !p-1" /></Field>
        <Field label="Observações"><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} {...FIELDS.saveLegion.notes} /></Field>
        {error && <p role="alert" className="text-sm text-[var(--danger)] sm:col-span-2">{error}</p>}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Btn variant="primary" type="submit"><Check size={16} /> Salvar legião</Btn>
          <Btn onClick={onCancel}>Cancelar</Btn>
          {onDelete && <Btn variant="danger" onClick={onDelete}><Trash2 size={15} /> Excluir</Btn>}
        </div>
      </form>
    </Panel>
  );
}

function Equipes({ ctx }: { ctx: Ctx }) {
  const { data } = ctx;
  const [editing, setEditing] = useState<Team | "new" | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Montar equipes</h2>
        <Btn variant="primary" onClick={() => setEditing("new")}><Plus size={16} /> Nova equipe</Btn>
      </div>
      <p className="text-sm text-[var(--dim)]">
        Monta cada equipe por vagas de classe: escolhe o ícone da classe, atribui um membro do clã ou deixa a vaga aberta.
        Bardo e Odalisca são classes distintas, cada uma com seu ícone. O destino da equipe aparece na área Batalha da tela Hoje.
      </p>

      {editing !== null && (
        <TeamForm
          key={editing === "new" ? "new" : editing.id}
          ctx={ctx}
          initial={editing === "new" ? null : editing}
          onCancel={() => setEditing(null)}
          onSave={(v) => { ctx.saveTeam(v); setEditing(null); }}
          onDelete={editing !== "new" ? () => { ctx.deleteTeam(editing.id); setEditing(null); } : undefined}
        />
      )}

      {data.teams.length === 0 && editing === null && (
        <Empty text="Nenhuma equipe montada ainda. Cria a primeira equipe, define para onde ela vai e adiciona as vagas por classe (ex.: 1 Sacerdote, 1 Bardo, 1 Odalisca, 2 Caçadores)." />
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {data.teams.map((team) => (
          <TeamCard key={team.id} ctx={ctx} team={team} onEdit={() => setEditing(team)} />
        ))}
      </div>
    </div>
  );
}

function TeamCard({ ctx, team, onEdit }: { ctx: Ctx; team: Team; onEdit: () => void }) {
  const { data } = ctx;
  const slots = data.teamSlots.filter((s) => s.teamId === team.id);
  const filled = slots.filter((s) => s.memberId).length;
  const [copied, setCopied] = useState(false);

  // Resumo da composição: quantas vagas de cada classe.
  const composition = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of slots) {
      const member = data.members.find((m) => m.id === s.memberId);
      const label = s.className || member?.className || "Qualquer";
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return [...counts.entries()];
  }, [slots, data.members]);

  const copy = async () => {
    const lines = [`👥 Equipe ${team.name}`];
    if (team.targetTerritoryId) lines.push(`🎯 Destino: ${territoryName(data, team.targetTerritoryId)}`);
    if (team.objective) lines.push(`Objetivo: ${team.objective}`);
    for (const s of slots) {
      const member = data.members.find((m) => m.id === s.memberId);
      const classLabel = s.className || member?.className || "Qualquer classe";
      lines.push(`• ${classLabel}: ${member ? member.name : "vaga aberta"}${s.functionName ? ` (${s.functionName})` : ""}`);
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      ctx.notify(`Equipe ${team.name} copiada. Cola no WhatsApp/Discord do clã.`);
    } catch {
      ctx.notify("Não deu para copiar automaticamente.");
    }
  };

  return (
    <section className="panel-ice rounded-2xl border border-[var(--border)] p-4" style={{ borderTop: `4px solid ${team.color}` }}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display text-lg font-bold">{team.name}</h3>
          <p className="text-sm text-[var(--dim)]">
            {slots.length === 0 ? "Sem vagas ainda" : `${filled}/${slots.length} vagas preenchidas`}
          </p>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <span aria-hidden>🎯</span>
            <TerritoryTarget data={data} id={team.targetTerritoryId} width={72} />
          </p>
          {team.objective && <p className="mt-1 text-sm">{team.objective}</p>}
          {team.notes && <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--dim)]">{team.notes}</p>}
        </div>
        <div className="flex shrink-0 gap-2">
          <Btn variant="chip" ariaLabel={`Copiar equipe ${team.name}`} onClick={copy}>
            <ClipboardCopy size={14} /> {copied ? "Copiada!" : "Copiar"}
          </Btn>
          <Btn variant="chip" ariaLabel={`Editar equipe ${team.name}`} onClick={onEdit}><Pencil size={14} /></Btn>
        </div>
      </div>

      {composition.length > 0 && (
        <ul aria-label={`Composição da equipe ${team.name}`} className="mt-3 flex flex-wrap gap-2">
          {composition.map(([label, count]) => (
            <li key={label} className="flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface2)] py-0.5 pl-1 pr-2.5 text-xs font-medium">
              <ClassIcon className={label === "Qualquer" ? "" : label} size={22} />
              {count}× {label}
            </li>
          ))}
        </ul>
      )}

      <ul className="mt-3 divide-y divide-[var(--border)]">
        {slots.map((slot) => (
          <TeamSlotRow key={slot.id} ctx={ctx} team={team} slot={slot} />
        ))}
        {slots.length === 0 && (
          <li className="py-2 text-sm text-[var(--dim)]">Adiciona a primeira vaga escolhendo a classe abaixo.</li>
        )}
      </ul>

      <AddTeamSlot ctx={ctx} team={team} />
    </section>
  );
}

function TeamSlotRow({ ctx, team, slot }: { ctx: Ctx; team: Team; slot: TeamSlot }) {
  const { data } = ctx;
  const member = data.members.find((m) => m.id === slot.memberId) ?? null;
  const classLabel = slot.className || member?.className || "Qualquer classe";
  const inTeam = new Set(
    data.teamSlots.filter((s) => s.teamId === team.id && s.id !== slot.id).map((s) => s.memberId),
  );
  const candidates = data.members.filter((m) => m.active === 1 && !inTeam.has(m.id));

  return (
    <li className="flex flex-wrap items-center gap-2.5 py-2.5 text-sm">
      <ClassIcon className={slot.className || member?.className || ""} size={38} />
      <span className="min-w-36 flex-1">
        <strong className="block">
          {member ? member.name : <span className="text-[var(--dim)]">Vaga aberta</span>}
        </strong>
        <span className="block text-xs text-[var(--dim)]">
          {classLabel}
          {member?.level ? ` · Nv. ${member.level}` : ""}
          {slot.functionName ? ` · ${slot.functionName}` : ""}
          {member && slot.className && member.className && normalizeClass(member.className) !== normalizeClass(slot.className)
            ? ` · classe do membro: ${member.className}`
            : ""}
        </span>
      </span>
      <select
        aria-label={`Membro da vaga de ${classLabel} da equipe ${team.name}`}
        className="!w-auto min-w-36"
        value={slot.memberId?.toString() ?? ""}
        onChange={(e) => {
          const memberId = e.target.value ? Number(e.target.value) : null;
          const chosen = data.members.find((m) => m.id === memberId);
          ctx.saveTeamSlot({
            id: slot.id,
            teamId: team.id,
            memberId,
            className: slot.className || chosen?.className || "",
            functionName: slot.functionName,
          });
        }}
      >
        <option value="">— vaga aberta —</option>
        {candidates.map((m) => (
          <option key={m.id} value={m.id}>{m.name}{m.className ? ` (${m.className})` : ""}</option>
        ))}
      </select>
      <Btn
        variant="chip"
        ariaLabel={`Remover vaga de ${classLabel} da equipe ${team.name}`}
        onClick={() => ctx.deleteTeamSlot(slot.id)}
      >
        <Trash2 size={14} />
      </Btn>
    </li>
  );
}

function AddTeamSlot({ ctx, team }: { ctx: Ctx; team: Team }) {
  const { data } = ctx;
  const [className, setClassName] = useState("");
  const [memberId, setMemberId] = useState("");
  const [functionName, setFunctionName] = useState("");
  const inTeam = new Set(data.teamSlots.filter((s) => s.teamId === team.id).map((s) => s.memberId));
  const candidates = data.members.filter((m) => m.active === 1 && !inTeam.has(m.id));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const member = candidates.find((m) => m.id === Number(memberId));
    ctx.saveTeamSlot({
      teamId: team.id,
      memberId: member ? member.id : null,
      className: className || member?.className || "",
      functionName: functionName.trim(),
    });
    setMemberId("");
    setFunctionName("");
  };

  return (
    <form onSubmit={submit} className="mt-3 space-y-2.5 border-t border-[var(--border)] pt-3">
      <span className="block text-[13px] font-medium text-[var(--dim)]">
        Nova vaga — escolhe a classe pelo ícone
      </span>
      <ClassPicker
        value={className}
        onChange={setClassName}
        allowAny
        ariaLabel={`Classe da nova vaga da equipe ${team.name}`}
      />
      <div className="flex flex-wrap gap-2">
        <select
          aria-label={`Membro para a nova vaga da equipe ${team.name} (opcional)`}
          className="!w-auto min-w-44 flex-1"
          value={memberId}
          onChange={(e) => setMemberId(e.target.value)}
        >
          <option value="">— deixar vaga aberta —</option>
          {candidates.map((m) => (
            <option key={m.id} value={m.id}>{m.name}{m.className ? ` (${m.className})` : ""}</option>
          ))}
        </select>
        <input
          aria-label="Função da vaga (opcional)"
          placeholder="Função (ex.: suporte)"
          className="!w-auto min-w-36 flex-1"
          value={functionName}
          onChange={(e) => setFunctionName(e.target.value)}
          {...FIELDS.saveTeamSlot.functionName}
        />
        <Btn variant="primary" type="submit"><Plus size={16} /> Adicionar vaga</Btn>
      </div>
      {candidates.length === 0 && (
        <p className="text-[13px] text-[var(--dim)]">
          Sem membros ativos fora da equipe para atribuir — cadastra na aba Clã ou deixa as vagas abertas.
        </p>
      )}
    </form>
  );
}

function TeamForm({ ctx, initial, onSave, onCancel, onDelete }: {
  ctx: Ctx;
  initial: Team | null;
  onSave: (v: Parameters<typeof api.saveTeam>[0]) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [objective, setObjective] = useState(initial?.objective ?? "");
  const [targetId, setTargetId] = useState(initial?.targetTerritoryId?.toString() ?? "");
  const [color, setColor] = useState(initial?.color ?? "#3ecdf2");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [error, setError] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError("Dá um nome para a equipe."); return; }
    onSave({
      ...(initial ? { id: initial.id } : {}),
      name: name.trim(), objective,
      targetTerritoryId: targetId ? Number(targetId) : null,
      color, notes,
    });
  };

  return (
    <Panel title={initial ? `Editar ${initial.name}` : "Nova equipe"}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome da equipe *"><input value={name} onChange={(e) => setName(e.target.value)} {...FIELDS.saveTeam.name} placeholder="Ex.: Equipe Alpha" /></Field>
        <Field label="Objetivo"><input value={objective} onChange={(e) => setObjective(e.target.value)} {...FIELDS.saveTeam.objective} placeholder="Ex.: segurar o portão e dar suporte" /></Field>
        <Field label="Cidade de destino (para onde ir)">
          <select value={targetId} onChange={(e) => setTargetId(e.target.value)}>
            <option value="">— nenhuma —</option>
            {[...ctx.data.mapItems].sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")).map((t) => <option key={t.id} value={t.id}>{terrainEmoji(t.icon)} {t.name}{t.faction ? ` — ${t.faction}` : ""}</option>)}
          </select>
        </Field>
        <Field label="Cor da equipe"><input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="!h-11 !p-1" /></Field>
        <Field label="Observações"><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} {...FIELDS.saveTeam.notes} /></Field>
        {error && <p role="alert" className="text-sm text-[var(--danger)] sm:col-span-2">{error}</p>}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Btn variant="primary" type="submit"><Check size={16} /> Salvar equipe</Btn>
          <Btn onClick={onCancel}>Cancelar</Btn>
          {onDelete && <Btn variant="danger" onClick={onDelete}><Trash2 size={15} /> Excluir</Btn>}
        </div>
      </form>
    </Panel>
  );
}

const SUPPLY_STATUS: Record<Supply["status"], string> = { ok: "✅ OK", baixo: "⚠️ Baixo", faltando: "🚨 Faltando" };

function Suprimentos({ ctx }: { ctx: Ctx }) {
  const [editing, setEditing] = useState<Supply | "new" | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Suprimentos de guerra</h2>
        <Btn variant="primary" onClick={() => setEditing("new")}><Plus size={16} /> Novo item</Btn>
      </div>
      {editing !== null && (
        <SupplyForm
          key={editing === "new" ? "new" : editing.id}
          ctx={ctx}
          initial={editing === "new" ? null : editing}
          onCancel={() => setEditing(null)}
          onSave={(v) => { ctx.saveSupply(v); setEditing(null); }}
          onDelete={editing !== "new" ? () => { ctx.deleteSupply(editing.id); setEditing(null); } : undefined}
        />
      )}
      {ctx.data.supplies.length === 0 && editing === null ? (
        <Empty text="Nenhum suprimento controlado. Cadastra poções, consumíveis e itens de guerra com quantidade e responsável." />
      ) : (
        <Panel>
          <ul className="divide-y divide-[var(--border)]">
            {ctx.data.supplies.map((s) => {
              const pct = s.needed > 0 ? Math.min(100, Math.round((s.quantity / s.needed) * 100)) : null;
              return (
                <li key={s.id} className="py-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong>{s.name}</strong>
                      <span className="text-[var(--dim)]"> · {s.quantity}{s.needed ? ` de ${s.needed}` : ""}{s.responsible ? ` · resp.: ${s.responsible}` : ""}</span>
                      <span className="block text-[13px] text-[var(--dim)]">
                        {supplyDestinationLabel(ctx.data, s)
                          ? `📍 Levar para: ${supplyDestinationLabel(ctx.data, s)}`
                          : "📍 Sem destino definido — edita para dizer para onde levar"}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span>{SUPPLY_STATUS[s.status]}</span>
                      <Btn variant="chip" ariaLabel={`Editar ${s.name}`} onClick={() => setEditing(s)}><Pencil size={14} /> Editar</Btn>
                    </span>
                  </div>
                  {pct !== null && (
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--surface2)]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Estoque de ${s.name}: ${pct}%`}>
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: pct >= 80 ? "var(--ok)" : pct >= 40 ? "var(--accent)" : "var(--danger)" }} />
                    </div>
                  )}
                  {s.notes && <p className="mt-1 text-[13px] text-[var(--dim)]">{s.notes}</p>}
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
    </div>
  );
}

function SupplyForm({ ctx, initial, onSave, onCancel, onDelete }: {
  ctx: Ctx;
  initial: Supply | null;
  onSave: (v: Parameters<typeof api.saveSupply>[0]) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [quantity, setQuantity] = useState(initial?.quantity.toString() ?? "0");
  const [needed, setNeeded] = useState(initial?.needed.toString() ?? "0");
  const [responsible, setResponsible] = useState(initial?.responsible ?? "");
  const [status, setStatus] = useState<Supply["status"]>(initial?.status ?? "ok");
  const [destinationTerritoryId, setDestinationTerritoryId] = useState(initial?.destinationTerritoryId?.toString() ?? "");
  const [destination, setDestination] = useState(initial?.destination ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [error, setError] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError("Qual o item?"); return; }
    onSave({
      ...(initial ? { id: initial.id } : {}),
      name: name.trim(),
      quantity: Math.max(0, Number(quantity) || 0),
      needed: Math.max(0, Number(needed) || 0),
      responsible, status,
      destinationTerritoryId: destinationTerritoryId ? Number(destinationTerritoryId) : null,
      destination: destination.trim(),
      notes,
    });
  };

  return (
    <Panel title={initial ? `Editar ${initial.name}` : "Novo suprimento"}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Item *"><input value={name} onChange={(e) => setName(e.target.value)} {...FIELDS.saveSupply.name} /></Field>
        <Field label="Responsável"><input value={responsible} onChange={(e) => setResponsible(e.target.value)} {...FIELDS.saveSupply.responsible} /></Field>
        <Field label="Quantidade atual"><input type="number" {...FIELDS.saveSupply.quantity} value={quantity} onChange={(e) => setQuantity(e.target.value)} /></Field>
        <Field label="Quantidade necessária"><input type="number" {...FIELDS.saveSupply.needed} value={needed} onChange={(e) => setNeeded(e.target.value)} /></Field>
        <Field label="Estado">
          <select value={status} onChange={(e) => setStatus(e.target.value as Supply["status"])}>
            {Object.entries(SUPPLY_STATUS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Levar para (cidade do mapa)">
          <select value={destinationTerritoryId} onChange={(e) => setDestinationTerritoryId(e.target.value)}>
            <option value="">— sem cidade definida —</option>
            {[...ctx.data.mapItems].sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")).map((t) => <option key={t.id} value={t.id}>{terrainEmoji(t.icon)} {t.name}{t.faction ? ` (${t.faction})` : ""}</option>)}
          </select>
        </Field>
        <Field label="Destino (complemento)">
          <input value={destination} onChange={(e) => setDestination(e.target.value)} {...FIELDS.saveSupply.destination} placeholder="Ex.: portão sul, NPC de suprimentos, base da legião…" />
        </Field>
        <Field label="Observações"><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} {...FIELDS.saveSupply.notes} /></Field>
        {error && <p role="alert" className="text-sm text-[var(--danger)] sm:col-span-2">{error}</p>}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Btn variant="primary" type="submit"><Check size={16} /> Salvar</Btn>
          <Btn onClick={onCancel}>Cancelar</Btn>
          {onDelete && <Btn variant="danger" onClick={onDelete}><Trash2 size={15} /> Excluir</Btn>}
        </div>
      </form>
    </Panel>
  );
}

// Facções dos 6 reinos: bandeira, nome na fonte do jogo, território,
// ícones de Habilidade Divina, deus, título, cor e texto — tudo dos
// prints da tela de escolha de reino, gravado no banco (factions) e
// editável pela liderança. As cidades de cada reino vêm dos
// territórios cadastrados com aquela região.
function Faccoes({ ctx }: { ctx: Ctx }) {
  const { data } = ctx;
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-xl font-bold">Facções dos reinos</h2>
        <p className="text-sm text-[var(--dim)]">
          Bandeira, cor, deus e texto de cada reino da Guerra do Território, com as cidades cadastradas em cada um.
        </p>
      </div>
      {data.factions.length === 0 ? (
        <Empty
          text="Nenhuma facção carregada ainda. Carrega as dos 6 reinos (Muspelheim, Niflheim, Helheim, Asgard, Vanaheim e Alfheim) com bandeira, cor e texto de cada uma."
          action={<Btn variant="primary" onClick={ctx.seed}><Flag size={16} /> Carregar facções dos reinos</Btn>}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.factions.map((f) => {
            const img = factionImages(f.slug);
            const cities = data.territories.filter((t) => normalizeClass(t.region) === normalizeClass(f.name));
            const ours = cities.filter((t) => t.status === "nossa").length;
            const enemies = cities.filter((t) => t.status === "inimiga").length;
            const targets = cities.filter((t) => t.priority >= 2).length;
            return (
              <section
                key={f.id}
                className="panel-ice overflow-hidden rounded-2xl border"
                style={{ borderColor: f.color }}
                aria-label={`Facção ${f.name}`}
              >
                <div className="relative h-48 overflow-hidden bg-black">
                  {img && (
                    <img
                      src={img.territorio}
                      alt={`Território de ${f.name} iluminado na cor do reino, com a bandeira da facção`}
                      draggable={false}
                      loading="lazy"
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                  )}
                  <div aria-hidden className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/85 to-transparent" />
                  {img && (
                    <img
                      src={img.bandeira}
                      alt={`Bandeira de ${f.name}`}
                      draggable={false}
                      loading="lazy"
                      className="absolute right-3 top-3 h-28 w-auto object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.55)]"
                    />
                  )}
                  <div className="absolute bottom-2 left-3 right-24">
                    {img ? (
                      <img
                        src={img.nome}
                        alt={f.name}
                        draggable={false}
                        className="h-11 w-auto max-w-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]"
                      />
                    ) : (
                      <p className="font-display text-3xl font-bold" style={{ color: f.color }}>{f.name}</p>
                    )}
                    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[13px] font-semibold text-white">
                      {f.god && <span className="rounded-full bg-black/60 px-2.5 py-0.5">{f.god}</span>}
                      {f.epithet && (
                        <span className="rounded-full px-2.5 py-0.5 text-white" style={{ background: f.color }}>{f.epithet}</span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="space-y-3 p-4">
                  {f.description && <p className="whitespace-pre-line text-sm leading-relaxed">{f.description}</p>}
                  {f.notes && (
                    <p className="whitespace-pre-wrap rounded-xl border border-[var(--border)] bg-[var(--surface2)] px-3 py-2 text-sm">
                      {f.notes}
                    </p>
                  )}
                  {img && (
                    <div className="flex items-center gap-3">
                      <div className="flex gap-2">
                        {img.habilidades.map((src, i) => (
                          <img
                            key={src}
                            src={src}
                            alt={`Ícone ${i + 1} da Habilidade Divina de ${f.name}`}
                            width={52}
                            height={52}
                            draggable={false}
                            loading="lazy"
                            className="h-[52px] w-[52px] rounded-xl object-cover"
                            style={{ border: `1.5px solid ${f.color}` }}
                          />
                        ))}
                      </div>
                      <p className="text-[13px] font-medium" style={{ color: f.color }}>Habilidade Divina</p>
                    </div>
                  )}
                  <p className="text-sm text-[var(--dim)]">
                    <strong className="text-[var(--text)]">{cities.length} cidades</strong> no cadastro
                    {ours > 0 && <> · <span style={{ color: STATUS_COLOR.nossa }}>{ours} nossas</span></>}
                    {enemies > 0 && <> · <span style={{ color: STATUS_COLOR.inimiga }}>{enemies} inimigas</span></>}
                    {targets > 0 && <> · 🎯 {targets} alvos prioritários</>}
                  </p>
                  {cities.length > 0 && (
                    <p className="text-[13px] leading-relaxed text-[var(--dim)]">
                      {cities.map((t) => t.name).join(" · ")}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Btn variant="primary" onClick={() => ctx.openRegion(f.name)}>
                      <MapIcon size={16} /> Ver {f.name} no mapa
                    </Btn>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

const RELATION_LABEL: Record<Diplomacy["relation"], string> = {
  aliada: "🤝 Aliada", neutra: "⚖️ Neutra", hostil: "⚔️ Hostil", nap: "🕊️ Pacto de não agressão",
};

function Diplomacia({ ctx }: { ctx: Ctx }) {
  const [editing, setEditing] = useState<Diplomacy | "new" | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Diplomacia</h2>
        <Btn variant="primary" onClick={() => setEditing("new")}><Plus size={16} /> Nova relação</Btn>
      </div>
      {editing !== null && (
        <DiplomacyForm
          key={editing === "new" ? "new" : editing.id}
          initial={editing === "new" ? null : editing}
          onCancel={() => setEditing(null)}
          onSave={(v) => { ctx.saveDiplomacy(v); setEditing(null); }}
          onDelete={editing !== "new" ? () => { ctx.deleteDiplomacy(editing.id); setEditing(null); } : undefined}
        />
      )}
      {ctx.data.diplomacy.length === 0 && editing === null ? (
        <Empty text="Nenhuma relação registrada. Anota guilds aliadas, hostis e pactos para ninguém atacar quem não deve." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {ctx.data.diplomacy.map((d) => {
            const faction = factionByName(ctx.data, d.name);
            return (
            <section
              key={d.id}
              className="panel-ice rounded-2xl border p-4"
              style={{ borderColor: faction?.color ?? "var(--border)" }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-3">
                  {faction && <FactionBanner faction={faction} height={52} />}
                  <div>
                  <h3 className={faction ? "font-display text-2xl font-bold" : "font-display text-lg font-bold"} style={{ color: faction?.color }}>
                    {d.name}
                  </h3>
                  {faction && (
                    <p className="text-[13px] text-[var(--dim)]">
                      Facção{faction.god ? ` de ${faction.god}` : ""}{faction.epithet ? ` · ${faction.epithet}` : ""}
                    </p>
                  )}
                  <p className="text-sm">{RELATION_LABEL[d.relation]}</p>
                  {d.contact && <p className="text-sm text-[var(--dim)]">Contato: {d.contact}</p>}
                  {d.notes && <p className="mt-1 whitespace-pre-wrap text-sm">{d.notes}</p>}
                  </div>
                </div>
                <Btn variant="chip" ariaLabel={`Editar relação com ${d.name}`} onClick={() => setEditing(d)}><Pencil size={14} /></Btn>
              </div>
            </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function DiplomacyForm({ initial, onSave, onCancel, onDelete }: {
  initial: Diplomacy | null;
  onSave: (v: Parameters<typeof api.saveDiplomacy>[0]) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [relation, setRelation] = useState<Diplomacy["relation"]>(initial?.relation ?? "neutra");
  const [contact, setContact] = useState(initial?.contact ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [error, setError] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError("Qual guild ou reino?"); return; }
    onSave({ ...(initial ? { id: initial.id } : {}), name: name.trim(), relation, contact, notes });
  };

  return (
    <Panel title={initial ? `Editar ${initial.name}` : "Nova relação"}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Guild / reino *"><input value={name} onChange={(e) => setName(e.target.value)} {...FIELDS.saveDiplomacy.name} /></Field>
        <Field label="Relação">
          <select value={relation} onChange={(e) => setRelation(e.target.value as Diplomacy["relation"])}>
            {Object.entries(RELATION_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Contato (líder, Discord…)"><input value={contact} onChange={(e) => setContact(e.target.value)} {...FIELDS.saveDiplomacy.contact} /></Field>
        <Field label="Acordos e observações"><textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} {...FIELDS.saveDiplomacy.notes} /></Field>
        {error && <p role="alert" className="text-sm text-[var(--danger)] sm:col-span-2">{error}</p>}
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <Btn variant="primary" type="submit"><Check size={16} /> Salvar</Btn>
          <Btn onClick={onCancel}>Cancelar</Btn>
          {onDelete && <Btn variant="danger" onClick={onDelete}><Trash2 size={15} /> Excluir</Btn>}
        </div>
      </form>
    </Panel>
  );
}

function Historico({ ctx }: { ctx: Ctx }) {
  const { data } = ctx;
  const past = data.battles
    .filter((b) => b.status === "concluida" || b.status === "cancelada")
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
  const concluded = past.filter((b) => b.status === "concluida");

  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl font-bold">Histórico de guerras</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <Panel title="Batalhas concluídas"><p className="font-display text-3xl font-black">{concluded.length}</p></Panel>
        <Panel title="Cidades nossas hoje"><p className="font-display text-3xl font-black">{data.territories.filter((t) => t.status === "nossa").length}</p></Panel>
        <Panel title="Membros ativos"><p className="font-display text-3xl font-black">{data.members.filter((m) => m.active === 1).length}</p></Panel>
      </div>
      {past.length === 0 ? (
        <Empty text="Nenhuma guerra registrada ainda. Ao terminar uma batalha, marca como concluída e anota resultado e lições — ela aparece aqui." />
      ) : (
        <ul className="space-y-3">
          {past.map((b) => {
            const c = presenceCounts(data, b.id);
            return (
              <li key={b.id} className="panel-ice rounded-2xl border border-[var(--border)] p-4">
                <p className="font-display text-lg font-bold">{b.title}</p>
                <p className="text-sm text-[var(--dim)]">
                  {fmtDateTime(b.startsAt)} · {BATTLE_STATUS[b.status]}
                  {b.targetId ? ` · 🎯 ${territoryName(data, b.targetId)}` : ""} · ✅ {c.confirmado} presentes
                </p>
                {b.result && <p className="mt-2 whitespace-pre-wrap text-sm"><strong>Resultado:</strong> {b.result}</p>}
                {b.lessons && <p className="mt-1 whitespace-pre-wrap text-sm"><strong>Lições:</strong> {b.lessons}</p>}
                {!b.result && !b.lessons && b.status === "concluida" && (
                  <p className="mt-2 text-sm text-[var(--dim)]">Sem resultado anotado — edita a batalha na aba Batalhas para registrar.</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Guia({ ctx }: { ctx: Ctx }) {
  const s = ctx.data.settings;
  const [guildName, setGuildName] = useState(s.guildName);
  const [kingdom, setKingdom] = useState(s.kingdom);
  const [days, setDays] = useState<number[]>(s.battleDays.split(",").map((x) => Number(x.trim())).filter((n) => n >= 0 && n <= 6));
  const [start, setStart] = useState(s.battleStart);
  const [end, setEnd] = useState(s.battleEnd);
  const [meetingPoint, setMeetingPoint] = useState(s.meetingPoint);
  const [guideText, setGuideText] = useState(s.guideText);
  const [error, setError] = useState("");

  const toggleDay = (d: number) => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort());

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!guildName.trim()) { setError("A guild precisa de um nome."); return; }
    ctx.saveSettings({
      guildName: guildName.trim(), kingdom,
      battleDays: days.join(","), battleStart: start, battleEnd: end,
      meetingPoint, guideText,
    });
  };

  return (
    <div className="space-y-4">
      <Panel title="Guia rápido da liderança">
        <p className="whitespace-pre-wrap text-sm leading-relaxed">{s.guideText || "Guia vazio — escreve o seu nos ajustes abaixo."}</p>
      </Panel>

      <Panel title="Ajustes da guild">
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <Field label="Nome da guild *">
            <input value={guildName} onChange={(e) => setGuildName(e.target.value)} {...FIELDS.saveSettings.guildName} />
          </Field>
          <Field label="Reino (facção da guild)">
            <input value={kingdom} onChange={(e) => setKingdom(e.target.value)} {...FIELDS.saveSettings.kingdom} placeholder="Ex.: Helheim" list="faccoes-reinos" />
            <datalist id="faccoes-reinos">
              {ctx.data.factions.map((f) => <option key={f.id} value={f.name} />)}
            </datalist>
          </Field>
          <div className="sm:col-span-2">
            <span className="mb-1 block text-[13px] font-medium text-[var(--dim)]">Dias de batalha na semana</span>
            <div className="flex flex-wrap gap-1.5">
              {DAY_NAMES.map((name, d) => (
                <Btn key={name} variant={days.includes(d) ? "chipOn" : "chip"} onClick={() => toggleDay(d)}>
                  {name}
                </Btn>
              ))}
            </div>
            <p className="mt-1 text-[13px] text-[var(--dim)]">Confere os dias/horários atuais do jogo e ajusta aqui — a contagem regressiva usa isso.</p>
          </div>
          <Field label="Horário de início"><input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
          <Field label="Horário de término"><input type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
          <Field label="Ponto de encontro padrão">
            <input value={meetingPoint} onChange={(e) => setMeetingPoint(e.target.value)} {...FIELDS.saveSettings.meetingPoint} placeholder="Ex.: Prontera, perto do NPC…" />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Texto do guia rápido">
              <textarea rows={10} value={guideText} onChange={(e) => setGuideText(e.target.value)} {...FIELDS.saveSettings.guideText} />
            </Field>
          </div>
          {error && <p role="alert" className="text-sm text-[var(--danger)] sm:col-span-2">{error}</p>}
          <div className="sm:col-span-2">
            <Btn variant="primary" type="submit"><SettingsIcon size={16} /> Salvar ajustes</Btn>
          </div>
        </form>
      </Panel>

      <Panel title="Como a liderança usa">
        <ul className="list-disc space-y-1.5 pl-5 text-sm">
          <li><strong>Hoje:</strong> resumo do dia em três áreas — Batalha (para onde ir), Suprimentos (para onde levar) e Clã (quem está ativo ou não).</li>
          <li><strong>Mapa:</strong> marca dono, estado e prioridade de cada cidade depois de cada guerra.</li>
          <li><strong>Facções:</strong> bandeira, cor, deus e texto de cada reino, com as cidades de cada um e atalho para o mapa.</li>
          <li><strong>Batalhas:</strong> cria o plano, acompanha presença e copia a ordem do dia para o grupo.</li>
          <li><strong>Clã e Legiões:</strong> mantém membros, classes e comandantes atualizados.</li>
          <li><strong>Equipes:</strong> monta as parties por vagas de classe, com o ícone de cada classe — Bardo e Odalisca são classes distintas.</li>
          <li><strong>Suprimentos e Diplomacia:</strong> evita faltar item e atacar aliado; cada suprimento tem destino (cidade + complemento).</li>
          <li><strong>Cargo Guerra:</strong> o público normal vê só o Hoje. Para outra liderança editar, ela se cadastra no Login do General deste site e você dá a tag Guerra lá — todo mundo vê as mudanças ao recarregar.</li>
        </ul>
      </Panel>
    </div>
  );
}

// Menu Cadastrados (so Guerra/admin): todos os cadastros do Login
// do General, com dar/tirar tag Guerra e excluir (nunca a si mesmo;
// admin geral nao e excluido nem rebaixado aqui).
const ROLE_LABEL: Record<string,string> = { admin: "Admin geral", guerra: "Guerra", general: "Aguardando tag", recusado: "Recusado" };
function Cadastrados({ ctx }: { ctx: Ctx }) {
  const list = ctx.data.cadastrados;
  return (
    <Panel title="Cadastrados — dar tag Guerra ou excluir">
      <p className="text-sm text-[var(--dim)]">
        Todos que se cadastraram no Login do General. Dar a tag <strong className="text-[var(--text)]">Guerra</strong> libera
        as áreas da liderança; excluir apaga o cadastro da lista (a pessoa pode se cadastrar de novo).
      </p>
      {list.length === 0 ? <p className="mt-3 text-sm text-[var(--dim)]">Nenhum cadastro ainda.</p> : (
        <ul className="mt-3 divide-y divide-[var(--border)]">
          {list.map((c) => {
            const isSelf = c.id === ctx.youId;
            const isAdmin = c.role === "admin";
            return (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span className="min-w-0">
                  <strong>{c.nick || "Sem nick"}</strong>{isSelf && <span className="text-[var(--dim)]"> (você)</span>}
                  <span className="block break-all text-[var(--dim)]">{c.email}</span>
                  <span className="text-[var(--dim)]">{ROLE_LABEL[c.role] ?? c.role}{c.createdAt ? ` · cadastrado em ${fmtDateTime(c.createdAt)}` : ""}</span>
                </span>
                <span className="flex flex-wrap gap-2">
                  {!isAdmin && c.role !== "guerra" && (
                    <Btn variant="primary" onClick={() => ctx.grantGuerra({ museId: c.id, name: c.nick || c.email })}>
                      <Check size={15} /> Dar tag Guerra
                    </Btn>
                  )}
                  {c.role === "guerra" && !isSelf && (
                    <Btn onClick={() => ctx.revokeGuerra(c.id)}><Trash2 size={15} /> Tirar tag</Btn>
                  )}
                  {!isSelf && !isAdmin && (
                    <Btn onClick={() => { if (window.confirm(`Excluir o cadastro de ${c.nick || c.email}?`)) ctx.deleteProfile(c.id); }}>
                      <Trash2 size={15} /> Excluir
                    </Btn>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

// Gestão do cargo Guerra (só quem tem a tag vê esta aba): cadastros
// aguardando aprovação e quem já tem a tag. A trava é no banco
// (RLS + trigger anti-autopromoção no Supabase).
function CargoGuerra({ ctx }: { ctx: Ctx }) {
  const { data } = ctx;
  return (
    <Panel title="Generais cadastrados — cargo Guerra">
      <p className="text-sm text-[var(--dim)]">
        O público normal vê só a tela <strong className="text-[var(--text)]">Hoje</strong>. Mapa, Facções, Batalhas, Clã,
        Legiões, Equipes, Suprimentos, Diplomacia, Histórico e Guia e ajustes só aparecem e só podem ser editados
        por quem fez login e tem o cargo <strong className="text-[var(--text)]">Guerra</strong>. O dono já tem o cargo;
        a tag só pode ser dada pelo dono ou por quem já tem Guerra.
      </p>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-[var(--dim)]">
        <li>A pessoa abre este site, entra no <strong className="text-[var(--text)]">Login do General</strong> e se cadastra com e-mail e senha.</li>
        <li>O cadastro dela aparece na lista de aguardando aprovação aqui embaixo.</li>
        <li>Você aprova aqui e ela passa a ver e editar todas as áreas.</li>
      </ol>

      {data.guerraRequests.length > 0 && (
        <div className="mt-4">
          <h3 className="font-display mb-1.5 font-bold">Cadastros aguardando aprovação</h3>
          <ul className="divide-y divide-[var(--border)]">
            {data.guerraRequests.map((r) => (
              <li key={r.museId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span className="inline-flex items-center gap-2">
                  <Shield size={15} className="text-[var(--accent)]" />
                  <strong>{r.name || "Sem nome"}</strong>
                  {r.createdAt && <span className="text-[var(--dim)]">· cadastrado em {fmtDateTime(r.createdAt)}</span>}
                </span>
                <span className="flex gap-2">
                  <Btn variant="primary" onClick={() => ctx.grantGuerra({ museId: r.museId, name: r.name })}>
                    <Check size={15} /> Dar cargo Guerra
                  </Btn>
                  <Btn onClick={() => ctx.revokeGuerra(r.museId)}>Recusar</Btn>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4">
        <h3 className="font-display mb-1.5 font-bold">Quem tem o cargo Guerra</h3>
        <ul className="divide-y divide-[var(--border)]">
          <li className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <span className="inline-flex items-center gap-2">
              <Shield size={15} className="text-[var(--accent)]" />
              <strong>Dono da central (admin)</strong>
              <span className="text-[var(--dim)]">· cargo definido no Supabase</span>
            </span>
          </li>
          {data.guerraMembers.map((m) => (
            <li key={m.museId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span className="inline-flex items-center gap-2">
                <Shield size={15} className="text-[var(--accent)]" />
                <strong>{m.name || "Sem nome"}</strong>
                {m.grantedBy && <span className="text-[var(--dim)]">· dado por {m.grantedBy}</span>}
              </span>
              <Btn onClick={() => ctx.revokeGuerra(m.museId)}>
                <Trash2 size={15} /> Tirar cargo
              </Btn>
            </li>
          ))}
        </ul>
        {data.guerraMembers.length === 0 && (
          <p className="mt-1 text-sm text-[var(--dim)]">Ninguém mais com a tag ainda — só o dono.</p>
        )}
      </div>

    </Panel>
  );
}
