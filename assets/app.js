/* Central de Guerras — GitHub Pages + Supabase (sem build) */
(function () {
  "use strict";
  const $ = (s, el) => (el || document).querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const configured = window.SUPABASE_URL && !window.SUPABASE_URL.includes("COLE_AQUI") &&
                     window.SUPABASE_ANON_KEY && !window.SUPABASE_ANON_KEY.includes("COLE_AQUI");
  const sb = configured && window.supabase ? window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY) : null;

  const AREAS = [
    ["hoje", "Hoje"], ["mapa", "Mapa"], ["faccoes", "Facções"], ["batalhas", "Batalhas"],
    ["cla", "Clã"], ["legioes", "Legiões"], ["equipes", "Equipes"], ["suprimentos", "Suprimentos"],
    ["diplomacia", "Diplomacia"], ["historico", "Histórico"], ["guia", "Guia e ajustes"]
  ];
  const state = {
    area: "hoje", user: null, profile: null,
    factions: [], territories: [], members: [], battles: [], legions: [],
    teams: [], team_slots: [], supplies: [], diplomacy: [], history: [], profiles: [],
    settings: { guild_name: "-VENDETTA-" }, selectedTerritory: null,
    map: { scale: 1, x: 0, y: 0 }
  };
  const isGuerra = () => state.profile && ["guerra", "admin"].includes(state.profile.role);

  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("mostra");
    setTimeout(() => t.classList.remove("mostra"), 3600);
  }

  /* ---------- tema ---------- */
  const savedTheme = localStorage.getItem("guerras-tema");
  if (savedTheme) document.documentElement.dataset.theme = savedTheme;
  $("#themeBtn").addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("guerras-tema", next);
  });

  /* ---------- dados ---------- */
  async function loadTable(name, order) {
    if (!sb) return [];
    let q = sb.from(name).select("*");
    if (order) q = q.order(order, { ascending: true });
    const { data, error } = await q;
    if (error) { console.warn(name, error.message); return []; }
    return data || [];
  }
  async function loadAll() {
    if (!sb) {
      state.factions = window.SEED_DATA.factions;
      state.territories = window.SEED_DATA.territories.map((t, i) => ({ id: "seed-" + i, ...t }));
      return;
    }
    [state.factions, state.territories, state.members, state.battles, state.legions,
     state.teams, state.team_slots, state.supplies] = await Promise.all([
      loadTable("factions", "name"), loadTable("territories", "name"), loadTable("members", "nick"),
      loadTable("battles", "battle_date"), loadTable("legions", "name"), loadTable("teams", "name"),
      loadTable("team_slots", "created_at"), loadTable("supplies", "destination")]);
    const settings = await loadTable("settings");
    if (settings[0]) state.settings = settings[0];
    if (isGuerra()) {
      [state.diplomacy, state.history, state.profiles] = await Promise.all([
        loadTable("diplomacy", "guild"), loadTable("history", "happened_on"), loadTable("profiles", "created_at")]);
    } else { state.diplomacy = []; state.history = []; state.profiles = []; }
  }
  async function loadProfile() {
    state.profile = null;
    if (!sb || !state.user) return;
    const { data } = await sb.from("profiles").select("*").eq("id", state.user.id).single();
    state.profile = data || null;
  }
  async function refresh() { await loadProfile(); await loadAll(); render(); }

  /* ---------- menu ---------- */
  function renderMenu() {
    const menu = $("#menu");
    const guerra = isGuerra();
    menu.className = "menu" + (guerra ? "" : " publico");
    const areas = guerra ? AREAS : [["hoje", "Hoje"]];
    menu.innerHTML = areas.map(([id, label]) =>
      `<button type="button" data-area="${id}" class="${state.area === id ? "ativo" : ""}">${label}</button>`).join("") +
      `<button type="button" data-area="login" class="login ${state.area === "login" ? "ativo" : ""}">Login do General${state.user ? " ✓" : ""}</button>`;
    menu.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { state.area = b.dataset.area; render(); }));
    $("#guildName").textContent = state.settings.guild_name || "-VENDETTA-";
  }

  /* ---------- mapa (zoom só pela lupa; arrastar move; scroll desativado) ---------- */
  function realmColor(realm) {
    const f = state.factions.find((x) => x.name === realm);
    if (f) return f.color;
    return realm === "Núcleo" ? "#f5c542" : "#2dd4bf";
  }
  function mapHTML() {
    const pins = state.territories.map((t) => `
      <button type="button" class="pin ${t.priority ? "alvo" : ""}" data-pin="${esc(t.id)}"
        style="left:${t.x}%;top:${t.y}%;background:${realmColor(t.realm)}"
        title="${esc(t.name)} — ${esc(t.realm)}">${esc(t.name.slice(0, 2).toUpperCase())}<span class="nivel">${t.level}</span></button>`).join("");
    return `<div class="mapa-wrap" id="mapaWrap">
      <div class="mapa" id="mapa">${pins}</div>
      <div class="mapa-controles">
        <button type="button" id="zoomIn" aria-label="Aproximar">+</button>
        <button type="button" id="zoomOut" aria-label="Afastar">−</button>
      </div>
      <div class="mapa-legenda">Guerra do Território · arrasta p/ navegar · lupa p/ zoom</div>
    </div>
    <div id="pinDetalhe">${state.selectedTerritory ? territoryDetail(state.selectedTerritory) : ""}</div>`;
  }
  function territoryDetail(t) {
    const edit = isGuerra() ? `
      <form id="terrForm" class="linha" style="margin-top:12px">
        <label>Estado <select name="state">
          ${["neutro", "nosso", "inimigo", "alvo", "batalha", "reconstruindo", "travado"].map((s) =>
            `<option ${t.state === s ? "selected" : ""}>${s}</option>`).join("")}
        </select></label>
        <label>Dono <input name="owner" value="${esc(t.owner)}"></label>
        <label>Alvo prioritário <select name="priority">
          <option value="false" ${!t.priority ? "selected" : ""}>não</option>
          <option value="true" ${t.priority ? "selected" : ""}>sim</option></select></label>
        <button class="btn" type="submit">Salvar território</button>
      </form>` : "";
    return `<section class="card detalhe"><h2>${esc(t.name)}</h2>
      <p>${esc(t.realm)} · ${esc(t.region)} · nível ${t.level} · estado <strong>${esc(t.state)}</strong>${t.owner ? " · dono: " + esc(t.owner) : ""}${t.priority ? ' · <span class="tag warn">alvo prioritário</span>' : ""}</p>${edit}</section>`;
  }
  function bindMap() {
    const wrap = $("#mapaWrap"), mapa = $("#mapa");
    if (!wrap) return;
    const apply = () => { mapa.style.transform = `translate(${state.map.x}px,${state.map.y}px) scale(${state.map.scale})`; };
    apply();
    wrap.addEventListener("wheel", (e) => e.preventDefault(), { passive: false }); // sem zoom por scroll
    $("#zoomIn").addEventListener("click", () => { state.map.scale = Math.min(4, state.map.scale * 1.3); apply(); });
    $("#zoomOut").addEventListener("click", () => { state.map.scale = Math.max(1, state.map.scale / 1.3); if (state.map.scale === 1) { state.map.x = 0; state.map.y = 0; } apply(); });
    let drag = null;
    mapa.addEventListener("pointerdown", (e) => { drag = { x: e.clientX - state.map.x, y: e.clientY - state.map.y }; mapa.setPointerCapture(e.pointerId); });
    mapa.addEventListener("pointermove", (e) => { if (!drag) return; state.map.x = e.clientX - drag.x; state.map.y = e.clientY - drag.y; apply(); });
    mapa.addEventListener("pointerup", () => { drag = null; });
    mapa.querySelectorAll("[data-pin]").forEach((p) => p.addEventListener("click", () => {
      state.selectedTerritory = state.territories.find((t) => String(t.id) === p.dataset.pin);
      render();
    }));
    const form = $("#terrForm");
    if (form) form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      await updateRow("territories", state.selectedTerritory.id, {
        state: fd.get("state"), owner: fd.get("owner"), priority: fd.get("priority") === "true"
      });
    });
  }

  /* ---------- CRUD genérico (escrita barrada pelo RLS sem cargo Guerra) ---------- */
  async function insertRow(table, row) {
    if (!sb) return toast("Configure o Supabase no config.js primeiro.");
    const { error } = await sb.from(table).insert(row);
    if (error) return toast("Erro: " + error.message);
    toast("Salvo."); await refresh();
  }
  async function updateRow(table, id, row) {
    if (!sb) return toast("Configure o Supabase no config.js primeiro.");
    const { error } = await sb.from(table).update(row).eq("id", id);
    if (error) return toast("Erro: " + error.message);
    toast("Atualizado."); await refresh();
  }
  async function deleteRow(table, id) {
    if (!confirm("Excluir este registro?")) return;
    const { error } = await sb.from(table).delete().eq("id", id);
    if (error) return toast("Erro: " + error.message);
    toast("Excluído."); await refresh();
  }
  function bindCrud(table) {
    const form = $("#crudForm");
    if (form) form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const row = {};
      new FormData(form).forEach((v, k) => { row[k] = v === "true" ? true : v === "false" ? false : (v === "" ? null : v); });
      await insertRow(table, row);
    });
    document.querySelectorAll("[data-del]").forEach((b) =>
      b.addEventListener("click", () => deleteRow(table, b.dataset.del)));
  }
  const delBtn = (id) => isGuerra() ? `<button class="btn perigo" type="button" data-del="${esc(id)}">Excluir</button>` : "";
  const field = (label, name, type, extra) =>
    `<label>${label} <input name="${name}" type="${type || "text"}" ${extra || ""}></label>`;
  const selectField = (label, name, options) =>
    `<label>${label} <select name="${name}">${options.map((o) => `<option>${esc(o)}</option>`).join("")}</select></label>`;

  /* ---------- Hoje (público, sem botões de editar) ---------- */
  function nextBattle() {
    const days = [3, 6, 0]; // qua, sáb, dom 20h
    const now = new Date();
    for (let add = 0; add < 8; add++) {
      const d = new Date(now); d.setDate(now.getDate() + add); d.setHours(20, 0, 0, 0);
      if (days.includes(d.getDay()) && d > now) return d;
    }
    return now;
  }
  function viewHoje() {
    const nb = nextBattle();
    const diff = nb - new Date();
    const h = Math.floor(diff / 3600000), m = Math.floor(diff % 3600000 / 60000);
    const battle = state.battles[0];
    const targets = state.territories.filter((t) => t.priority || t.state === "alvo");
    const byDest = {};
    state.supplies.forEach((s) => { (byDest[s.destination || "a definir"] ||= []).push(s); });
    const active = state.members.filter((x) => x.active);
    return `
    ${!configured ? `<div class="aviso"><strong>Modo de demonstração:</strong> preencha <code>config.js</code> com a URL e a anon key do seu Supabase (passo a passo no README). Os dados abaixo são o seed local.</div>` : ""}
    <section class="card banner"><p class="muted" style="margin:0">PRÓXIMA BATALHA</p>
      <p class="contagem">EM ${h}H ${String(m).padStart(2, "0")}MIN</p>
      <p class="muted">Pelo calendário semanal · ${nb.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" })}, 20:00<br>
      Calendário: ${esc(state.settings.battle_days || "quarta, sábado, domingo")} · ${esc(state.settings.battle_time || "20:00–21:00")}</p>
    </section>
    <section class="card"><h2>Mapa dos territórios</h2>${mapHTML()}</section>
    <div class="grid">
      <section class="card"><h2>Batalha — onde ir</h2>
        ${battle ? `<p><strong>${esc(battle.title)}</strong></p>
          <p>Alvo principal: <strong>${esc(battle.main_target || "a definir")}</strong><br>
          2º alvo: ${esc(battle.second_target || "—")}<br>Encontro: ${esc(battle.meeting_point || "—")}</p>`
        : `<p class="muted">Nenhuma batalha planejada ainda.</p>`}
        ${targets.length ? `<p>Alvos prioritários: ${targets.map((t) => `<span class="tag warn">${esc(t.name)}</span>`).join(" ")}</p>` : ""}
        ${state.legions.length ? `<ul class="lista">${state.legions.map((l) =>
          `<li><span><strong>${esc(l.name)}</strong> (${esc(l.kind)})</span><span>→ ${esc(l.destination || "a definir")}</span></li>`).join("")}</ul>` : ""}
        ${state.teams.length ? `<ul class="lista" style="margin-top:10px">${state.teams.map((t) =>
          `<li><span><strong>${esc(t.name)}</strong></span><span>→ ${esc(t.destination || "a definir")}</span></li>`).join("")}</ul>` : ""}
      </section>
      <section class="card"><h2>Suprimentos — para onde levar</h2>
        ${Object.keys(byDest).length ? Object.entries(byDest).map(([dest, items]) => `
          <p><strong>${esc(dest)}</strong></p><ul class="lista">${items.map((s) =>
            `<li><span>${esc(s.item)} ${esc(s.quantity)}${s.destination_detail ? " · " + esc(s.destination_detail) : ""}</span>
             <span class="tag ${s.status === "entregue" ? "ok" : "warn"}">${esc(s.status)}</span></li>`).join("")}</ul>`).join("")
        : `<p class="muted">Nenhum suprimento controlado.</p>`}
      </section>
      <section class="card"><h2>Clã — quem está ativo</h2>
        ${active.length ? `<ul class="lista">${active.map((x) => `
          <li><span><span class="classe-icone">${esc((x.class_name || "?").slice(0, 2).toUpperCase())}</span>
          <strong>${esc(x.nick)}</strong> <span class="muted">${esc(x.class_name)}</span></span>
          <span class="tag ${x.presence === "confirmado" ? "ok" : "warn"}">${esc(x.presence)}</span></li>`).join("")}</ul>`
        : `<p class="muted">Nenhum membro cadastrado.</p>`}
      </section>
    </div>`;
  }

  /* ---------- áreas Guerra ---------- */
  function viewMapa() {
    return `<section class="card"><h2>Mapa</h2>${mapHTML()}
      <p class="muted small">${state.territories.length} territórios · toque num pin para ver/editar estado, dono e alvo.</p></section>`;
  }
  function viewFaccoes() {
    return `<div class="grid">${state.factions.map((f) => {
      const cities = state.territories.filter((t) => t.realm === f.name);
      return `<section class="card faccao" style="--cor:${esc(f.color)}">
        <p class="deus">${esc(f.name)} <span class="muted">· ${esc(f.god)}</span></p>
        <p><span class="tag">${esc(f.title)}</span></p><p>${esc(f.description)}</p>
        <p class="muted small">${cities.length} cidades: ${cities.map((c) => esc(c.name)).join(", ")}</p></section>`;
    }).join("")}</div>`;
  }
  function genericView(title, table, items, renderItem, formFields) {
    return `<section class="card"><h2>${title}</h2>
      ${items.length ? `<ul class="lista">${items.map(renderItem).join("")}</ul>` : `<p class="muted">Nada cadastrado ainda.</p>`}
      </section>
      <section class="card"><h2>Adicionar</h2><form id="crudForm"><div class="linha">${formFields}</div>
      <button class="btn" type="submit">Salvar</button></form></section>`;
  }
  const views = {
    mapa: viewMapa, faccoes: viewFaccoes,
    batalhas: () => genericView("Batalhas", "battles", state.battles,
      (b) => `<li><span><strong>${esc(b.title)}</strong> · ${esc(b.battle_date || "")} ${esc(b.start_time || "")}<br>
        <span class="muted">Alvo: ${esc(b.main_target)} · 2º: ${esc(b.second_target)} · Encontro: ${esc(b.meeting_point)}</span></span>${delBtn(b.id)}</li>`,
      field("Título", "title", "text", "required") + field("Data", "battle_date", "date") +
      field("Alvo principal", "main_target") + field("2º alvo", "second_target") + field("Encontro", "meeting_point")),
    cla: () => genericView("Clã", "members", state.members,
      (x) => `<li><span><span class="classe-icone">${esc((x.class_name || "?").slice(0, 2).toUpperCase())}</span>
        <strong>${esc(x.nick)}</strong> · ${esc(x.class_name)} · ${x.active ? "ativo" : "inativo"} · ${esc(x.presence)}</span>${delBtn(x.id)}</li>`,
      field("Nick", "nick", "text", "required") + selectField("Classe", "class_name", window.SEED_DATA.classes) +
      selectField("Ativo", "active", ["true", "false"]) + selectField("Presença", "presence", ["confirmado", "talvez", "ausente", "confirmar"])),
    legioes: () => genericView("Legiões", "legions", state.legions,
      (l) => `<li><span><strong>${esc(l.name)}</strong> (${esc(l.kind)}) → ${esc(l.destination)} · líder: ${esc(l.leader)}</span>${delBtn(l.id)}</li>`,
      field("Nome", "name", "text", "required") + selectField("Tipo", "kind", ["ataque", "suprimento"]) +
      field("Destino", "destination") + field("Líder", "leader")),
    equipes: () => {
      const slots = (team) => state.team_slots.filter((s) => s.team_id === team.id);
      return `<section class="card"><h2>Equipes</h2>
        ${state.teams.length ? state.teams.map((t) => `<p><strong>${esc(t.name)}</strong> → ${esc(t.destination || "a definir")} ${delBtn(t.id)}</p>
          <ul class="lista">${slots(t).map((s) => `<li><span><span class="classe-icone">${esc(s.class_name.slice(0, 2).toUpperCase())}</span>
            ${esc(s.class_name)} — ${esc(s.member_nick || "vaga aberta")}</span></li>`).join("") || '<li class="muted">Sem vagas.</li>'}</ul>`).join("")
        : `<p class="muted">Nenhuma equipe montada.</p>`}</section>
        <section class="card"><h2>Nova equipe</h2><form id="crudForm"><div class="linha">
          ${field("Nome", "name", "text", "required")}${field("Destino", "destination")}</div>
          <button class="btn" type="submit">Salvar equipe</button></form></section>
        <section class="card"><h2>Adicionar vaga</h2><form id="slotForm"><div class="linha">
          <label>Equipe <select name="team_id">${state.teams.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("")}</select></label>
          ${selectField("Classe (Bardo e Odalisca separados)", "class_name", window.SEED_DATA.classes)}
          ${field("Membro (vazio = vaga aberta)", "member_nick")}</div>
          <button class="btn" type="submit">Salvar vaga</button></form></section>`;
    },
    suprimentos: () => genericView("Suprimentos", "supplies", state.supplies,
      (s) => `<li><span><strong>${esc(s.item)}</strong> ${esc(s.quantity)} → ${esc(s.destination)} ${esc(s.destination_detail)}
        · resp.: ${esc(s.responsible)} · ${esc(s.status)}</span>${delBtn(s.id)}</li>`,
      field("Item", "item", "text", "required") + field("Quantidade", "quantity") + field("Responsável", "responsible") +
      field("Destino (cidade)", "destination", "text", "required") + field("Complemento do destino", "destination_detail") +
      selectField("Status", "status", ["pendente", "a caminho", "entregue"])),
    diplomacia: () => genericView("Diplomacia", "diplomacy", state.diplomacy,
      (d) => `<li><span><strong>${esc(d.guild)}</strong> · ${esc(d.faction)} · ${esc(d.relation)}<br><span class="muted">${esc(d.notes)}</span></span>${delBtn(d.id)}</li>`,
      field("Guild", "guild", "text", "required") +
      selectField("Facção", "faction", state.factions.map((f) => f.name).concat([""])) +
      selectField("Relação", "relation", ["aliado", "neutro", "inimigo", "não atacar"]) + field("Notas", "notes")),
    historico: () => genericView("Histórico", "history", state.history,
      (x) => `<li><span><strong>${esc(x.title)}</strong> · ${esc(x.happened_on || "")}<br><span class="muted">${esc(x.notes)}</span></span>${delBtn(x.id)}</li>`,
      field("Título", "title", "text", "required") + field("Data", "happened_on", "date") + field("Notas", "notes")),
    guia: () => `
      <section class="card"><h2>Guia e ajustes</h2>
        <p>Batalhas: quarta, sábado e domingo, 20:00–21:00 (calendário editável no banco, tabela <code>settings</code>).
        Público vê só o Hoje; Mapa, Facções, Batalhas, Clã, Legiões, Equipes, Suprimentos, Diplomacia, Histórico e Guia
        só aparecem para login com cargo <strong>Guerra</strong> — e o banco (RLS) barra escrita de quem não tem o cargo,
        mesmo que a pessoa tente pela API.</p></section>
      <section class="card"><h2>Cargo Guerra — cadastros</h2>
        <p class="muted">Quem se cadastrou no Login do General aparece aqui. Só você (admin) ou quem já tem Guerra pode dar o cargo.</p>
        ${state.profiles.length ? `<ul class="lista">${state.profiles.map((p) => `
          <li><span><strong>${esc(p.nick || p.email)}</strong><br><span class="muted small">${esc(p.email)} · desde ${new Date(p.created_at).toLocaleDateString("pt-BR")}</span></span>
          <span><select data-role="${esc(p.id)}">
            ${["general", "guerra", "admin"].map((r) => `<option ${p.role === r ? "selected" : ""}>${r}</option>`).join("")}
          </select></span></li>`).join("")}</ul>` : `<p class="muted">Nenhum cadastro ainda.</p>`}
      </section>`
  };
  const crudTables = { batalhas: "battles", cla: "members", legioes: "legions", equipes: "teams", suprimentos: "supplies", diplomacia: "diplomacy", historico: "history" };

  /* ---------- Login do General ---------- */
  function viewLogin() {
    if (!configured) return `<section class="card"><h2>Login do General</h2>
      <div class="aviso">Supabase ainda não configurado: preencha <code>config.js</code> e rode <code>supabase/schema.sql</code> (README).</div></section>`;
    if (state.user) return `<section class="card"><h2>Login do General</h2>
      <p>Logado como <strong>${esc(state.profile?.nick || state.user.email)}</strong> · cargo:
      <span class="tag ${isGuerra() ? "ok" : "warn"}">${esc(state.profile?.role || "general")}</span></p>
      ${isGuerra() ? `<p>Você tem acesso às áreas de edição.</p>`
        : `<p class="muted">Seu cadastro ficou registrado. Peça o cargo <strong>Guerra</strong> ao dono ou a quem já tem a tag — a aprovação é feita em Guia e ajustes &gt; Cargo Guerra.</p>`}
      <form id="nickForm"><div class="linha">${field("Nick no jogo", "nick")}</div>
        <button class="btn ghost" type="submit">Salvar nick</button></form>
      <p><button class="btn perigo" id="logoutBtn" type="button">Sair</button></p></section>`;
    return `<section class="card"><h2>Login do General</h2>
      <p class="muted">Cadastre-se para ficar registrado e poder receber o cargo <strong>Guerra</strong>.</p>
      <form id="authForm"><div class="linha">
        ${field("Nick no jogo (só no cadastro)", "nick")}
        ${field("E-mail", "email", "email", "required")}
        ${field("Senha", "password", "password", "required minlength=6")}
      </div>
      <button class="btn" type="submit" name="mode" value="in">Entrar</button>
      <button class="btn ghost" type="submit" name="mode" value="up">Cadastrar</button></form></section>`;
  }
  function bindLogin() {
    const form = $("#authForm");
    if (form) form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const email = fd.get("email"), password = fd.get("password");
      if (e.submitter.value === "up") {
        const { error } = await sb.auth.signUp({ email, password, options: { data: { nick: fd.get("nick") || "" } } });
        if (error) return toast("Erro: " + error.message);
        toast("Cadastro feito. Se o Supabase pedir confirmação, confira seu e-mail e depois entre.");
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) return toast("Erro: " + error.message);
        toast("Bem-vindo, General.");
      }
      await refresh();
    });
    const nick = $("#nickForm");
    if (nick) nick.addEventListener("submit", async (e) => {
      e.preventDefault();
      await updateRow("profiles", state.user.id, { nick: new FormData(nick).get("nick") });
    });
    const out = $("#logoutBtn");
    if (out) out.addEventListener("click", async () => { await sb.auth.signOut(); state.user = null; state.area = "hoje"; await refresh(); });
  }

  /* ---------- render ---------- */
  function render() {
    if (!isGuerra() && !["hoje", "login"].includes(state.area)) state.area = "hoje";
    renderMenu();
    const app = $("#app");
    app.className = "app" + (isGuerra() ? "" : " centralizado");
    if (state.area === "hoje") app.innerHTML = viewHoje();
    else if (state.area === "login") app.innerHTML = viewLogin();
    else app.innerHTML = views[state.area]();
    bindMap(); bindLogin();
    if (crudTables[state.area]) bindCrud(crudTables[state.area]);
    const slot = $("#slotForm");
    if (slot) slot.addEventListener("submit", async (e) => {
      e.preventDefault(); const row = {}; new FormData(slot).forEach((v, k) => row[k] = v || null);
      await insertRow("team_slots", row);
    });
    document.querySelectorAll("[data-role]").forEach((sel) =>
      sel.addEventListener("change", () => updateRow("profiles", sel.dataset.role, { role: sel.value })));
  }

  (async function init() {
    if (sb) {
      const { data } = await sb.auth.getSession();
      state.user = data.session?.user || null;
      sb.auth.onAuthStateChange(async (_event, session) => {
        state.user = session?.user || null;
        await refresh();
      });
    }
    await refresh();
  })();
})();
