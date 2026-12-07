/* Admin Hub by RUSHED: prototype. Everything runs on sample data in the browser. */
(() => {
  "use strict";
  const D = window.FWP;
  const { now, MIN, HOUR, DAY } = D;

  // ---------- helpers ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ic = (n) => `<i data-lucide="${n}"></i>`;
  const paint = () => { try { window.lucide && window.lucide.createIcons(); } catch (e) { /* icons are decorative */ } };
  const ago = (t) => {
    const m = Math.round((now() - t) / MIN);
    if (m < 1) return "just now";
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h} h ago`;
    const d = Math.round(h / 24);
    return d < 30 ? `${d} d ago` : `${Math.round(d / 30)} mo ago`;
  };
  const mins = (m) => (m < 60 ? `${m}m` : m < 60 * 24 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 60)}h`);
  const ageStr = (days) => { const y = Math.floor(days / 365), mo = Math.floor((days % 365) / 30); return y ? `${y}y ${mo}m` : mo ? `${mo}m ${days % 30}d` : `${days}d`; };
  const dateStr = (t) => new Date(t).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
  const timeStr = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const left = (until) => { if (!until) return "Permanent"; const ms = until - now(); if (ms <= 0) return "Ended"; const h = Math.round(ms / HOUR); return h < 24 ? `${h} h left` : `${Math.round(h / 24)} d left`; };

  // ---------- settings (saved in this browser) ----------
  const defaults = {
    onboarded: false, accent: "#6c47ff", theme: "light", density: "comfortable", game: "pd", edition: "hub",
    favorites: ["kick", "ban", "warn", "announce", "teleport", "speed", "freeze", "countdown"],
    custom: [], overrides: {}, perms: null, panelName: "Admin Hub", notifyReports: true, showDots: true,
  };
  let S = { ...defaults };
  try { S = { ...defaults, ...JSON.parse(localStorage.getItem("adminhub1") || "{}") }; } catch { /* storage unavailable */ }
  if (!S.perms) S.perms = JSON.parse(JSON.stringify(D.defaultPerms));
  if (!["hub", "bridge"].includes(S.edition)) S.edition = "hub";
  if (!["light", "dark"].includes(S.theme)) S.theme = "light";
  const save = () => { try { localStorage.setItem("adminhub1", JSON.stringify(S)); } catch { /* storage unavailable */ } };

  const ME = D.staffBy("DemoAdmin");
  const editions = { hub: "Admin Hub module", bridge: "Bridge" };
  const edLong = { hub: "Admin Hub module", bridge: "Bridge + your own panel" };
  const viaLine = () => (S.edition === "bridge" ? "Sent to the Bridge module; your adapter ran it in your own panel." : "Ran in game by the Admin Hub module, using your role.");

  function applyLook() {
    const r = document.documentElement;
    r.style.setProperty("--accent", S.accent);
    const hex = S.accent.replace("#", "");
    const [R, G, B] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const lum = (0.299 * R + 0.587 * G + 0.114 * B) / 255;
    r.style.setProperty("--accent-ink", lum > 0.62 ? "#111" : "#fff");
    r.dataset.theme = S.theme;
    r.dataset.density = S.density;
    $("#panel-name").textContent = S.panelName || "Admin Hub";
  }

  // ---------- data access ----------
  const game = () => D.games.find((g) => g.id === S.game);
  const servers = () => D.servers[S.game];
  const serverById = (id) => Object.values(D.servers).flat().find((s) => s.id === id);
  const P = (id) => D.players[id];
  const gamePlayers = () => Object.values(D.players).filter((p) => p.game === S.game);
  const online = () => servers().flatMap((s) => s.players.map(P));
  const openReports = () => D.reports.filter((r) => r.status === "open" && r.game === S.game);
  const reported = (id) => openReports().some((r) => r.against === id);
  const activeBans = () => gamePlayers().filter((p) => p.banned && (p.banned.until === null || p.banned.until > now()));
  const totalOnline = () => servers().reduce((n, s) => n + s.players.length + s.staff.length, 0);
  const allCommands = () => [...D.commands, ...S.custom];
  const cmdById = (id) => allCommands().find((c) => c.id === id);
  const cmdRank = (c) => S.overrides[c.id]?.rank || c.rank;
  const cmdOn = (c) => S.overrides[c.id]?.enabled !== false;
  const canRun = (c) => cmdOn(c) && D.rankPower(ME.rank) >= D.rankPower(cmdRank(c));
  const hasPerm = (perm) => (S.perms[ME.rank] || []).includes(perm);

  function avatarSvg(l) {
    const hair = l.hat
      ? `<rect x="9" y="7" width="22" height="5" rx="2" fill="${l.hair}"/><rect x="12" y="2" width="16" height="7" rx="3" fill="${l.hair}"/>`
      : `<path d="M11 16v-3a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5v3c-2-3-4-4-9-4s-7 1-9 4z" fill="${l.hair}"/>`;
    return `<svg viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" fill="${l.bg}"/><rect x="8" y="29" width="24" height="14" rx="4" fill="${l.shirt}"/><rect x="11" y="9" width="18" height="18" rx="5" fill="${l.skin}"/>${hair}<circle cx="16.5" cy="18.5" r="1.5" fill="#1b1b1b"/><circle cx="23.5" cy="18.5" r="1.5" fill="#1b1b1b"/><path d="M16.5 22.6q3.5 2.6 7 0" stroke="#1b1b1b" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>`;
  }
  const av = (look, cls = "") => `<span class="av ${cls}">${avatarSvg(look)}</span>`;
  const statusPill = (p) => p.banned ? `<span class="pill pill-bad">Banned</span>` : p.server ? `<span class="pill pill-good">${esc(serverById(p.server)?.name || "Online")}</span>` : `<span class="pill">Offline</span>`;
  const warns = (p) => p.history.filter((h) => h.kind === "warn").length;
  const bansCount = (p) => p.history.filter((h) => h.kind === "ban").length;

  // ---------- toasts & log ----------
  function toast(msg, sub, icon = "check-circle-2") {
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `${ic(icon)}<div>${esc(msg)}${sub ? `<small>${esc(sub)}</small>` : ""}</div>`;
    $("#toasts").appendChild(el);
    paint();
    setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 260); }, 4300);
  }
  function log(action, target, detail, serverName) {
    D.audit.unshift({ t: now(), staff: ME.name, action, target: target || "", detail: detail || "", server: serverName || "", via: editions[S.edition], game: S.game });
  }

  // ---------- core actions ----------
  function removeFromServer(p) {
    const s = p.server && serverById(p.server);
    if (s) s.players = s.players.filter((id) => id !== p.id);
    p.server = null; p.lastSeen = now();
    return s;
  }
  const closeReports = (p, outcome) => D.reports.forEach((r) => { if (r.against === p.id && r.status === "open") { r.status = outcome; r.by = ME.name; } });
  function kick(p, reason) {
    const s = removeFromServer(p);
    p.history.unshift({ kind: "kick", title: "Kicked", reason: reason || "No reason given", by: ME.name, t: now() });
    closeReports(p, "Kicked");
    log("Kick", p.user, reason, s?.name);
  }
  function warn(p, reason) {
    p.history.unshift({ kind: "warn", title: "Warned", reason: reason || "No reason given", by: ME.name, t: now() });
    closeReports(p, "Warned");
    log("Warn", p.user, reason, serverById(p.server)?.name);
  }
  function ban(p, length, reason, opts = {}) {
    const s = p.server && serverById(p.server);
    D.addBan(p, length, reason || "No reason given", ME.name, 0, opts);
    closeReports(p, "Banned");
    log("Ban", p.user, `${reason || "No reason given"} (${length.toLowerCase()})`, s?.name);
    discordPost("bans", `@${p.user} banned (${length.toLowerCase()})`, [`Reason: ${reason || "No reason given"}`, `By: @${ME.name}`]);
  }
  function unban(p) {
    p.banned = null;
    p.history.unshift({ kind: "unban", title: "Ban revoked", reason: "", by: ME.name, t: now() });
    log("Unban", p.user, "", "");
  }

  // ---------- modal ----------
  const modalRoot = $("#modal-root");
  let modalState = null; // { render, onKey }
  let lastFocus = null;
  let closeTimer = null;
  function openModal(render, opts = {}) {
    if (!modalState) lastFocus = document.activeElement;
    clearTimeout(closeTimer);
    modalState = { render, cls: opts.cls || "", palette: !!opts.palette, fresh: true };
    drawModal(true);
  }
  function drawModal(focus, dir) {
    if (!modalState) return;
    let wrap = $(".modal-wrap", modalRoot);
    if (modalState.fresh || !wrap || wrap.classList.contains("closing")) {
      modalRoot.innerHTML = `<div class="modal-wrap"><div class="modal" role="dialog" aria-modal="true"></div></div>`;
      wrap = $(".modal-wrap", modalRoot);
      wrap.addEventListener("mousedown", (e) => { if (e.target === wrap) closeModal(); });
      modalState.fresh = false;
    }
    const m = $(".modal", wrap);
    const scroll = m.scrollTop;
    m.className = `modal ${modalState.cls}`;
    m.innerHTML = modalState.render.html();
    if (dir) { void m.offsetWidth; m.classList.add(dir === "back" ? "slide-back" : "slide-fwd"); }
    m.scrollTop = focus ? 0 : scroll;
    $$("[data-close]", m).forEach((b) => (b.onclick = closeModal));
    modalState.render.mount?.(m);
    paint();
    if (focus) (m.querySelector("[autofocus]") || m.querySelector("input, button:not([data-close])") || m).focus({ preventScroll: true });
  }
  function closeModal() {
    if (!modalState) return;
    modalState = null;
    const wrap = $(".modal-wrap", modalRoot);
    if (wrap) {
      wrap.classList.add("closing");
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => { if (!modalState) modalRoot.innerHTML = ""; }, 200);
    }
    lastFocus?.focus?.({ preventScroll: true });
  }
  const head = (title, sub, opts = {}) => `<div class="modal-head">${opts.back ? `<button class="icon-btn" data-back aria-label="Back">${ic("chevron-left")}</button>` : ""}${opts.lead || ""}<div class="grow"><h3>${title}</h3>${sub ? `<span class="sub">${sub}</span>` : ""}</div><button class="icon-btn" data-close aria-label="Close">${ic("x")}</button></div>`;

  // ---------- player card ----------
  function openPlayer(id, page = "main", prefill = null) {
    const st = { id, page, dur: "1 day", alts: false, universe: true, prefill };
    const render = {
      html: () => playerHtml(st),
      mount: (m) => playerMount(m, st),
    };
    openModal(render);
  }
  function playerHtml(st) {
    const p = P(st.id);
    const s = p.server && serverById(p.server);
    const lead = av(p.look, "av-lg");
    const sub = `@${esc(p.user)}`;
    const back = st.page !== "main";
    const pills = `<div class="btn-row" style="margin-top:6px">${statusPill(p)}${reported(p.id) ? `<span class="pill pill-bad">${ic("flag")}Reported</span>` : ""}${warns(p) ? `<span class="pill pill-warn">${warns(p)} warn${warns(p) > 1 ? "s" : ""}</span>` : ""}</div>`;
    if (st.page === "main") {
      const session = s ? Math.round((now() - p.joined) / MIN) : null;
      const latest = p.history[0];
      return `<div class="pcard" style="border:0">
        <div class="pcard-head">${lead}<div class="grow"><b>${esc(p.display)}</b><span class="sub">${sub}</span>${pills}</div><button class="icon-btn" data-close aria-label="Close">${ic("x")}</button></div>
        <div class="ptiles">
          <div class="ptile"><small>${s ? "Playtime" : "Last seen"}</small><b>${s ? (session < 5 ? "Just joined" : mins(session)) : p.banned ? "Banned" : p.visits ? ago(p.lastSeen) : "Never"}</b></div>
          <div class="ptile"><small>Account age</small><b>${ageStr(p.accountAge)}</b></div>
          <div class="ptile"><small>Visits</small><b class="num">${p.visits}</b></div>
        </div>
        <div class="alist">
          ${s ? action("kick", "log-out", "Kick") : ""}
          ${p.banned ? action("unban", "rotate-ccw", "Revoke ban") : action("ban", "ban", "Ban", "danger")}
          ${s ? action("notify", "bell", "Notify") : ""}
          ${action("warn", "triangle-alert", "Warn")}
          ${s ? action("teleport", "send", "Teleport to another server") : ""}
          ${s ? action("spectate", "eye", "Spectate") : ""}
          ${s ? action("commands", "terminal", "Run a command") : ""}
          ${action("history", "history", "Ban history", "", bansCount(p))}
          ${action("warnings", "shield-alert", "Warning history", "", warns(p))}
          ${action("chat", "message-square-text", "Chat history", "", p.chat.length)}
          ${action("notes", "sticky-note", "Staff notes", "", p.notes.length)}
          ${action("share", "share-2", "Share to Team Connect")}
        </div>
        <div class="info-sec">
          <div class="sec-label">${ic("info")}Information</div>
          <div class="info-row">${ic("hash")}<span class="muted">User ID</span><span class="v num">${p.userId}</span></div>
          <div class="info-row">${ic("calendar")}<span class="muted">First joined</span><span class="v">${p.visits ? dateStr(p.firstSeen) : "Never played"}</span></div>
          ${p.banned ? `<div class="info-row">${ic("gavel")}<span class="muted">Ban type</span><span class="v">${p.banned.universe ? "Whole experience" : "This place"}${p.banned.alts ? ", alts too" : ""}</span></div>
          <div class="info-row">${ic("paperclip")}<span class="muted">Evidence</span><span class="v">${esc(p.banned.evidence || "Unknown")}</span></div>
          <div class="info-row">${ic("clock")}<span class="muted">Ends</span><span class="v">${p.banned.until ? dateStr(p.banned.until) : "Never (permanent)"}</span></div>` : ""}
          ${latest ? `<div class="info-row plain">${av(D.staffBy(latest.by)?.look || p.look, "")}<span class="muted">Latest moderator</span><b>@${esc(latest.by)}</b></div>` : ""}
        </div>
        ${p.history.length ? `<div class="info-sec"><div class="sec-label">${ic("history")}History</div>${timeline(p.history.slice(0, 3))}</div>` : ""}
      </div>`;
    }
    const titles = { ban: "Ban", kick: "Kick", warn: "Warn", notify: "Notify", teleport: "Teleport", history: "Ban history", warnings: "Warning history", chat: "Chat history", notes: "Staff notes" };
    const h = head(`${titles[st.page]}`, `${esc(p.display)} @${esc(p.user)}`, { back });
    if (st.page === "ban") {
      const durs = ["1 hour", "1 day", "3 days", "7 days", "30 days", "Permanent"];
      return `${h}<form class="modal-body" id="pform">
        <p class="muted" style="margin-top:-6px">Restricts @${esc(p.user)} from joining. Saved with Roblox's Ban API, so it follows them into every server.</p>
        <div class="field"><label for="f-reason">Reason</label><input class="input" id="f-reason" placeholder="Type here..." autocomplete="off" autofocus value="${esc(st.prefill?.reason || "")}"><small>Shown to the player when they try to join.</small></div>
        <div class="field"><label for="f-note">Moderator note</label><textarea class="input" id="f-note" placeholder="Only staff can see this"></textarea></div>
        <div class="field"><span class="lbl">Duration</span><div class="dur-grid">${durs.map((d) => `<button type="button" data-dur="${d}" aria-pressed="${st.dur === d}" ${d === "Permanent" && !hasPerm("permban") ? "disabled title='Your role cannot give permanent bans'" : ""}>${d}</button>`).join("")}</div></div>
        <div class="field"><label for="f-ev">Evidence</label><input class="input" id="f-ev" placeholder="Link to a clip or screenshot" autocomplete="off" value="${esc(st.prefill?.evidence || "")}"></div>
        <div class="set-row"><div><b>Ban alt accounts too</b><span class="sub muted">Roblox blocks accounts it links to this player.</span></div><label class="switch"><input type="checkbox" id="f-alts" ${st.alts ? "checked" : ""}><span></span></label></div>
        <div class="set-row"><div><b>Every place in this experience</b><span class="sub muted">Not just ${esc(game().name)}'s start place.</span></div><label class="switch"><input type="checkbox" id="f-uni" ${st.universe ? "checked" : ""}><span></span></label></div>
        <div class="modal-actions"><button type="button" class="btn" data-back>Cancel</button><button class="btn btn-accent" type="submit">${ic("ban")}Ban @${esc(p.user)}</button></div>
      </form>`;
    }
    if (st.page === "kick" || st.page === "warn" || st.page === "notify") {
      const cfg = {
        kick: ["Reason", "Exploiting (fly)", "They're removed from the server and can rejoin.", "log-out", "Kick"],
        warn: ["Reason", "Spamming chat", "They see the warning in game and it's added to their history.", "triangle-alert", "Warn"],
        notify: ["Message", "Please stop spawn killing", "A private message only they can see.", "bell", "Send"],
      }[st.page];
      return `${h}<form class="modal-body" id="pform">
        <p class="muted" style="margin-top:-6px">${cfg[2]}</p>
        <div class="field"><label for="f-reason">${cfg[0]}</label><input class="input" id="f-reason" placeholder="${cfg[1]}" autocomplete="off" autofocus></div>
        ${st.page === "warn" ? `<div class="chips">${["Spamming chat", "Bad language", "Spawn killing", "Trolling"].map((r) => `<button type="button" class="chip-btn" data-fill="${r}">${r}</button>`).join("")}</div>` : ""}
        <div class="modal-actions"><button type="button" class="btn" data-back>Cancel</button><button class="btn btn-accent" type="submit">${ic(cfg[3])}${cfg[4]}</button></div>
      </form>`;
    }
    if (st.page === "teleport") {
      const others = servers().filter((x) => x.id !== p.server);
      return `${h}<div class="modal-body"><p class="muted" style="margin-top:-6px">Pick a server to send @${esc(p.user)} to.</p>
        <div class="list">${others.map((x) => `<button class="aitem" data-tp="${x.id}">${ic("server")}${esc(x.name)}<span class="meta">${x.players.length + x.staff.length}/${x.max}${x.locked ? ", locked" : ""}</span>${ic("chevron-right").replace("<i", '<i class="chev"')}</button>`).join("")}</div></div>`;
    }
    if (st.page === "history") return `${h}<div class="modal-body">${p.history.filter((x) => ["ban", "unban"].includes(x.kind)).length ? timeline(p.history.filter((x) => ["ban", "unban"].includes(x.kind))) : empty("shield-check", "No bans", "This player has never been banned.")}</div>`;
    if (st.page === "warnings") return `${h}<div class="modal-body">${p.history.filter((x) => ["warn", "kick"].includes(x.kind)).length ? timeline(p.history.filter((x) => ["warn", "kick"].includes(x.kind))) : empty("smile", "No warnings", "Nothing on record.")}</div>`;
    if (st.page === "chat") return `${h}<div class="modal-body"><div class="chatlog">${p.chat.slice().reverse().map((c) => `<div><time>${timeStr(c.t)}</time><span>${esc(c.text)}</span></div>`).join("")}</div></div>`;
    if (st.page === "notes") return `${h}<div class="modal-body">${p.notes.length ? `<div class="list">${p.notes.map((n) => `<div class="row-item">${av(D.staffBy(n.by)?.look || ME.look)}<div class="grow"><b>${esc(n.by)}</b><span class="sub" style="white-space:normal">${esc(n.text)}</span></div><span class="sub">${ago(n.t)}</span></div>`).join("")}</div>` : `<p class="muted">No notes yet. Notes are only visible to staff.</p>`}
      <form id="pform" class="field"><label for="f-reason">Add a note</label><textarea class="input" id="f-reason" placeholder="e.g. Asked to stop, was polite about it" autofocus></textarea><div class="modal-actions"><button class="btn btn-accent" type="submit">${ic("plus")}Add note</button></div></form></div>`;
    return "";
  }
  const action = (id, icon, label, cls = "", meta) => `<button class="aitem ${cls}" data-pa="${id}">${ic(icon)}${label}${meta !== undefined ? `<span class="meta">${meta}</span>` : ""}<i data-lucide="chevron-right" class="chev"></i></button>`;
  const timeline = (items) => `<ul class="timeline">${items.map((h) => `<li class="${h.kind === "ban" ? "bad" : h.kind === "warn" || h.kind === "kick" ? "warn" : h.kind === "unban" ? "good" : ""}"><b>${esc(h.title)}</b><span class="sub">${dateStr(h.t)}, ${timeStr(h.t)} by @${esc(h.by)}</span>${h.reason ? `<div class="reason"><span class="muted">Reason:</span> ${esc(h.reason)}</div>` : ""}${h.note ? `<div class="reason"><span class="muted">Note:</span> ${esc(h.note)}</div>` : ""}</li>`).join("")}</ul>`;
  const empty = (icon, title, text, extra = "") => `<div class="empty">${ic(icon)}<h3>${title}</h3><p>${text}</p>${extra}</div>`;

  function playerMount(m, st) {
    const p = P(st.id);
    const go = (page) => { st.page = page; drawModal(true, page === "main" ? "back" : "fwd"); };
    $$("[data-back]", m).forEach((b) => (b.onclick = () => go("main")));
    $$("[data-pa]", m).forEach((b) => (b.onclick = () => {
      const a = b.dataset.pa;
      if (a === "unban") { unban(p); toast(`Revoked @${p.user}'s ban`, "They can join again."); refresh(); return drawModal(); }
      if (a === "spectate") return openSpectate(p.id);
      if (a === "commands") { closeModal(); return openRunner(null, { players: [p.id] }); }
      if (a === "share") { postChat(ME.name, `Sharing @${p.user}`, p.id); toast("Shared to Team Connect", "Every staff member online can see it."); return; }
      if (a === "ban" && !hasPerm("ban")) return toast("Your role can't ban", "Ask a Head Admin to change Roles in Customize.", "lock");
      go(a);
    }));
    $$("[data-dur]", m).forEach((b) => (b.onclick = () => { st.dur = b.dataset.dur; $$("[data-dur]", m).forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
    $$("[data-fill]", m).forEach((b) => (b.onclick = () => { $("#f-reason", m).value = b.dataset.fill; }));
    $$("[data-tp]", m).forEach((b) => (b.onclick = () => {
      const to = serverById(b.dataset.tp); const from = serverById(p.server);
      from.players = from.players.filter((x) => x !== p.id); to.players.push(p.id); p.server = to.id;
      log("Teleport", p.user, `${from.name} to ${to.name}`, from.name);
      toast(`Teleported @${p.user} to ${to.name}`, viaLine()); refresh(); go("main");
    }));
    const f = $("#pform", m);
    if (f) f.onsubmit = (e) => {
      e.preventDefault();
      const v = $("#f-reason", m).value.trim();
      if (st.page === "ban") {
        ban(p, st.dur, v, { alts: $("#f-alts", m).checked, universe: $("#f-uni", m).checked, note: $("#f-note", m).value.trim(), evidence: $("#f-ev", m).value.trim() });
        toast(`Banned @${p.user} (${st.dur.toLowerCase()})`, "Saved with Roblox's Ban API. Applies in every server.", "ban");
      } else if (st.page === "kick") { kick(p, v); toast(`Kicked @${p.user}`, viaLine()); }
      else if (st.page === "warn") { warn(p, v); toast(`Warned @${p.user}`, viaLine()); }
      else if (st.page === "notify") {
        if (!v) return $("#f-reason", m).focus();
        log("Notify", p.user, v, serverById(p.server)?.name); toast(`Sent to @${p.user}`, viaLine());
      } else if (st.page === "notes") {
        if (!v) return $("#f-reason", m).focus();
        p.notes.unshift({ by: ME.name, text: v, t: now() }); log("Note", p.user, v, ""); toast("Note added", "Visible to all staff.");
        refresh(); return drawModal(true);
      }
      refresh(); go("main");
    };
  }

  // ---------- command runner ----------
  function openRunner(cmdId, preset = {}) {
    const st = { cmdId, players: [...(preset.players || [])], server: preset.server || null, values: {}, q: "", pickCmd: !cmdId };
    if (cmdId && preset.server) cmdById(cmdId).params.forEach((x, i) => { if (x.type === "server") st.values[i] = preset.server; });
    openModal({ html: () => runnerHtml(st), mount: (m) => runnerMount(m, st) }, { cls: "modal-lg" });
  }
  function runnerHtml(st) {
    if (st.pickCmd) {
      return `${head("Run a command", st.players.length ? `On ${st.players.map((id) => "@" + esc(P(id).user)).join(", ")}` : "Pick a command")}
        <div class="modal-body"><div class="search">${ic("search")}<input id="rq" placeholder="Search commands" autocomplete="off" autofocus value="${esc(st.q)}"></div>
        <div class="cmd-grid" id="rlist">${cmdButtons(allCommands().filter((c) => c.params.some((x) => x.type === "player") && match(c, st.q)), true)}</div></div>`;
    }
    const c = cmdById(st.cmdId);
    const locked = !canRun(c);
    return `${head(`${esc(c.name)}`, `${esc(c.desc)}. Needs ${esc(cmdRank(c))} or higher.`, { lead: `<span class="qi">${ic(c.icon)}</span>` })}
      <form class="modal-body" id="rform">
        ${c.params.length ? c.params.map((prm, i) => paramHtml(prm, i, st)).join("") : `<p class="muted">This command has no options.</p>`}
        <div class="info-row plain">${ic(S.edition === "bridge" ? "puzzle" : "plug")}<span class="muted">${S.edition === "bridge" ? `Runs through your adapter${c.runs ? ` as "${esc(c.runs)}"` : ""}.` : `Runs in game as <b>;${esc(c.runs || c.id)}</b>, so it works the same in chat.`}</span></div>
        <div class="modal-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn btn-accent" type="submit" ${locked ? "disabled" : ""}>${ic(locked ? "lock" : "play")}${locked ? `Needs ${esc(cmdRank(c))}` : `Run ${esc(c.name)}`}</button></div>
      </form>`;
  }
  function paramHtml(prm, i, st) {
    const id = `prm-${i}`;
    if (prm.type === "player") {
      return `<div class="field picker"><span class="lbl">${esc(prm.label)}</span>
        <div class="picked">${st.players.map((pid) => `<span class="pill ${st.just === pid ? "just" : ""}">${esc(P(pid).user)}<button type="button" data-unpick="${pid}" aria-label="Remove ${esc(P(pid).user)}">×</button></span>`).join("") || `<span class="muted" style="font-size:13px">No one picked yet</span>`}</div>
        <div class="search">${ic("search")}<input id="pq" placeholder="Search players in ${esc(game().name)}" autocomplete="off" value="${esc(st.q)}"></div>
        ${prm.single ? "" : `<div class="chips"><button type="button" class="chip-btn" data-quick="reported">Reported players</button><button type="button" class="chip-btn" data-quick="server">Everyone in a server</button></div>`}
        <div class="pick-results" id="presults"></div></div>`;
    }
    if (prm.type === "text") return `<div class="field"><label for="${id}">${esc(prm.label)}</label><input class="input" id="${id}" data-prm="${i}" placeholder="${esc(prm.placeholder || "")}" autocomplete="off" value="${esc(st.values[i] || "")}"></div>`;
    if (prm.type === "slider") {
      const v = st.values[i] ?? prm.value;
      return `<div class="field"><label for="${id}">${esc(prm.label)}</label><div class="range-row"><input type="range" id="${id}" data-prm="${i}" min="${prm.min}" max="${prm.max}" step="${prm.step}" value="${v}"><output for="${id}">${v}${prm.unit || ""}</output></div></div>`;
    }
    if (prm.type === "choice") {
      const opts = prm.options === "TOOLS" ? game().tools : prm.options;
      const v = st.values[i] ?? prm.value ?? opts[0];
      return `<div class="field"><span class="lbl">${esc(prm.label)}</span><div class="seg" role="group">${opts.map((o) => `<button type="button" data-choice="${i}" data-v="${esc(o)}" aria-pressed="${o === v}" ${o === "Permanent" && !hasPerm("permban") ? "disabled" : ""}>${esc(o)}</button>`).join("")}</div></div>`;
    }
    if (prm.type === "server") {
      const v = st.values[i] ?? (prm.all ? "all" : servers()[0].id);
      return `<div class="field"><label for="${id}">${esc(prm.label)}</label><select class="input" id="${id}" data-prm="${i}">${prm.all ? `<option value="all" ${v === "all" ? "selected" : ""}>All servers (${servers().length})</option>` : ""}${servers().map((s) => `<option value="${s.id}" ${v === s.id ? "selected" : ""}>${esc(s.name)} (${s.players.length + s.staff.length}/${s.max})</option>`).join("")}</select></div>`;
    }
    return "";
  }
  const match = (c, q) => !q || (c.name + " " + c.id + " " + c.cat).toLowerCase().includes(q.toLowerCase());
  function runnerMount(m, st) {
    if (st.pickCmd) {
      const q = $("#rq", m);
      q.oninput = () => { st.q = q.value; $("#rlist", m).innerHTML = cmdButtons(allCommands().filter((c) => c.params.some((x) => x.type === "player") && match(c, st.q)), true); paint(); bindPick(); };
      const bindPick = () => $$("[data-runpick]", m).forEach((b) => (b.onclick = () => { st.cmdId = b.dataset.runpick; st.pickCmd = false; st.q = ""; drawModal(true, "fwd"); }));
      bindPick();
      return;
    }
    const c = cmdById(st.cmdId);
    const pq = $("#pq", m);
    const prm = c.params.find((x) => x.type === "player");
    const drawResults = () => {
      const box = $("#presults", m);
      if (!box) return;
      const q = st.q.toLowerCase();
      if (!q) { box.innerHTML = ""; return; }
      const list = online().filter((p) => !st.players.includes(p.id) && (p.user.toLowerCase().includes(q) || p.display.toLowerCase().includes(q))).slice(0, 8);
      box.innerHTML = list.map((p) => `<button type="button" data-pick="${p.id}">${av(p.look)}<span><b>${esc(p.display)}</b> <span class="muted">@${esc(p.user)}</span></span><span class="muted" style="margin-left:auto;font-size:12.5px">${esc(serverById(p.server).name)}</span></button>`).join("") || `<div class="muted" style="padding:10px 12px;font-size:13px">No one online matches "${esc(st.q)}"</div>`;
      $$("[data-pick]", box).forEach((b) => (b.onclick = () => { const id = +b.dataset.pick; st.players = prm.single ? [id] : [...st.players, id]; st.just = id; st.q = ""; capture(); drawModal(); st.just = null; $("#pq", $(".modal"))?.focus(); }));
    };
    const capture = () => $$("[data-prm]", m).forEach((el) => (st.values[el.dataset.prm] = el.type === "range" ? +el.value : el.value));
    if (pq) { pq.oninput = () => { st.q = pq.value; drawResults(); }; drawResults(); if (!st.players.length) pq.focus(); }
    $$("[data-unpick]", m).forEach((b) => (b.onclick = () => { st.players = st.players.filter((x) => x !== +b.dataset.unpick); capture(); drawModal(); }));
    $$("[data-quick]", m).forEach((b) => (b.onclick = () => {
      capture();
      if (b.dataset.quick === "reported") { const ids = openReports().map((r) => r.against).filter((id) => P(id).server); st.players = [...new Set([...st.players, ...ids])]; if (!ids.length) toast("No reported players are online", "", "info"); }
      else { const s = servers().slice().sort((a, b) => b.players.length - a.players.length)[0]; st.players = [...new Set([...st.players, ...s.players])]; toast(`Added everyone in ${s.name}`, `${s.players.length} players`, "users"); }
      drawModal();
    }));
    $$("input[type=range]", m).forEach((r) => (r.oninput = () => { const pr = c.params[r.dataset.prm]; r.nextElementSibling.textContent = r.value + (pr.unit || ""); }));
    $$("[data-choice]", m).forEach((b) => (b.onclick = () => { st.values[b.dataset.choice] = b.dataset.v; $$(`[data-choice="${b.dataset.choice}"]`, m).forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
    $("#rform", m).onsubmit = (e) => {
      e.preventDefault();
      capture();
      if (prm && !st.players.length) { toast("Pick at least one player", "Search by username, or use a quick pick.", "user-round-x"); return pq?.focus(); }
      const vals = c.params.map((x, i) => st.values[i] ?? (x.type === "choice" ? (x.value ?? (x.options === "TOOLS" ? game().tools[0] : x.options[0])) : x.type === "slider" ? x.value : x.type === "server" ? (x.all ? "all" : servers()[0].id) : ""));
      const needText = ["announce", "notify", "unban"].includes(c.id);
      const ti = c.params.findIndex((x) => x.type === "text");
      if (needText && !String(vals[ti] || "").trim()) { toast(`Add a ${c.params[ti].label.toLowerCase()} first`, "", "pencil"); return $(`#prm-${ti}`, m)?.focus(); }
      closeModal();
      execute(c, st.players.map(P), vals);
      refresh();
    };
  }
  function execute(c, ps, vals) {
    const label = ps.length === 1 ? "@" + ps[0].user : `${ps.length} players`;
    const srvName = (v) => (v === "all" ? "all servers" : serverById(v)?.name);
    const text = vals.find((v, i) => c.params[i].type === "text") || "";
    switch (c.id) {
      case "kick": ps.forEach((p) => kick(p, text)); return toast(`Kicked ${label}`, viaLine());
      case "warn": ps.forEach((p) => warn(p, text)); return toast(`Warned ${label}`, viaLine());
      case "ban": ps.forEach((p) => ban(p, vals[1], text, { universe: true })); return toast(`Banned ${label} (${vals[1].toLowerCase()})`, "Saved with Roblox's Ban API.", "ban");
      case "unban": {
        const p = Object.values(D.players).find((x) => x.user.toLowerCase() === text.trim().toLowerCase());
        if (!p || !p.banned) return toast(`No active ban for "${text}"`, "Check the spelling on the Bans page.", "search-x");
        unban(p); return toast(`Revoked @${p.user}'s ban`, "They can join again.");
      }
      case "teleport": {
        const to = serverById(vals[1]);
        ps.forEach((p) => { if (p.server === to.id) return; const from = serverById(p.server); from.players = from.players.filter((x) => x !== p.id); to.players.push(p.id); p.server = to.id; });
        log("Teleport", ps.map((p) => p.user).join(", "), `to ${to.name}`, to.name); return toast(`Teleported ${label} to ${to.name}`, viaLine());
      }
      case "announce": announcements.unshift({ type: "Banner", text, target: srvName(vals[1]), t: now(), game: S.game }); log("Announce", "", text, srvName(vals[1])); return toast(`Announced to ${srvName(vals[1])}`, viaLine(), "megaphone");
      case "lock": { const s = serverById(vals[0]); s.locked = !s.locked; log(s.locked ? "Lock server" : "Unlock server", "", "", s.name); return toast(`${s.locked ? "Locked" : "Unlocked"} ${s.name}`, s.locked ? "No one new can join until you unlock it." : "Players can join again.", s.locked ? "lock" : "lock-open"); }
      case "shutdown": return shutdown(serverById(vals[0]));
      case "spectate": return openSpectate(ps[0].id);
      default: {
        const detail = c.params.map((x, i) => (x.type === "player" ? null : x.type === "server" ? srvName(vals[i]) : x.type === "slider" ? `${x.label} ${vals[i]}${x.unit || ""}` : vals[i])).filter(Boolean).join(", ");
        log(c.name, ps.map((p) => p.user).join(", "), detail, ps[0] ? serverById(ps[0].server)?.name : "");
        return toast(`${c.name}${ps.length ? ` on ${label}` : ""}${detail ? `: ${detail}` : ""}`, viaLine(), c.icon);
      }
    }
  }
  function shutdown(s) {
    const others = servers().filter((x) => x !== s);
    s.players.forEach((id, i) => { const t = others[i % others.length]; P(id).server = t.id; t.players.push(id); });
    D.servers[S.game] = servers().filter((x) => x !== s);
    log("Shutdown", "", `${s.players.length} players moved`, s.name);
    discordPost("shutdowns", `${s.name} shut down`, [`${s.players.length} players moved to other servers`, `By: @${ME.name}`]);
    toast(`Shut down ${s.name}`, "Players were moved to other servers.", "power");
  }

  // ---------- command palette (Ctrl K) ----------
  function openPalette() {
    const st = { q: "", hl: 0, items: [] };
    openModal({
      html: () => `<div class="modal-head">${ic("search")}<input id="palq" placeholder="Search players, run a command, or type &quot;kick TurboDuck&quot;" autocomplete="off" aria-label="Search" autofocus><kbd>Esc</kbd></div><div class="pal-list" id="pallist"></div>
        <div class="pal-foot"><span><kbd>↑</kbd> <kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span>Type a command then a name to run it on them</span></div>`,
      mount: (m) => {
        const input = $("#palq", m);
        const draw = () => { st.items = paletteItems(st.q); st.hl = Math.min(st.hl, Math.max(0, st.items.length - 1)); $("#pallist", m).innerHTML = paletteHtml(st); paint(); $$("[data-pal]", m).forEach((b) => (b.onclick = () => choose(+b.dataset.pal))); };
        const choose = (i) => { const it = st.items[i]; if (!it) return; closeModal(); it.go(); };
        input.oninput = () => { st.q = input.value; st.hl = 0; draw(); };
        input.onkeydown = (e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); st.hl = Math.min(st.hl + 1, st.items.length - 1); draw(); $(".pal-item.hl", m)?.scrollIntoView({ block: "nearest" }); }
          if (e.key === "ArrowUp") { e.preventDefault(); st.hl = Math.max(st.hl - 1, 0); draw(); $(".pal-item.hl", m)?.scrollIntoView({ block: "nearest" }); }
          if (e.key === "Enter") { e.preventDefault(); choose(st.hl); }
        };
        draw();
      },
    }, { cls: "palette", palette: true });
  }
  function paletteItems(q) {
    q = q.trim();
    const items = [];
    const parts = q.split(/\s+/);
    const first = parts[0]?.toLowerCase() || "";
    const rest = parts.slice(1).join(" ").toLowerCase();
    const findPlayers = (s, list) => list.filter((p) => p.user.toLowerCase().includes(s) || p.display.toLowerCase().includes(s));
    if (rest) {
      const c = allCommands().find((x) => x.id.startsWith(first) || x.name.toLowerCase().startsWith(first));
      if (c && c.params.some((x) => x.type === "player")) findPlayers(rest, online()).slice(0, 4).forEach((p) => items.push({ sec: "Run", icon: c.icon, label: `${c.name} @${p.user}`, hint: serverById(p.server).name, go: () => openRunner(c.id, { players: [p.id] }) }));
    }
    const cmds = allCommands().filter((c) => match(c, first || q)).slice(0, q ? 6 : 5);
    cmds.forEach((c) => items.push({ sec: "Commands", icon: c.icon, label: c.name, hint: canRun(c) ? c.desc : `Needs ${cmdRank(c)}`, go: () => openRunner(c.id) }));
    if (q) {
      findPlayers(q.toLowerCase(), gamePlayers()).sort((a, b) => !!b.server - !!a.server).slice(0, 6).forEach((p) => items.push({ sec: "Players", player: p, label: p.display, hint: p.banned ? "Banned" : p.server ? serverById(p.server).name : "Offline", go: () => openPlayer(p.id) }));
    }
    nav.filter((n) => !n.sep && (!q || n.label.toLowerCase().includes(q.toLowerCase()))).slice(0, q ? 3 : 4).forEach((n) => items.push({ sec: "Go to", icon: n.icon, label: n.label, hint: "", go: () => { location.hash = n.id; } }));
    if (q && !items.some((i) => i.sec === "Players") && /^[A-Za-z0-9_]{3,20}$/.test(q)) items.push({ sec: "Players", icon: "user-search", label: `Look up @${q} on Roblox`, hint: "Never played", go: () => openPlayer(lookupUser(q).id) });
    return items;
  }
  function paletteHtml(st) {
    if (!st.items.length) return `<div class="empty">${ic("search-x")}<h3>Nothing matches "${esc(st.q)}"</h3><p>Try a username, a command like "ban", or a page.</p></div>`;
    let sec = "", out = "";
    st.items.forEach((it, i) => {
      if (it.sec !== sec) { sec = it.sec; out += `<div class="pal-sec">${sec}</div>`; }
      out += `<button class="pal-item ${i === st.hl ? "hl" : ""}" data-pal="${i}">${it.player ? av(it.player.look) : `<span class="qi">${ic(it.icon)}</span>`}<span>${esc(it.label)}${it.player ? ` <span class="muted">@${esc(it.player.user)}</span>` : ""}</span><span class="hint">${esc(it.hint)}</span></button>`;
    });
    return out;
  }
  function lookupUser(name) {
    const existing = Object.values(D.players).find((p) => p.user.toLowerCase() === name.toLowerCase());
    if (existing) return existing;
    const p = D.makePlayer(S.game, null);
    p.user = name; p.display = name; p.visits = 0; p.chat = []; p.history = []; p.bad = false;
    return p;
  }

  // ---------- server modal ----------
  function openServer(id) {
    openModal({
      html: () => {
        const s = serverById(id);
        if (!s) return `${head("Server closed", "")}<div class="modal-body">${empty("server-off", "This server has shut down", "Its players were moved to other servers.")}</div>`;
        const ps = s.players.map(P).sort((a, b) => reported(b.id) - reported(a.id));
        return `${head(esc(s.name), `${s.players.length + s.staff.length} of ${s.max} players, up ${mins(s.uptime)}, ${esc(game().version)}${s.locked ? ", locked" : ""}`, { lead: `<span class="qi">${ic("server")}</span>` })}
          <div class="modal-body">
            <div class="btn-row">
              <button class="btn btn-sm" data-srun="announce">${ic("megaphone")}Message server</button>
              <button class="btn btn-sm" data-srun="lock">${ic(s.locked ? "lock-open" : "lock")}${s.locked ? "Unlock" : "Lock"}</button>
              <button class="btn btn-sm" data-srun="slowmode">${ic("timer")}Slow mode</button>
              <button class="btn btn-sm" data-srun="countdown">${ic("hourglass")}Countdown</button>
              <button class="btn btn-sm btn-danger" data-srun="shutdown">${ic("power")}Shut down</button>
            </div>
            <div class="list">
              ${s.staff.map((n) => `<div class="row-item">${av(D.staffBy(n).look)}<div class="grow"><b>${esc(n)}</b><span class="sub">Staff, ${esc(D.staffBy(n).rank)}</span></div><span class="pill pill-accent">Staff</span></div>`).join("")}
              ${ps.map((p) => `<div class="row-item"><button class="who-btn grow" data-player="${p.id}">${av(p.look)}<div><b>${esc(p.display)}</b><span class="sub">@${esc(p.user)}, joined ${ago(p.joined)}</span></div></button>${reported(p.id) ? `<span class="pill pill-bad hide-sm">Reported</span>` : ""}<div class="btn-row" style="flex-wrap:nowrap"><button class="btn btn-sm hide-sm" data-run="warn" data-pl="${p.id}">Warn</button><button class="btn btn-sm" data-run="kick" data-pl="${p.id}">Kick</button><button class="btn btn-sm btn-danger" data-pban="${p.id}">Ban</button></div></div>`).join("")}
            </div>
          </div>`;
      },
      mount: (m) => {
        $$("[data-srun]", m).forEach((b) => (b.onclick = () => {
          const c = cmdById(b.dataset.srun); const s = serverById(id);
          if (!canRun(c)) return toast(`Needs ${cmdRank(c)}`, "Your role can't use this command.", "lock");
          if (b.dataset.srun === "lock") { execute(c, [], [id]); refresh(); return drawModal(); }
          if (b.dataset.srun === "shutdown") return confirmBox(`Shut down ${s.name}?`, `All ${s.players.length} players are moved to other servers. This can't be undone.`, "Shut down server", () => { shutdown(s); refresh(); });
          closeModal(); openRunner(c.id, { server: id });
        }));
        $$("[data-pban]", m).forEach((b) => (b.onclick = () => openPlayer(+b.dataset.pban, "ban")));
      },
    }, { cls: "modal-lg" });
  }
  function confirmBox(title, text, okLabel, onOk) {
    openModal({
      html: () => `${head(esc(title), "")}<div class="modal-body"><p class="muted" style="margin-top:-6px">${esc(text)}</p><div class="modal-actions"><button class="btn" data-close>Cancel</button><button class="btn btn-accent" id="ok">${esc(okLabel)}</button></div></div>`,
      mount: (m) => { $("#ok", m).onclick = () => { closeModal(); onOk(); }; },
    });
  }

  // ---------- Team Connect ----------
  function postChat(by, text, card) { D.chat.push({ by, t: now(), text, card: card || null }); if (current() === "team") drawChat(); }

  // ---------- views ----------
  const announcements = [];
  const playerHist = Array.from({ length: 30 }, (_, i) => Math.round(150 + Math.sin(i / 4) * 12 + D.rand() * 8));
  const view = $("#view");
  const nav = [
    { sep: "Overview" }, { id: "home", label: "Home", icon: "house" }, { id: "servers", label: "Servers", icon: "server" }, { id: "map", label: "Live map", icon: "map" }, { id: "analytics", label: "Analytics", icon: "chart-no-axes-combined" },
    { sep: "Moderation" }, { id: "people", label: "People", icon: "users" }, { id: "reports", label: "Reports", icon: "flag", count: () => openReports().length || "" },
    { id: "detections", label: "Anti-exploit", icon: "shield-alert", count: () => openDets().length || "" }, { id: "chat", label: "Live chat", icon: "messages-square" },
    { id: "bans", label: "Bans", icon: "ban" }, { id: "activity", label: "Activities", icon: "activity" },
    { sep: "Tools" }, { id: "commands", label: "Commands", icon: "terminal" }, { id: "announce", label: "Announcements", icon: "megaphone" }, { id: "team", label: "Team Connect", icon: "message-circle" },
    { sep: "Settings" }, { id: "customize", label: "Customize", icon: "palette" }, { id: "integrations", label: "Integrations", icon: "bot" }, { id: "connection", label: "Game connection", icon: "plug" },
  ];
  const tabs = [{ id: "home", label: "Home", icon: "house" }, { id: "servers", label: "Servers", icon: "server" }, { id: "people", label: "People", icon: "users" }, { id: "commands", label: "Commands", icon: "terminal" }, { id: "more", label: "More", icon: "menu" }];
  const views = {};
  const viewHead = (title, sub, right = "") => `<div class="view-head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ""}</div>${right}</div>`;

  function cmdButtons(list, pickMode) {
    return list.map((c) => {
      const ok = canRun(c);
      return `<div class="cmd-wrap"><button class="cmd ${ok ? "" : "locked"}" ${pickMode ? `data-runpick="${c.id}"` : `data-run="${c.id}"`} title="${ok ? esc(c.desc) : `Needs ${esc(cmdRank(c))}`}"><span class="qi">${ic(c.icon)}</span><span style="min-width:0"><b>${esc(c.name)}</b><span class="sub">${esc(ok ? c.desc : `Needs ${cmdRank(c)}`)}</span></span></button>${pickMode ? "" : `<button class="star ${S.favorites.includes(c.id) ? "on" : ""}" data-fav="${c.id}" aria-label="${S.favorites.includes(c.id) ? "Remove from" : "Add to"} quick commands" aria-pressed="${S.favorites.includes(c.id)}">${ic("star")}</button>`}${ok ? "" : `<span class="lock-ico">${ic("lock")}</span>`}</div>`;
    }).join("");
  }

  views.home = () => {
    const hr = new Date().getHours();
    const greet = hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
    const favs = S.favorites.map(cmdById).filter(Boolean);
    const max = Math.max(...playerHist) + 10, minv = Math.min(...playerHist) - 10;
    const pts = playerHist.map((v, i) => `${(i / (playerHist.length - 1)) * 300},${96 - ((v - minv) / (max - minv)) * 86 - 5}`).join(" ");
    const staffOn = D.staff.filter((s) => s.online);
    view.innerHTML = `<div class="bento">
      <section class="tile hello span-8">
        <div><h2>${greet}, ${esc(ME.name)}</h2><p class="muted">${esc(game().name)} ${esc(game().version)}, connected through ${esc(edLong[S.edition])}.</p></div>
        <div class="stat-row">
          <button class="stat" data-go="servers" style="border:0;text-align:left;color:inherit"><small>Players online</small><b>${totalOnline()}</b></button>
          <button class="stat" data-go="servers" style="border:0;text-align:left;color:inherit"><small>Servers</small><b>${servers().length}</b></button>
          <button class="stat" data-go="reports" style="border:0;text-align:left;color:inherit"><small>Open reports</small><b>${openReports().length}</b></button>
          <button class="stat" data-go="bans" style="border:0;text-align:left;color:inherit"><small>Active bans</small><b>${activeBans().length}</b></button>
        </div>
      </section>
      <section class="tile span-4">
        <div class="tile-head"><h3>${ic("trending-up")}Players, last 30 ticks</h3><span class="pill pill-good">Live</span></div>
        <svg class="spark" viewBox="0 0 300 96" preserveAspectRatio="none" role="img" aria-label="Player count trend, now ${totalOnline()}">
          <polyline class="area" points="0,96 ${pts} 300,96" fill="var(--accent-soft)" stroke="none"/>
          <polyline class="line" pathLength="1" points="${pts}" fill="none" stroke="var(--accent)" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
        </svg>
        <div class="muted" style="font-size:12.5px;display:flex;justify-content:space-between"><span>Low ${Math.min(...playerHist)}</span><span>Now ${totalOnline()}</span><span>High ${Math.max(...playerHist)}</span></div>
      </section>
      <section class="tile span-7">
        <div class="tile-head"><h3>${ic("zap")}Quick commands</h3><a class="btn btn-sm btn-ghost" href="#commands">Edit</a></div>
        ${favs.length ? `<div class="qc-grid">${favs.map((c) => `<button class="qc" data-run="${c.id}"><span class="qi">${ic(c.icon)}</span>${esc(c.name)}</button>`).join("")}</div>` : `<p class="muted">Star commands on the Commands page to pin them here.</p>`}
      </section>
      <section class="tile span-5">
        <div class="tile-head"><h3>${ic("flag")}Reports</h3><a class="btn btn-sm btn-ghost" href="#reports">See all</a></div>
        ${openReports().length ? `<div class="list">${openReports().slice(0, 3).map((r) => { const p = P(r.against); return `<div class="row-item"><button class="who-btn grow" data-player="${p.id}">${av(p.look)}<div><b>${esc(p.display)}</b><span class="sub">${esc(r.reason)}, ${ago(r.t)}</span></div></button><button class="btn btn-sm" data-player="${p.id}">Review</button></div>`; }).join("")}</div>` : empty("check-check", "All clear", "No open reports right now.")}
      </section>
      <section class="tile span-7">
        <div class="tile-head"><h3>${ic("activity")}Recent activity</h3><a class="btn btn-sm btn-ghost" href="#activity">See all</a></div>
        <div class="list">${D.audit.filter((a) => a.game === S.game).slice(0, 5).map((a) => `<div class="row-item">${av(D.staffBy(a.staff)?.look || ME.look)}<div class="grow"><b><span>${esc(a.staff)}</span> <span class="muted" style="font-weight:500">${esc(a.action.toLowerCase())}${a.target ? ` @${esc(a.target)}` : ""}</span></b><span class="sub">${esc(a.detail || a.server)}</span></div><span class="sub">${ago(a.t)}</span></div>`).join("")}</div>
      </section>
      <section class="tile span-5" id="home-staff">
        <div class="tile-head"><h3>${ic("users-round")}Staff online</h3><a class="btn btn-sm btn-ghost" href="#team">Team Connect</a></div>
        <div class="list">${staffOn.map((s) => { const sv = servers().find((x) => x.staff.includes(s.name)); return `<div class="row-item">${av(s.look)}<div class="grow"><b>${esc(s.name)}${s.me ? " (you)" : ""}</b><span class="sub">${sv ? `In ${esc(sv.name)}` : s.me ? "On the web panel" : "In another game"}</span></div><span class="pill ${s.me ? "pill-accent" : ""}">${esc(s.rank)}</span></div>`; }).join("")}</div>
      </section>
      <section class="tile span-7">
        <div class="tile-head"><h3>${ic("shield-alert")}Anti-exploit</h3><a class="btn btn-sm btn-ghost" href="#detections">Review</a></div>
        ${openDets().length ? `<div class="list">${openDets().slice(0, 3).map((d) => { const p = P(d.player); return `<div class="row-item"><button class="who-btn grow" data-player="${p.id}">${av(p.look)}<div><b>${esc(p.display)} <span class="pill pill-bad" style="margin-left:4px">${detTypes[d.type].label}</span></b><span class="sub">${esc(d.value)}, ${d.conf}% sure, ${ago(d.t)}</span></div></button>${p.server ? `<button class="btn btn-sm" data-run="spectate" data-pl="${p.id}">${ic("eye")}Watch</button>` : ""}</div>`; }).join("")}</div>` : empty("shield-check", "No flags", "Admin Hub is watching every server.")}
      </section>
      <section class="tile span-5">
        <div class="tile-head"><h3>${ic("messages-square")}Live chat</h3><a class="btn btn-sm btn-ghost" href="#chat">Open</a></div>
        <div class="chatlog">${F.feed.filter((m) => m.game === S.game).slice(-5).reverse().map((m) => `<div><time>${timeStr(m.t)}</time><span><b>${esc(nameOf(m))}</b> ${esc(m.text)}</span></div>`).join("")}</div>
      </section>
    </div>`;
  };

  views.servers = () => {
    const ss = servers();
    view.innerHTML = `${viewHead("Servers", `${totalOnline()} players across ${ss.length} live servers. Every dot is a player; select a server to manage it.`, `<button class="btn" data-run="announce">${ic("megaphone")}Message all servers</button>`)}
      <div class="server-grid">${ss.map((s) => {
        const count = s.players.length + s.staff.length;
        const rep = s.players.some((id) => reported(id) || detected(id));
        let dots = "";
        if (S.showDots) {
          s.staff.forEach(() => (dots += `<i class="dot staff"></i>`));
          s.players.forEach((id) => (dots += `<i class="dot ${reported(id) || detected(id) ? "flag" : "on"} ${P(id).fresh ? "new" : ""}"></i>`));
          for (let k = count; k < s.max; k++) dots += `<i class="dot"></i>`;
        }
        return `<button class="server ${rep ? "rep" : ""}" data-server="${s.id}" aria-label="${esc(s.name)}, ${count} of ${s.max} players${rep ? ", has a reported player" : ""}">
          <div class="server-top"><span class="server-name">${esc(s.name)}</span><span class="server-count">${count}<small>/${s.max}</small></span></div>
          ${S.showDots ? `<div class="dots" aria-hidden="true">${dots}</div>` : `<div style="height:6px;background:var(--tile-2);border-radius:9px;overflow:hidden"><div style="height:100%;width:${(count / s.max) * 100}%;background:var(--accent)"></div></div>`}
          <div class="server-meta"><span>Up ${mins(s.uptime)}</span><span>${s.locked ? "Locked" : count >= s.max ? "Full" : rep ? "Flagged" : s.staff.length ? "Staff here" : ""}</span></div>
        </button>`;
      }).join("")}</div>
      ${S.showDots ? `<div class="legend"><span><i style="background:#c9cdd6"></i>Player</span><span><i style="background:var(--bad)"></i>Reported</span><span><i style="background:var(--accent)"></i>Staff</span><span><i style="background:var(--tile-2)"></i>Empty slot</span></div>` : ""}`;
    Object.values(D.players).forEach((p) => (p.fresh = false));
  };

  const peopleState = { q: "", filter: "all", sort: "recent" };
  views.people = () => {
    view.innerHTML = `${viewHead("People", `Search everyone who has played ${esc(game().name)}, or look up any Roblox user to act before they join.`)}
      <div class="toolbar"><div class="search">${ic("search")}<input type="search" id="pq2" placeholder="Search by username, display name or user ID" autocomplete="off" value="${esc(peopleState.q)}" aria-label="Search people"></div>
        <label class="select-chip"><span class="sr-only">Sort</span>${ic("arrow-down-up")}<select id="psort"><option value="recent">Recently seen</option><option value="name">Name</option><option value="warns">Most warnings</option><option value="age">Newest accounts</option></select></label></div>
      <div class="chips" style="margin-bottom:14px">${[["all", "Everyone"], ["online", "Online"], ["reported", "Reported"], ["banned", "Banned"], ["warned", "Has warnings"], ["new", "New accounts"]].map(([k, l]) => `<button class="chip-btn" data-pf="${k}" aria-pressed="${peopleState.filter === k}">${l}</button>`).join("")}</div>
      <div class="table-wrap"><table><thead><tr><th>Player</th><th>Status</th><th class="hide-sm">Account age</th><th class="hide-sm">Record</th><th class="hide-sm">Last seen</th></tr></thead><tbody id="prows"></tbody></table></div>`;
    $("#psort").value = peopleState.sort;
    const draw = () => {
      const q = peopleState.q.toLowerCase();
      let list = gamePlayers().filter((p) => !q || p.user.toLowerCase().includes(q) || p.display.toLowerCase().includes(q) || String(p.userId).includes(q));
      const f = peopleState.filter;
      list = list.filter((p) => f === "all" || (f === "online" && p.server) || (f === "reported" && reported(p.id)) || (f === "banned" && p.banned) || (f === "warned" && warns(p)) || (f === "new" && p.accountAge < 30));
      const sorters = { recent: (a, b) => (!!b.server - !!a.server) || (b.lastSeen - a.lastSeen), name: (a, b) => a.user.localeCompare(b.user), warns: (a, b) => warns(b) + bansCount(b) - warns(a) - bansCount(a), age: (a, b) => a.accountAge - b.accountAge };
      list.sort(sorters[peopleState.sort]);
      const shown = list.slice(0, 60);
      $("#prows").innerHTML = shown.map((p) => `<tr><td><button class="who-btn" data-player="${p.id}">${av(p.look)}<div><b>${esc(p.display)}</b><span class="sub">@${esc(p.user)}</span></div></button></td>
        <td class="nowrap">${statusPill(p)} ${reported(p.id) ? `<span class="pill pill-bad">Reported</span>` : ""}</td>
        <td class="hide-sm nowrap">${ageStr(p.accountAge)}${p.accountAge < 30 ? ` <span class="pill pill-warn">New</span>` : ""}</td>
        <td class="hide-sm nowrap muted">${warns(p) || bansCount(p) ? `${warns(p)} warns, ${bansCount(p)} bans` : "Clean"}</td>
        <td class="hide-sm nowrap muted">${p.server ? "Now" : p.visits ? ago(p.lastSeen) : "Never"}</td></tr>`).join("")
        || `<tr><td colspan="5">${empty("user-search", `No one in ${esc(game().name)} matches "${esc(peopleState.q)}"`, "They may not have played yet. You can still look them up and ban them before they join.", /^[A-Za-z0-9_]{3,20}$/.test(peopleState.q) ? `<button class="btn btn-accent" id="lookup">${ic("user-search")}Look up @${esc(peopleState.q)} on Roblox</button>` : "")}</td></tr>`;
      if (list.length > 60) $("#prows").insertAdjacentHTML("beforeend", `<tr><td colspan="5" class="muted">Showing 60 of ${list.length}. Search to narrow it down.</td></tr>`);
      $("#lookup")?.addEventListener("click", () => { const p = lookupUser(peopleState.q); openPlayer(p.id); });
      paint();
    };
    $("#pq2").oninput = (e) => { peopleState.q = e.target.value.trim(); draw(); };
    $("#psort").onchange = (e) => { peopleState.sort = e.target.value; draw(); };
    $$("[data-pf]").forEach((b) => (b.onclick = () => { peopleState.filter = b.dataset.pf; $$("[data-pf]").forEach((x) => x.setAttribute("aria-pressed", x === b)); draw(); }));
    draw();
  };

  views.reports = () => {
    const all = D.reports.filter((r) => r.game === S.game);
    const open = all.filter((r) => r.status === "open");
    const done = all.filter((r) => r.status !== "open").slice(0, 10);
    view.innerHTML = `${viewHead("Reports", `Reports players send from inside ${esc(game().name)}. New ones arrive live.`)}
      <section class="tile" style="margin-bottom:16px">${open.length ? open.map((r) => {
        const p = P(r.against), from = P(r.from), s = serverById(r.server);
        return `<div class="report"><div class="report-top"><button class="who-btn" data-player="${p.id}">${av(p.look)}<div><b>${esc(p.display)} <span class="muted" style="font-weight:500">@${esc(p.user)}</span></b><span class="sub">Reported by @${esc(from.user)} in ${s ? esc(s.name) : "a closed server"}</span></div></button><span class="sub">${ago(r.t)}</span></div>
          <q>${esc(r.reason)}</q>
          <div class="chatlog" style="background:var(--tile);border-radius:12px;padding:6px">${p.chat.slice(-2).map((c) => `<div><time>${timeStr(c.t)}</time><span>${esc(c.text)}</span></div>`).join("")}</div>
          <div class="btn-row">${p.server ? `<button class="btn btn-sm" data-run="spectate" data-pl="${p.id}">${ic("eye")}Spectate</button><button class="btn btn-sm" data-run="warn" data-pl="${p.id}">${ic("triangle-alert")}Warn</button><button class="btn btn-sm" data-run="kick" data-pl="${p.id}">${ic("log-out")}Kick</button>` : ""}<button class="btn btn-sm btn-danger" data-pban="${p.id}">${ic("ban")}Ban</button><button class="btn btn-sm btn-ghost" data-dismiss="${r.id}">Dismiss</button></div></div>`;
      }).join("") : empty("check-check", "No open reports", "New reports from players show up here as they come in.")}</section>
      ${done.length ? `<h3 style="margin-bottom:10px">Recently handled</h3><div class="table-wrap"><table><thead><tr><th>Player</th><th>Reason</th><th>Outcome</th><th class="hide-sm">By</th></tr></thead><tbody>${done.map((r) => `<tr><td><button class="who-btn" data-player="${r.against}"><b>@${esc(P(r.against).user)}</b></button></td><td class="muted">${esc(r.reason)}</td><td><span class="pill ${r.status === "Dismissed" ? "" : "pill-accent"}">${esc(r.status)}</span></td><td class="hide-sm muted">${esc(r.by || "")}</td></tr>`).join("")}</tbody></table></div>` : ""}`;
    $$("[data-dismiss]").forEach((b) => (b.onclick = () => { const r = D.reports.find((x) => x.id === +b.dataset.dismiss); r.status = "Dismissed"; r.by = ME.name; log("Dismiss report", P(r.against).user, r.reason, serverById(r.server)?.name); toast("Report dismissed", "Saved in Activities."); refresh(); }));
  };

  const cmdState = { q: "" };
  views.commands = () => {
    const list = allCommands().filter((c) => cmdOn(c) && match(c, cmdState.q));
    const groups = [...D.categories, { id: "Custom", icon: "sparkles" }];
    view.innerHTML = `${viewHead("Commands", `Every command as a button. Star the ones you use most to pin them on Home. Press Ctrl K anywhere to run one by typing.`, `<button class="btn btn-accent" id="newcmd">${ic("plus")}Custom command</button>`)}
      <div class="toolbar"><div class="search">${ic("search")}<input type="search" id="cq" placeholder="Search commands" value="${esc(cmdState.q)}" autocomplete="off" aria-label="Search commands"></div></div>
      <div id="cgroups">${groups.map((g) => {
        const cs = list.filter((c) => (g.id === "Custom" ? c.custom : !c.custom && c.cat === g.id));
        return cs.length ? `<section class="cmd-group"><h3>${ic(g.icon)}${g.id}</h3><div class="cmd-grid">${cmdButtons(cs)}</div></section>` : "";
      }).join("") || empty("search-x", `No commands match "${esc(cmdState.q)}"`, "Try another word, or create a custom command.")}</div>`;
    $("#cq").oninput = (e) => { cmdState.q = e.target.value; const pos = e.target.selectionStart; render(); const i = $("#cq"); i.focus(); i.setSelectionRange(pos, pos); };
    $("#newcmd").onclick = () => openBuilder();
  };

  const banState = { tab: "active", q: "", sel: new Set() };
  views.bans = () => {
    const banned = activeBans();
    const hist = gamePlayers().flatMap((p) => p.history.filter((h) => h.kind === "ban" || h.kind === "unban").map((h) => ({ ...h, p }))).sort((a, b) => b.t - a.t);
    const q = banState.q.toLowerCase();
    view.innerHTML = `${viewHead("Bans", "Powered by Roblox's Ban API: bans follow the account into every server, and can include alt accounts.", `<button class="btn btn-accent" id="banuser">${ic("user-x")}Ban a user</button>`)}
      <div class="toolbar"><div class="seg" role="group"><button data-btab="active" aria-pressed="${banState.tab === "active"}">Active (${banned.length})</button><button data-btab="history" aria-pressed="${banState.tab === "history"}">History</button></div>
        <div class="search">${ic("search")}<input type="search" id="bq" placeholder="Search banned players" value="${esc(banState.q)}" autocomplete="off" aria-label="Search bans"></div>
        ${banState.tab === "active" ? `<button class="btn" id="bulk" ${banState.sel.size ? "" : "disabled"}>${ic("rotate-ccw")}Revoke selected (${banState.sel.size})</button>` : ""}</div>
      ${banState.tab === "active" ? `<div class="table-wrap"><table><thead><tr><th style="width:36px"><input type="checkbox" id="ball" aria-label="Select all"></th><th>Player</th><th>Length</th><th class="hide-sm">Reason</th><th class="hide-sm">Moderator</th><th class="hide-sm">Alts</th><th class="right"></th></tr></thead><tbody>
        ${banned.filter((p) => !q || p.user.toLowerCase().includes(q)).map((p) => `<tr><td><input type="checkbox" data-bsel="${p.id}" ${banState.sel.has(p.id) ? "checked" : ""} aria-label="Select ${esc(p.user)}"></td>
          <td><button class="who-btn" data-player="${p.id}">${av(p.look)}<div><b>${esc(p.display)}</b><span class="sub">@${esc(p.user)}</span></div></button></td>
          <td class="nowrap"><span class="pill ${p.banned.until ? "pill-warn" : "pill-bad"}">${esc(left(p.banned.until))}</span></td>
          <td class="hide-sm">${esc(p.banned.reason)}</td><td class="hide-sm muted nowrap">@${esc(p.banned.by)}</td><td class="hide-sm muted">${p.banned.alts ? "Yes" : "No"}</td>
          <td class="right"><button class="btn btn-sm" data-unban="${p.id}">Revoke</button></td></tr>`).join("") || `<tr><td colspan="7">${empty("shield-check", "No active bans", "Banned players show up here.")}</td></tr>`}
      </tbody></table></div><p class="faint" style="font-size:12.5px;margin-top:10px">Select up to 50 bans to revoke at once.</p>`
      : `<div class="table-wrap"><table><thead><tr><th>When</th><th>Player</th><th>Event</th><th class="hide-sm">Reason</th><th class="hide-sm">By</th></tr></thead><tbody>
        ${hist.filter((h) => !q || h.p.user.toLowerCase().includes(q)).slice(0, 80).map((h) => `<tr><td class="muted nowrap">${ago(h.t)}</td><td><button class="who-btn" data-player="${h.p.id}"><b>@${esc(h.p.user)}</b></button></td><td><span class="pill ${h.kind === "ban" ? "pill-bad" : "pill-good"}">${esc(h.title)}</span></td><td class="hide-sm">${esc(h.reason)}</td><td class="hide-sm muted">@${esc(h.by)}</td></tr>`).join("")}
      </tbody></table></div>`}`;
    $$("[data-btab]").forEach((b) => (b.onclick = () => { banState.tab = b.dataset.btab; render(); }));
    $("#bq").oninput = (e) => { banState.q = e.target.value; const pos = e.target.selectionStart; render(); const i = $("#bq"); i.focus(); i.setSelectionRange(pos, pos); };
    $$("[data-bsel]").forEach((c) => (c.onchange = () => { const id = +c.dataset.bsel; if (c.checked) { if (banState.sel.size >= 50) { c.checked = false; return toast("50 at a time", "Roblox's Ban API handles up to 50 players per request.", "info"); } banState.sel.add(id); } else banState.sel.delete(id); render(); }));
    $("#ball")?.addEventListener("change", (e) => { banned.slice(0, 50).forEach((p) => (e.target.checked ? banState.sel.add(p.id) : banState.sel.delete(p.id))); render(); });
    $("#bulk")?.addEventListener("click", () => confirmBox(`Revoke ${banState.sel.size} bans?`, "These players can join again straight away.", "Revoke bans", () => { const n = banState.sel.size; banState.sel.forEach((id) => unban(P(id))); banState.sel.clear(); toast(`Revoked ${n} bans`, "Sent as one Ban API request."); refresh(); }));
    $$("[data-unban]").forEach((b) => (b.onclick = () => { const p = P(+b.dataset.unban); unban(p); banState.sel.delete(p.id); toast(`Revoked @${p.user}'s ban`, "They can join again."); refresh(); }));
    $("#banuser").onclick = () => openModal({
      html: () => `${head("Ban a user", "Works even if they've never joined")}<form class="modal-body" id="buf"><div class="field"><label for="bun">Roblox username</label><input class="input" id="bun" placeholder="TurboDuck12" autocomplete="off" autofocus></div><div class="modal-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn btn-accent">Continue</button></div></form>`,
      mount: (m) => { $("#buf", m).onsubmit = (e) => { e.preventDefault(); const v = $("#bun", m).value.trim(); if (!/^[A-Za-z0-9_]{3,20}$/.test(v)) return toast("Enter a valid username", "3 to 20 letters, numbers or underscores.", "pencil"); const p = lookupUser(v); openPlayer(p.id, p.banned ? "main" : "ban"); }; },
    });
  };

  const annState = { type: "Banner" };
  views.announce = () => {
    const mine = announcements.filter((a) => a.game === S.game);
    view.innerHTML = `${viewHead("Announcements", `Push a message across ${esc(game().name)}: a banner for everyone, a small notification, or a countdown.`)}
      <div class="bento">
        <form class="tile span-7" id="annf">
          <div class="seg" role="group">${["Banner", "Notification", "Countdown"].map((t) => `<button type="button" data-atype="${t}" aria-pressed="${annState.type === t}">${t}</button>`).join("")}</div>
          <div class="field"><label for="annt">${annState.type === "Countdown" ? "Label" : "Message"}</label>${annState.type === "Countdown" ? `<input class="input" id="annt" maxlength="60" placeholder="Rooftop race starts in" autocomplete="off">` : `<textarea class="input" id="annt" maxlength="200" placeholder="Double coins weekend starts now!"></textarea><small><span id="annc">0</span>/200</small>`}</div>
          ${annState.type === "Countdown" ? `<div class="field"><label for="anns">Seconds</label><div class="range-row"><input type="range" id="anns" min="3" max="120" value="30"><output>30s</output></div></div>` : ""}
          <div class="two"><div class="field"><label for="anntg">Send to</label><select class="input" id="anntg"><option value="all">All servers (${servers().length})</option>${servers().map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join("")}</select></div>
          <div class="field"><label for="annw">When</label><select class="input" id="annw"><option value="now">Now</option><option value="15">In 15 minutes</option><option value="60">In 1 hour</option><option value="tomorrow">Tomorrow at this time</option></select></div></div>
          <div class="preview-card"><span class="muted" style="font-size:12.5px;width:100%">Preview</span><span class="qi">${ic(annState.type === "Countdown" ? "hourglass" : annState.type === "Banner" ? "megaphone" : "bell")}</span><b id="annp">${annState.type === "Countdown" ? "Rooftop race starts in 30" : "Your message appears here"}</b></div>
          <div><button class="btn btn-accent" type="submit">${ic("send")}Send ${annState.type.toLowerCase()}</button></div>
        </form>
        <section class="tile span-5"><div class="tile-head"><h3>${ic("history")}Sent and scheduled</h3></div>
          ${mine.length ? `<div class="list">${mine.map((a) => `<div class="row-item"><span class="qi">${ic(a.type === "Countdown" ? "hourglass" : a.type === "Banner" ? "megaphone" : "bell")}</span><div class="grow"><b style="white-space:normal">${esc(a.text)}</b><span class="sub">${esc(a.type)} to ${esc(a.target)}</span></div><span class="pill ${a.when ? "pill-warn" : "pill-good"}">${a.when ? esc(a.when) : `Sent ${timeStr(a.t)}`}</span></div>`).join("")}</div>` : `<p class="muted">Nothing sent yet. Your announcements show up here.</p>`}
        </section>
      </div>`;
    const t = $("#annt"), pv = $("#annp"), sec = $("#anns");
    const upd = () => { $("#annc") && ($("#annc").textContent = t.value.length); pv.textContent = (t.value || (annState.type === "Countdown" ? "Rooftop race starts in" : "Your message appears here")) + (sec ? ` ${sec.value}` : ""); if (sec) sec.nextElementSibling.textContent = sec.value + "s"; };
    t.oninput = upd; if (sec) sec.oninput = upd;
    $$("[data-atype]").forEach((b) => (b.onclick = () => { annState.type = b.dataset.atype; render(); }));
    $("#annf").onsubmit = (e) => {
      e.preventDefault();
      const text = t.value.trim();
      if (!text) { t.focus(); return toast(`Write a ${annState.type === "Countdown" ? "label" : "message"} first`, "", "pencil"); }
      const tg = $("#anntg").value, target = tg === "all" ? "all servers" : serverById(tg).name;
      const w = $("#annw").value, when = w === "now" ? null : w === "tomorrow" ? "Tomorrow" : `In ${w} min`;
      const full = annState.type === "Countdown" ? `${text} ${sec.value}s` : text;
      announcements.unshift({ type: annState.type, text: full, target, t: now(), when, game: S.game });
      log(annState.type === "Countdown" ? "Countdown" : "Announce", "", full, target);
      toast(when ? `${annState.type} scheduled (${when.toLowerCase()})` : `${annState.type} sent to ${target}`, viaLine(), "megaphone");
      render();
    };
  };

  const actState = { who: "", type: "", q: "" };
  views.activity = () => {
    const list = D.audit.filter((a) => a.game === S.game);
    const who = [...new Set(list.map((a) => a.staff))], types = [...new Set(list.map((a) => a.action))];
    view.innerHTML = `${viewHead("Activities", "Every action by every staff member, from the web panel and in game. Staff can't edit or clear it.")}
      <div class="toolbar"><div class="search">${ic("search")}<input type="search" id="aq" placeholder="Search player or details" value="${esc(actState.q)}" autocomplete="off" aria-label="Search activities"></div>
        <label class="select-chip">${ic("user-round")}<span class="sr-only">Staff</span><select id="aw"><option value="">All staff</option>${who.map((w) => `<option ${w === actState.who ? "selected" : ""}>${esc(w)}</option>`).join("")}</select></label>
        <label class="select-chip">${ic("filter")}<span class="sr-only">Action</span><select id="at"><option value="">All actions</option>${types.map((w) => `<option ${w === actState.type ? "selected" : ""}>${esc(w)}</option>`).join("")}</select></label></div>
      <div class="table-wrap"><table><thead><tr><th>When</th><th>Staff</th><th>Action</th><th>Player</th><th class="hide-sm">Details</th><th class="hide-sm">Server</th><th class="hide-sm">Through</th></tr></thead><tbody id="arows"></tbody></table></div>`;
    const draw = () => {
      const q = actState.q.toLowerCase();
      $("#arows").innerHTML = list.filter((a) => (!actState.who || a.staff === actState.who) && (!actState.type || a.action === actState.type) && (!q || (a.target + a.detail).toLowerCase().includes(q))).map((a) => `<tr><td class="muted nowrap" title="${new Date(a.t).toLocaleString()}">${ago(a.t)}</td><td class="nowrap">${esc(a.staff)}</td><td><span class="pill ${/Ban|Shutdown/.test(a.action) ? "pill-bad" : /Kick|Warn/.test(a.action) ? "pill-warn" : ""}">${esc(a.action)}</span></td><td>${a.target ? `@${esc(a.target)}` : "<span class='faint'>None</span>"}</td><td class="hide-sm">${esc(a.detail)}</td><td class="hide-sm muted nowrap">${esc(a.server)}</td><td class="hide-sm muted">${esc(a.via)}</td></tr>`).join("") || `<tr><td colspan="7">${empty("search-x", "No matching activity", "Clear a filter to see more.")}</td></tr>`;
      paint();
    };
    $("#aq").oninput = (e) => { actState.q = e.target.value; draw(); };
    $("#aw").onchange = (e) => { actState.who = e.target.value; draw(); };
    $("#at").onchange = (e) => { actState.type = e.target.value; draw(); };
    draw();
  };

  views.team = () => {
    view.innerHTML = `${viewHead("Team Connect", "Talk to staff in every server and on the web panel at once. Share a player so everyone can act on them.")}
      <div class="chat"><div class="chat-msgs" id="msgs"></div>
      <form class="chat-input" id="chatf"><button type="button" class="icon-btn" id="sharep" aria-label="Share a player">${ic("user-plus")}</button><input class="input" id="chatt" placeholder="Message here..." autocomplete="off" aria-label="Message"><button class="btn btn-accent" type="submit" aria-label="Send">${ic("send")}</button></form></div>`;
    chatSeen = 0; drawChat();
    $("#chatf").onsubmit = (e) => { e.preventDefault(); const v = $("#chatt").value.trim(); if (!v) return; $("#chatt").value = ""; postChat(ME.name, v); };
    $("#sharep").onclick = () => openModal({
      html: () => `${head("Share a player", "Pick someone online")}<div class="modal-body"><div class="search">${ic("search")}<input id="spq" placeholder="Search players" autocomplete="off" autofocus></div><div class="list" id="spl"></div></div>`,
      mount: (m) => { const draw = () => { const q = $("#spq", m).value.toLowerCase(); $("#spl", m).innerHTML = online().filter((p) => !q || p.user.toLowerCase().includes(q)).sort((a, b) => reported(b.id) - reported(a.id)).slice(0, 8).map((p) => `<button class="aitem" data-share="${p.id}">${av(p.look)}<span>${esc(p.display)} <span class="muted">@${esc(p.user)}</span></span>${reported(p.id) ? `<span class="pill pill-bad" style="margin-left:auto">Reported</span>` : ""}</button>`).join(""); $$("[data-share]", m).forEach((b) => (b.onclick = () => { closeModal(); postChat(ME.name, "", +b.dataset.share); })); }; $("#spq", m).oninput = draw; draw(); },
    });
  };
  let chatSeen = 0;
  function drawChat() {
    const box = $("#msgs");
    if (!box) return;
    const seen = chatSeen; chatSeen = D.chat.length;
    box.innerHTML = D.chat.map((c, i) => { const s = D.staffBy(c.by); const p = c.card && P(c.card); return `<div class="msg ${seen && i >= seen ? "msg-new" : ""}">${av(s.look)}<div style="min-width:0"><div class="msg-top"><b>${esc(c.by)}</b><span class="pill ${s.me ? "pill-accent" : ""}">${esc(s.rank)}</span><span>${timeStr(c.t)}</span></div>${c.text ? `<div class="msg-text">${esc(c.text)}</div>` : ""}${p ? `<button class="msg-card" data-player="${p.id}">${av(p.look)}<span><b>${esc(p.display)}</b> <span class="muted">@${esc(p.user)}</span><br><span class="sub">${p.banned ? "Banned" : p.server ? `In ${esc(serverById(p.server)?.name)}` : "Offline"}${reported(p.id) ? ", reported" : ""}</span></span></button>` : ""}</div></div>`; }).join("");
    box.scrollTop = box.scrollHeight;
  }

  views.customize = () => {
    const swatches = ["#6c47ff", "#ff3d5e", "#ff8a00", "#ffb800", "#12b886", "#00a3ff", "#e64bd1", "#161827"];
    const ranksDesc = D.ranks.slice().reverse();
    const fromHub = S.edition !== "bridge";
    view.innerHTML = `${viewHead("Customize", "Make the panel yours. Changes save in this browser and apply instantly.")}
      <div class="bento">
        <section class="tile span-6"><div class="tile-head"><h3>${ic("palette")}Appearance</h3></div>
          <div class="field"><span class="lbl">Accent color</span><div class="swatches">${swatches.map((c) => `<button class="swatch" style="background:${c}" data-acc="${c}" aria-label="Accent ${c}" aria-pressed="${S.accent.toLowerCase() === c}"></button>`).join("")}<input type="color" class="swatch-custom" id="accc" value="${S.accent}" aria-label="Custom accent color"></div></div>
          <div class="field"><span class="lbl">Theme</span><div class="seg" role="group"><button data-theme-set="light" aria-pressed="${S.theme === "light"}">${ic("sun")}Light</button><button data-theme-set="dark" aria-pressed="${S.theme === "dark"}">${ic("moon")}Dark</button></div></div>
          <div class="field"><span class="lbl">Density</span><div class="seg" role="group"><button data-dens="comfortable" aria-pressed="${S.density === "comfortable"}">Comfortable</button><button data-dens="compact" aria-pressed="${S.density === "compact"}">Compact</button></div></div>
          <div class="field"><label for="pname">Panel name</label><input class="input" id="pname" value="${esc(S.panelName)}" maxlength="28" autocomplete="off"><small>Shown in the sidebar, for example your game or group name.</small></div>
          <div class="preview-card"><span class="muted" style="font-size:12.5px;width:100%">Preview</span><button class="btn btn-accent btn-sm">${ic("ban")}Ban</button><span class="pill pill-accent">Head Admin</span><label class="switch"><input type="checkbox" checked aria-label="Preview switch"><span></span></label><span class="qi">${ic("zap")}</span></div>
        </section>
        <section class="tile span-6"><div class="tile-head"><h3>${ic("sliders-horizontal")}Panel</h3></div>
          <div class="set-row"><div><b>Pop up new reports</b><span class="sub muted">Show a notification when a player reports someone.</span></div><label class="switch"><input type="checkbox" id="optrep" ${S.notifyReports ? "checked" : ""}><span></span></label></div>
          <div class="set-row"><div><b>Player dots on servers</b><span class="sub muted">Turn off for a simple fill bar.</span></div><label class="switch"><input type="checkbox" id="optdots" ${S.showDots ? "checked" : ""}><span></span></label></div>
          <div class="set-row"><div><b>Replay onboarding</b><span class="sub muted">Walk through setup again.</span></div><button class="btn btn-sm" id="replay">${ic("play")}Replay</button></div>
          <div class="set-row"><div><b>Reset demo</b><span class="sub muted">Clear your customizations in this browser.</span></div><button class="btn btn-sm btn-danger" id="reset">${ic("rotate-ccw")}Reset</button></div>
        </section>
        <section class="tile span-12"><div class="tile-head"><h3>${ic("key-round")}Roles and permissions</h3>${fromHub ? `<span class="pill pill-accent">${ic("refresh-cw")}Synced with in-game roles</span>` : ""}</div>
          <div class="table-wrap" style="border:0;background:transparent"><table class="perm-table"><thead><tr><th>Permission</th>${ranksDesc.map((r) => `<th>${esc(r)}</th>`).join("")}</tr></thead><tbody>
            ${D.permissions.map((pm) => `<tr><td>${esc(pm.label)}</td>${ranksDesc.map((r) => `<td><input type="checkbox" data-perm="${pm.id}" data-rank="${esc(r)}" ${(S.perms[r] || []).includes(pm.id) ? "checked" : ""} ${r === "Owner" || !hasPerm("staff") ? "disabled" : ""} aria-label="${esc(r)}: ${esc(pm.label)}"></td>`).join("")}</tr>`).join("")}
          </tbody></table></div>
          <p class="faint" style="font-size:12.5px">${fromHub ? `Changes here update the roles in your game too, so in-game and web permissions always match.` : "The Bridge also asks your own panel for each staff member's rank before running anything."}</p>
        </section>
        <section class="tile span-7"><div class="tile-head"><h3>${ic("terminal")}Commands</h3><span class="muted" style="font-size:12.5px">Who can use each one</span></div>
          <div class="table-wrap" style="border:0;background:transparent;max-height:420px;overflow-y:auto"><table><thead><tr><th>Command</th><th>Minimum role</th><th class="right">On</th></tr></thead><tbody>
            ${allCommands().map((c) => `<tr><td><span style="display:inline-flex;gap:10px;align-items:center">${ic(c.icon)}<b>${esc(c.name)}</b>${c.custom ? `<span class="pill pill-accent">Custom</span>` : ""}</span></td><td><select class="input" style="padding:6px 8px;width:auto" data-crank="${c.id}" aria-label="Minimum role for ${esc(c.name)}">${D.ranks.map((r) => `<option ${r === cmdRank(c) ? "selected" : ""}>${r}</option>`).join("")}</select></td><td class="right"><label class="switch"><input type="checkbox" data-con="${c.id}" ${cmdOn(c) ? "checked" : ""} aria-label="${esc(c.name)} on"><span></span></label></td></tr>`).join("")}
          </tbody></table></div>
        </section>
        <section class="tile span-5"><div class="tile-head"><h3>${ic("sparkles")}Custom commands</h3><button class="btn btn-sm btn-accent" id="newcmd2">${ic("plus")}New</button></div>
          <p class="muted">Build your own command buttons with Player, Slider, Text and Choice parameters, that also work as chat commands in game.</p>
          <div class="list">${allCommands().filter((c) => c.custom).map((c) => `<div class="row-item"><span class="qi">${ic(c.icon)}</span><div class="grow"><b>${esc(c.name)}</b><span class="sub">${c.params.map((x) => x.type).join(", ") || "No parameters"}, runs "${esc(c.runs || c.id)}"</span></div>${S.custom.includes(c) ? `<button class="icon-btn" data-delcmd="${c.id}" aria-label="Delete ${esc(c.name)}">${ic("trash-2")}</button>` : ""}</div>`).join("")}</div>
        </section>
      </div>`;
    const setAccent = (c) => { S.accent = c; save(); applyLook(); $$("[data-acc]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.acc === c.toLowerCase())); };
    $$("[data-acc]").forEach((b) => (b.onclick = () => { setAccent(b.dataset.acc); $("#accc").value = b.dataset.acc; }));
    $("#accc").oninput = (e) => setAccent(e.target.value);
    $$("[data-theme-set]").forEach((b) => (b.onclick = () => { S.theme = b.dataset.themeSet; save(); applyLook(); syncThemeBtn(); render(); }));
    $$("[data-dens]").forEach((b) => (b.onclick = () => { S.density = b.dataset.dens; save(); applyLook(); render(); }));
    $("#pname").oninput = (e) => { S.panelName = e.target.value; save(); applyLook(); };
    $("#optrep").onchange = (e) => { S.notifyReports = e.target.checked; save(); };
    $("#optdots").onchange = (e) => { S.showDots = e.target.checked; save(); };
    $("#replay").onclick = () => startOnboarding();
    $("#reset").onclick = () => confirmBox("Reset the demo?", "Your accent, roles, quick commands and custom commands go back to the defaults.", "Reset", () => { try { localStorage.removeItem("adminhub1"); } catch { /* ignore */ } location.hash = ""; location.reload(); });
    $$("[data-perm]").forEach((c) => (c.onchange = () => { const list = S.perms[c.dataset.rank]; const i = list.indexOf(c.dataset.perm); if (c.checked && i < 0) list.push(c.dataset.perm); if (!c.checked && i >= 0) list.splice(i, 1); save(); log("Role change", "", `${c.dataset.rank}: ${c.checked ? "can" : "can't"} ${D.permissions.find((p) => p.id === c.dataset.perm).label.toLowerCase()}`, ""); toast(`${c.dataset.rank} updated`, S.edition === "bridge" ? "Saved for this game." : `Synced to ${editions[S.edition]} roles.`, "key-round"); }));
    $$("[data-crank]").forEach((s) => (s.onchange = () => { S.overrides[s.dataset.crank] = { ...S.overrides[s.dataset.crank], rank: s.value }; save(); toast(`${cmdById(s.dataset.crank).name} now needs ${s.value}`, "", "shield"); }));
    $$("[data-con]").forEach((s) => (s.onchange = () => { S.overrides[s.dataset.con] = { ...S.overrides[s.dataset.con], enabled: s.checked }; save(); }));
    $$("[data-delcmd]").forEach((b) => (b.onclick = () => { S.custom = S.custom.filter((c) => c.id !== b.dataset.delcmd); S.favorites = S.favorites.filter((f) => f !== b.dataset.delcmd); save(); render(); toast("Custom command deleted", "", "trash-2"); }));
    $("#newcmd2").onclick = () => openBuilder();
  };

  function openBuilder() {
    const icons = ["sparkles", "coins", "gift", "rocket", "flame", "trophy", "music", "camera", "car", "fish", "package", "wand-sparkles", "party-popper", "crown", "bomb", "heart"];
    const st = { name: "", desc: "", icon: "sparkles", rank: "Admin", runs: "", params: [{ type: "player", label: "Players" }] };
    openModal({
      html: () => `${head("New custom command", "It shows up as a button on Commands and in Ctrl K")}<form class="modal-body" id="bf">
        <div class="two"><div class="field"><label for="bn">Name</label><input class="input" id="bn" value="${esc(st.name)}" placeholder="Give pet" autocomplete="off" autofocus></div>
        <div class="field"><label for="br">Runs</label><input class="input" id="br" value="${esc(st.runs)}" placeholder="${S.edition === "bridge" ? "givePet (adapter action)" : "GivePet (in-game command)"}" autocomplete="off"></div></div>
        <div class="field"><label for="bd">Description</label><input class="input" id="bd" value="${esc(st.desc)}" placeholder="Give a pet to players" autocomplete="off"></div>
        <div class="field"><span class="lbl">Icon</span><div class="icon-grid">${icons.map((i) => `<button type="button" data-bi="${i}" aria-pressed="${st.icon === i}" aria-label="${i}">${ic(i)}</button>`).join("")}</div></div>
        <div class="field"><span class="lbl">Parameters</span>
          <div class="list" style="gap:6px">${st.params.map((p, i) => `<div class="param-row"><span class="pill pill-accent">${p.type}</span><input class="input grow" data-plabel="${i}" value="${esc(p.label)}" style="padding:6px 10px" aria-label="Parameter label">${p.type === "slider" ? `<input class="input" data-pmax="${i}" value="${p.max}" style="width:80px;padding:6px 10px" aria-label="Max">` : ""}<button type="button" class="icon-btn" data-prm-del="${i}" aria-label="Remove parameter">${ic("x")}</button></div>`).join("") || `<span class="muted" style="font-size:13px">No parameters</span>`}</div>
          <div class="btn-row">${[["player", "Player"], ["slider", "Slider"], ["text", "Text"], ["choice", "Choice"]].map(([t, l]) => `<button type="button" class="btn btn-sm" data-addp="${t}">${ic("plus")}${l}</button>`).join("")}</div></div>
        <div class="field"><label for="brk">Minimum role</label><select class="input" id="brk">${D.ranks.map((r) => `<option ${r === st.rank ? "selected" : ""}>${r}</option>`).join("")}</select></div>
        <div class="modal-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn btn-accent" type="submit">${ic("check")}Create command</button></div></form>`,
      mount: (m) => {
        const cap = () => { st.name = $("#bn", m).value; st.runs = $("#br", m).value; st.desc = $("#bd", m).value; st.rank = $("#brk", m).value; $$("[data-plabel]", m).forEach((x) => (st.params[x.dataset.plabel].label = x.value)); $$("[data-pmax]", m).forEach((x) => (st.params[x.dataset.pmax].max = +x.value || 100)); };
        $$("[data-bi]", m).forEach((b) => (b.onclick = () => { st.icon = b.dataset.bi; $$("[data-bi]", m).forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
        $$("[data-addp]", m).forEach((b) => (b.onclick = () => { cap(); const t = b.dataset.addp; st.params.push(t === "player" ? { type: "player", label: "Players" } : t === "slider" ? { type: "slider", label: "Amount", min: 0, max: 100, step: 1, value: 10 } : t === "text" ? { type: "text", label: "Message", placeholder: "" } : { type: "choice", label: "Option", options: ["Small", "Medium", "Large"], value: "Small" }); drawModal(); }));
        $$("[data-prm-del]", m).forEach((b) => (b.onclick = () => { cap(); st.params.splice(+b.dataset.prmDel, 1); drawModal(); }));
        $("#bf", m).onsubmit = (e) => {
          e.preventDefault(); cap();
          if (!st.name.trim()) { toast("Give the command a name", "", "pencil"); return $("#bn", m).focus(); }
          const id = "c_" + st.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_") + "_" + Date.now().toString(36).slice(-4);
          const c = { id, name: st.name.trim(), desc: st.desc.trim() || "Custom command", icon: st.icon, cat: "Custom", rank: st.rank, custom: true, runs: st.runs.trim() || st.name.trim().replace(/\s+/g, ""), params: st.params };
          S.custom.push(c); S.favorites.push(id); save();
          log("Create command", "", c.name, "");
          closeModal(); toast(`Created "${c.name}"`, "Pinned to your quick commands on Home.", "sparkles");
          render();
        };
      },
    }, { cls: "modal-lg" });
  }

  views.connection = () => {
    const e = S.edition, hub = e !== "bridge";
    view.innerHTML = `${viewHead("Game connection", `How ${esc(game().name)} talks to Admin Hub. Switch the plug menu at the top to compare the Admin Hub module and the Bridge.`)}
      <div class="bento">
        <section class="tile span-12"><div class="stat-row">
          <div class="stat"><small>Status</small><b style="font-size:18px;display:flex;align-items:center;gap:8px"><span class="live-dot"></span>Connected</b></div>
          <div class="stat"><small>Servers reporting</small><b>${servers().length}/${servers().length}</b></div>
          <div class="stat"><small>Command delivery</small><b style="font-size:18px">Under 1 second</b></div>
          <div class="stat"><small>Through</small><b style="font-size:18px">${esc(edLong[e])}</b></div>
        </div></section>
        <section class="tile span-6"><div class="tile-head"><h3>${ic("list-checks")}${hub ? "Setup with the Admin Hub module" : "Setup with the Bridge"}</h3></div>
          <ol class="steps">${hub ? `
            <li><div><b>Get the Admin Hub module</b><br><span class="muted">Add it from the Creator Store and drop it into ServerScriptService.</span></div></li>
            <li><div><b>Paste your game key</b><br><span class="muted">Open its Settings script and paste the key below. Pick your group to set roles automatically.</span></div></li>
            <li><div><b>Publish the game</b><br><span class="muted">New servers connect on their own. Commands work in chat with ; and here on the web.</span></div></li>` : `
            <li><div><b>Insert the Bridge module</b><br><span class="muted">Drop it into ServerScriptService. It works like a plugin and doesn't change your game.</span></div></li>
            <li><div><b>Fill in the adapter</b><br><span class="muted">Tell the Bridge which function in your own panel handles each command, like the example.</span></div></li>
            <li><div><b>Paste your game key and publish</b><br><span class="muted">New servers connect on their own. Commands you don't map stay hidden on the website.</span></div></li>`}</ol>
          <div class="field"><span class="lbl">Game key</span><div class="btn-row" style="flex-wrap:nowrap"><input class="input" id="gkey" value="ah_live_••••••••••••7Q2a" readonly aria-label="Game key"><button class="btn" id="copyk">${ic("copy")}Copy</button><button class="btn" id="regen">${ic("refresh-cw")}New key</button></div><small>Keep this secret. Anyone with it can send commands to your servers.</small></div>
        </section>
        <section class="tile span-6"><div class="tile-head"><h3>${ic("code-xml")}${hub ? "Admin Hub settings" : "Adapter for your own panel"}</h3></div>
          ${hub ? `<pre><span class="c">-- ServerScriptService > AdminHub > Settings</span>
<span class="k">return</span> {
  GameKey = <span class="s">"ah_live_••••••••"</span>,
  ChatPrefix = <span class="s">";"</span>,
  GroupId = <span class="s">1234567</span>,
  RolesFromGroupRanks = <span class="k">true</span>,
}</pre><p class="muted">The module gives your game in-game commands like ;kick and ;speed, and connects every server to the web panel. Custom commands you make here also work in chat.</p>`
          : `<pre><span class="c">-- Adapter for your own admin panel</span>
<span class="k">local</span> Bridge = require(script.Parent.AdminHubBridge)
<span class="k">local</span> MyPanel = require(script.Parent.MyAdmin)

Bridge.setup({
  gameKey = <span class="s">"ah_live_••••••••"</span>,
  getRank = <span class="k">function</span>(userId)
    <span class="k">return</span> MyPanel.getRank(userId)
  <span class="k">end</span>,
  commands = {
    kick = <span class="k">function</span>(player, reason)
      MyPanel.kick(player, reason)
    <span class="k">end</span>,
    speed = <span class="k">function</span>(player, value)
      MyPanel.setSpeed(player, value)
    <span class="k">end</span>,
  },
})</pre><p class="muted">The Bridge checks each staff member's rank in your game before running anything.</p>`}
        </section>
      </div>`;
    $("#copyk").onclick = async () => { try { await navigator.clipboard.writeText("ah_live_demo_key_7Q2a"); toast("Game key copied", "This is a demo key and won't connect anything.", "copy"); } catch { toast("Couldn't copy here", "Select the key and copy it yourself.", "info"); } };
    $("#regen").onclick = () => confirmBox("Make a new game key?", "The old key stops working straight away. You'll need to paste the new one into your game and publish again.", "Make new key", () => { log("New game key", "", "", ""); toast("New game key made", "Paste it into your game and publish.", "key-round"); });
  };

  views.more = () => {
    view.innerHTML = `${viewHead("More", "")}<section class="tile"><div class="more-list">${nav.filter((n) => !n.sep && !tabs.some((t) => t.id === n.id)).map((n) => `<a href="#${n.id}">${ic(n.icon)}${n.label}${n.count && n.count() ? `<span class="count">${n.count()}</span>` : ""}<i data-lucide="chevron-right" class="chev"></i></a>`).join("")}</div></section>`;
  };

  // =====================================================================
  // Live map + spectate, anti-exploit, live chat,
  // analytics and Discord. All simulated from the sample data.
  // =====================================================================
  const F = { dets: [], feed: [], discord: [], did: 1, mid: 1 };
  S.det = Object.assign({ speed: { on: true, limit: 32 }, fly: { on: true, limit: 3 }, teleport: { on: true, limit: 150 }, noclip: { on: true }, autoKick: false, autoKickConf: 95, notify: true }, S.det || {});
  S.discord = Object.assign({ connected: false, server: "Parcel Dash Staff", channel: "#mod-alerts", events: { reports: true, bans: true, exploits: true, shutdowns: false }, commands: true }, S.discord || {});
  const detected = (id) => F.dets.some((d) => d.player === id && d.status === "open" && !P(id).banned);
  const openDets = () => F.dets.filter((d) => d.game === S.game && d.status === "open" && !P(d.player).banned);

  // ---------- maps ----------
  const MAPS = {};
  (function buildMaps() {
    const r = D.rand;
    const blocks = [];
    for (let row = 0; row < 4; row++) for (let col = 0; col < 6; col++) {
      if (r() < 0.12) continue;
      const w = 110 + r() * 40, h = 90 + r() * 40;
      blocks.push({ x: 30 + col * 160 + r() * 14, y: 30 + row * 148 + r() * 12, w, h, tall: r() < 0.3 });
    }
    MAPS.pd = { w: 1000, h: 640, kind: "city", blocks };
    MAPS.fa = { w: 1000, h: 640, kind: "sea", islands: [
      { x: 230, y: 200, r: 120, name: "Starter" }, { x: 620, y: 150, r: 95, name: "Frostbite" }, { x: 800, y: 420, r: 110, name: "Ember" },
      { x: 420, y: 470, r: 100, name: "Moonfall" }, { x: 120, y: 520, r: 60, name: "Forsaken" },
    ] };
  })();
  function randPoint(game) {
    const m = MAPS[game];
    if (m.kind === "city") { const b = D.pick(m.blocks); return { x: b.x + 12 + D.rand() * (b.w - 24), y: b.y + 12 + D.rand() * (b.h - 24) }; }
    const i = D.pick(m.islands); const a = D.rand() * Math.PI * 2, d = Math.sqrt(D.rand()) * i.r * 0.85;
    return { x: i.x + Math.cos(a) * d, y: i.y + Math.sin(a) * d };
  }
  function posOf(p) {
    if (!p.pos) { p.pos = randPoint(p.game); p.tgt = randPoint(p.game); p.trail = []; p.spd = 0; p.tool = D.pick(D.games.find((g) => g.id === p.game).tools); p.hp = 100; }
    return p.pos;
  }
  function stepPositions() {
    online().forEach((p) => {
      const o = posOf(p);
      const prev = { x: o.x, y: o.y };
      if (p.cheat === "teleport" && D.rand() < 0.25) { const t = randPoint(p.game); o.x = t.x; o.y = t.y; }
      else {
        const sp = p.cheat === "speed" ? 70 : p.cheat === "fly" ? 45 : 12 + (p.id % 7) * 2.5;
        const dx = p.tgt.x - o.x, dy = p.tgt.y - o.y, dist = Math.hypot(dx, dy);
        if (dist < sp) { o.x = p.tgt.x; o.y = p.tgt.y; p.tgt = p.cheat === "fly" || p.cheat === "noclip" ? { x: 40 + D.rand() * 920, y: 40 + D.rand() * 560 } : randPoint(p.game); }
        else { o.x += (dx / dist) * sp; o.y += (dy / dist) * sp; }
      }
      p.spd = Math.round((Math.hypot(o.x - prev.x, o.y - prev.y) * 0.5) / 0.7);
      p.height = p.cheat === "fly" ? 30 + Math.round(D.rand() * 50) : Math.round(D.rand() * 6);
      p.trail.push({ x: o.x, y: o.y }); if (p.trail.length > 14) p.trail.shift();
    });
  }
  function mapBase(game) {
    const m = MAPS[game];
    if (m.kind === "city") {
      return `<rect width="1000" height="640" fill="#15171b"/>
        <g stroke="#1f2228" stroke-width="2">${Array.from({ length: 7 }, (_, i) => `<line x1="${i * 160 + 15}" y1="0" x2="${i * 160 + 15}" y2="640"/>`).join("")}${Array.from({ length: 5 }, (_, i) => `<line x1="0" y1="${i * 148 + 18}" x2="1000" y2="${i * 148 + 18}"/>`).join("")}</g>
        ${m.blocks.map((b) => `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="10" fill="${b.tall ? "#30343c" : "#262930"}" stroke="#3a3f48" stroke-width="2"/><rect x="${b.x + 10}" y="${b.y + 10}" width="${b.w * 0.3}" height="${b.h * 0.22}" rx="4" fill="#1d2025"/>`).join("")}`;
    }
    return `<defs><radialGradient id="sea" cx="50%" cy="40%" r="80%"><stop offset="0" stop-color="#123a5c"/><stop offset="1" stop-color="#0b1e33"/></radialGradient></defs>
      <rect width="1000" height="640" fill="url(#sea)"/>
      ${m.islands.map((i) => `<circle cx="${i.x}" cy="${i.y}" r="${i.r + 14}" fill="#d8c38f" opacity=".85"/><circle cx="${i.x}" cy="${i.y}" r="${i.r}" fill="${i.name === "Frostbite" ? "#cfe3ee" : i.name === "Ember" ? "#6b3b2a" : i.name === "Moonfall" ? "#3d3a63" : "#3f6b45"}"/><text x="${i.x}" y="${i.y + i.r + 40}" text-anchor="middle" fill="#8fb1cc" font-size="22" font-weight="700" font-family="Plus Jakarta Sans, sans-serif">${i.name}</text>`).join("")}`;
  }
  function dotsHtml(s, hl) {
    const staffDots = s.staff.map((n, i) => { const pt = { x: 120 + i * 60, y: 90 }; return `<g class="mdot staff" style="transform:translate(${pt.x}px,${pt.y}px)"><circle r="10"/><text y="-18" text-anchor="middle">${esc(n)}</text></g>`; }).join("");
    return staffDots + s.players.map((id) => { const p = P(id), o = posOf(p), f = reported(id) || detected(id); return `<g class="mdot ${f ? "flag" : ""} ${hl === id ? "hl" : ""}" data-player="${id}" data-mid="${id}" style="transform:translate(${o.x}px,${o.y}px)">${f ? `<circle class="ring" r="10"/>` : ""}<circle r="${hl === id ? 12 : 9}"/><text y="-18" text-anchor="middle">${esc(p.user)}</text></g>`; }).join("");
  }
  const mapSvg = (s, hl, id) => `<svg class="map-svg" id="${id}" viewBox="0 0 1000 640" role="img" aria-label="Live map of ${esc(s.name)}">${mapBase(s.game)}${hl ? `<polyline class="map-trail" id="${id}-trail" points=""/>` : ""}<g class="dots" data-ids="${s.players.join(",")}">${dotsHtml(s, hl)}</g></svg>`;
  function updateMap(svg, s, hl) {
    if (!svg || !s) return;
    const g = $(".dots", svg);
    const ids = s.players.join(",");
    if (g.dataset.ids !== ids) { g.dataset.ids = ids; g.innerHTML = dotsHtml(s, hl); return; }
    $$("[data-mid]", g).forEach((el) => { const o = posOf(P(+el.dataset.mid)); el.style.transform = `translate(${o.x}px,${o.y}px)`; });
    if (hl) { const t = $(`#${svg.id}-trail`); const p = P(hl); if (t && p.trail) t.setAttribute("points", p.trail.map((q) => `${q.x},${q.y}`).join(" ")); }
  }

  // ---------- spectate ----------
  function openSpectate(id) {
    const p = P(id);
    if (!p.server) return toast(`@${p.user} isn't in a server`, "You can only spectate players who are online.", "eye-off");
    log("Spectate", p.user, "", serverById(p.server)?.name);
    openModal({
      html: () => {
        const s = serverById(p.server);
        if (!s) return `${head("Player left", "")}<div class="modal-body">${empty("log-out", `@${esc(p.user)} left the game`, "Spectating stopped.")}</div>`;
        return `${head(`Spectating ${esc(p.display)}`, `@${esc(p.user)} in ${esc(s.name)}`, { lead: av(p.look) })}
          <div class="modal-body">
            <div class="map-wrap">${mapSvg(s, p.id, "specmap")}<div class="map-legend"><span class="live-tag">Live</span><span>Dashed line: last 10 seconds</span></div></div>
            <div class="spec-tiles">
              <div class="ptile"><small>Speed</small><b id="sp-speed">0</b></div>
              <div class="ptile"><small>Height</small><b id="sp-height">0</b></div>
              <div class="ptile"><small>Health</small><b>${p.hp || 100}</b></div>
              <div class="ptile"><small>Holding</small><b>${esc(p.tool || "Nothing")}</b></div>
            </div>
            <div class="info-sec"><div class="sec-label">${ic("message-square-text")}Their chat</div><div class="chatlog" id="sp-chat">${p.chat.slice(-4).map((c) => `<div><time>${timeStr(c.t)}</time><span>${esc(c.text)}</span></div>`).join("")}</div></div>
            <div class="btn-row"><button class="btn btn-sm" data-run="warn" data-pl="${p.id}">${ic("triangle-alert")}Warn</button><button class="btn btn-sm" data-run="freeze" data-pl="${p.id}">${ic("snowflake")}Freeze</button><button class="btn btn-sm" data-run="kick" data-pl="${p.id}">${ic("log-out")}Kick</button><button class="btn btn-sm btn-danger" data-pban="${p.id}">${ic("ban")}Ban</button></div>
            <p class="faint" style="font-size:12.5px">Built from live server data. In the real product, "Watch in Roblox" would jump your Roblox client to their camera.</p>
          </div>`;
      },
      mount: () => updateSpec(),
    }, { cls: "modal-lg" });
    modalState.spec = id;
  }
  function updateSpec() {
    const p = P(modalState?.spec);
    if (!p) return;
    const s = serverById(p.server);
    if (!s) return drawModal();
    updateMap($("#specmap"), s, p.id);
    const lim = S.det.speed.limit;
    const sp = $("#sp-speed"); if (sp) { sp.textContent = `${p.spd || 0} studs/s`; sp.classList.toggle("bad", (p.spd || 0) > lim); }
    const h = $("#sp-height"); if (h) { h.textContent = `${p.height || 0} studs`; h.classList.toggle("bad", (p.height || 0) > 20); }
  }

  // ---------- anti-exploit ----------
  const detTypes = {
    speed: { label: "Speed", icon: "gauge", reason: "Exploiting (speed)" },
    fly: { label: "Fly", icon: "plane", reason: "Exploiting (fly)" },
    teleport: { label: "Teleport", icon: "zap", reason: "Exploiting (teleport)" },
    noclip: { label: "Noclip", icon: "ghost", reason: "Exploiting (noclip)" },
  };
  function detMeasure(type) {
    if (type === "speed") return [`${D.int(55, 120)} studs/s`, `limit ${S.det.speed.limit}`];
    if (type === "fly") return [`In the air ${(D.int(50, 140) / 10).toFixed(1)}s`, `limit ${S.det.fly.limit}s`];
    if (type === "teleport") return [`Moved ${D.int(180, 900)} studs in 0.1s`, `limit ${S.det.teleport.limit}`];
    return [`Walked through ${D.int(2, 6)} walls`, "limit 0"];
  }
  function makeDetection(gameId, ageMin) {
    const types = Object.keys(detTypes).filter((t) => S.det[t].on);
    if (!types.length) return null;
    const pool = D.servers[gameId].flatMap((s) => s.players.map(P)).filter((p) => !detected(p.id));
    if (!pool.length) return null;
    const p = pool.find((x) => x.bad && D.rand() < 0.5) || D.pick(pool);
    const type = D.pick(types);
    const [value, limit] = detMeasure(type);
    const pts = []; let x = 6, y = 32;
    const jumpAt = D.int(4, 7);
    for (let i = 0; i < 10; i++) { pts.push([x, y]); x += i === jumpAt ? 50 : 6 + D.rand() * 5; y = Math.max(8, Math.min(56, y + (D.rand() - 0.5) * (type === "fly" ? 26 : 12))); }
    const d = { id: F.did++, game: gameId, server: p.server, player: p.id, type, value, limit, conf: D.int(78, 99), t: now() - ageMin * MIN, status: "open", pts, jumpAt };
    p.cheat = type; p.bad = true;
    F.dets.unshift(d);
    discordPost("exploits", `${detTypes[type].label} exploit: @${p.user}`, [value + ` (${limit})`, `Confidence ${d.conf}%`, `Server: ${serverById(p.server)?.name}`]);
    if (S.det.autoKick && d.conf >= S.det.autoKickConf) {
      const sv = removeFromServer(p);
      p.history.unshift({ kind: "kick", title: "Kicked automatically", reason: detTypes[type].reason, by: "Admin Hub", t: now() });
      d.status = "auto-kicked";
      D.audit.unshift({ t: now(), staff: "Admin Hub", action: "Auto-kick", target: p.user, detail: `${detTypes[type].label} exploit, ${d.conf}% sure`, server: sv?.name || "", via: "Anti-exploit", game: gameId });
    }
    return d;
  }
  D.games.forEach((g) => { makeDetection(g.id, 4); makeDetection(g.id, 17); });
  makeDetection("pd", 41);
  const detTrail = (d) => {
    const a = d.pts.slice(0, d.jumpAt + 1), b = d.pts.slice(d.jumpAt, d.jumpAt + 2), c = d.pts.slice(d.jumpAt + 1);
    const pl = (arr, cls = "") => `<polyline ${cls} points="${arr.map((q) => q.join(",")).join(" ")}"/>`;
    return `<svg class="det-trail" viewBox="0 0 120 64" preserveAspectRatio="none" aria-hidden="true">${pl(a)}${pl(b, 'class="jump"')}${pl(c)}<circle cx="${d.pts.at(-1)[0]}" cy="${d.pts.at(-1)[1]}" r="3.5" fill="var(--bad)"/></svg>`;
  };

  views.detections = () => {
    const all = F.dets.filter((d) => d.game === S.game);
    const open = openDets();
    const done = all.filter((d) => !open.includes(d)).slice(0, 10);
    const status = (d) => (P(d.player).banned ? "Banned" : d.status === "open" ? "Open" : d.status[0].toUpperCase() + d.status.slice(1));
    view.innerHTML = `${viewHead("Anti-exploit", `Admin Hub watches movement in every server of ${esc(game().name)} and flags players who move in ways the game doesn't allow.`)}
      <div class="bento">
        <section class="tile span-12"><div class="stat-row">
          <div class="stat"><small>Flags today</small><b>${all.length}</b></div>
          <div class="stat"><small>Waiting for review</small><b>${open.length}</b></div>
          <div class="stat"><small>Auto-kicked</small><b>${all.filter((d) => d.status === "auto-kicked").length}</b></div>
          <div class="stat"><small>Marked as mistakes</small><b>${all.filter((d) => d.status === "dismissed").length}</b></div>
        </div></section>
        <section class="tile span-8"><div class="tile-head"><h3>${ic("shield-alert")}Waiting for review</h3><span class="live-tag">Live</span></div>
          ${open.length ? `<div class="list">${open.map((d) => { const p = P(d.player), t = detTypes[d.type]; return `<div class="det">
            <div class="det-main">
              <div class="det-top"><button class="who-btn" data-player="${p.id}">${av(p.look)}<div><b>${esc(p.display)}</b><span class="sub">@${esc(p.user)}, ${esc(serverById(d.server)?.name || "left the game")}</span></div></button><span class="pill pill-bad">${ic(t.icon)}${t.label}</span><span class="sub">${ago(d.t)}</span></div>
              <div><b>${esc(d.value)}</b> <span class="muted">(${esc(d.limit)})</span></div>
              <div class="det-meter"><span>Confidence</span><span class="bar"><i style="width:${d.conf}%"></i></span><b class="num" style="color:var(--text)">${d.conf}%</b></div>
              <div class="btn-row">${p.server ? `<button class="btn btn-sm" data-dspec="${d.id}">${ic("eye")}Spectate</button><button class="btn btn-sm" data-dkick="${d.id}">${ic("log-out")}Kick</button>` : ""}<button class="btn btn-sm btn-danger" data-dban="${d.id}">${ic("ban")}Ban</button><button class="btn btn-sm btn-ghost" data-ddis="${d.id}">Not cheating</button></div>
            </div>${detTrail(d)}</div>`; }).join("")}</div>` : empty("shield-check", "Nothing to review", "New flags show up here the moment they happen.")}
        </section>
        <section class="tile span-4"><div class="tile-head"><h3>${ic("sliders-horizontal")}Checks</h3></div>
          ${[["speed", "Speed", "Walking faster than the limit", "studs/s", 16, 100], ["fly", "Fly", "In the air longer than the limit", "seconds", 1, 10], ["teleport", "Teleport", "Jumping further than the limit in one step", "studs", 50, 500], ["noclip", "Noclip", "Walking through walls", null]].map(([k, l, s, unit, mn, mx]) => `<div class="check-row"><div class="set-row"><div><b>${l}</b><span class="sub muted">${s}</span></div><label class="switch"><input type="checkbox" data-chk="${k}" ${S.det[k].on ? "checked" : ""} aria-label="${l} check"><span></span></label></div>${unit ? `<div class="range-row"><input type="range" data-lim="${k}" min="${mn}" max="${mx}" value="${S.det[k].limit}" aria-label="${l} limit"><output>${S.det[k].limit} ${unit}</output></div>` : ""}</div>`).join("")}
          <div class="check-row"><div class="set-row"><div><b>Auto-kick when sure</b><span class="sub muted">Kick without waiting for staff</span></div><label class="switch"><input type="checkbox" id="autok" ${S.det.autoKick ? "checked" : ""} aria-label="Auto-kick"><span></span></label></div>
            <div class="range-row"><input type="range" id="autoc" min="80" max="99" value="${S.det.autoKickConf}" aria-label="Auto-kick confidence"><output>${S.det.autoKickConf}% sure</output></div></div>
          <div class="check-row"><div class="set-row"><div><b>Pop up new flags</b></div><label class="switch"><input type="checkbox" id="detn" ${S.det.notify ? "checked" : ""} aria-label="Pop up new flags"><span></span></label></div></div>
        </section>
        ${done.length ? `<section class="tile span-12"><div class="tile-head"><h3>${ic("history")}Handled</h3></div><div class="table-wrap" style="border:0;background:transparent"><table><thead><tr><th>Player</th><th>Check</th><th class="hide-sm">Measured</th><th>Outcome</th><th class="hide-sm">When</th></tr></thead><tbody>${done.map((d) => `<tr><td><button class="who-btn" data-player="${d.player}"><b>@${esc(P(d.player).user)}</b></button></td><td>${detTypes[d.type].label}</td><td class="hide-sm muted">${esc(d.value)}</td><td><span class="pill ${status(d) === "Dismissed" ? "" : status(d) === "Banned" ? "pill-bad" : "pill-warn"}">${status(d) === "Dismissed" ? "Not cheating" : status(d)}</span></td><td class="hide-sm muted">${ago(d.t)}</td></tr>`).join("")}</tbody></table></div></section>` : ""}
      </div>`;
    const det = (el, k) => F.dets.find((d) => d.id === +el.dataset[k]);
    $$("[data-dspec]").forEach((b) => (b.onclick = () => openSpectate(det(b, "dspec").player)));
    $$("[data-dkick]").forEach((b) => (b.onclick = () => { const d = det(b, "dkick"), p = P(d.player); kick(p, detTypes[d.type].reason); d.status = "kicked"; p.cheat = null; toast(`Kicked @${p.user}`, viaLine()); refresh(); }));
    $$("[data-dban]").forEach((b) => (b.onclick = () => { const d = det(b, "dban"); openPlayer(d.player, "ban", { reason: detTypes[d.type].reason, evidence: `Admin Hub flag #${d.id}: ${d.value}` }); }));
    $$("[data-ddis]").forEach((b) => (b.onclick = () => { const d = det(b, "ddis"); d.status = "dismissed"; P(d.player).cheat = null; log("Dismiss flag", P(d.player).user, `${detTypes[d.type].label}: not cheating`, ""); toast("Marked as not cheating", "Admin Hub uses this to make fewer mistakes.", "check"); refresh(); }));
    const units = { speed: "studs/s", fly: "seconds", teleport: "studs" };
    $$("[data-chk]").forEach((c) => (c.onchange = () => { S.det[c.dataset.chk].on = c.checked; save(); }));
    $$("[data-lim]").forEach((r) => (r.oninput = () => { S.det[r.dataset.lim].limit = +r.value; r.nextElementSibling.textContent = `${r.value} ${units[r.dataset.lim]}`; save(); }));
    $("#autok").onchange = (e) => { S.det.autoKick = e.target.checked; save(); toast(e.target.checked ? "Auto-kick on" : "Auto-kick off", e.target.checked ? `Players flagged ${S.det.autoKickConf}% sure or more are kicked straight away.` : "Every flag waits for staff.", "shield"); };
    $("#autoc").oninput = (e) => { S.det.autoKickConf = +e.target.value; e.target.nextElementSibling.textContent = `${e.target.value}% sure`; save(); };
    $("#detn").onchange = (e) => { S.det.notify = e.target.checked; save(); };
  };

  // ---------- live map page ----------
  const mapState = { server: null, q: "", hl: null };
  views.map = () => {
    const ss = servers();
    if (!ss.find((s) => s.id === mapState.server)) mapState.server = ss.slice().sort((a, b) => b.players.length - a.players.length)[0].id;
    const s = serverById(mapState.server);
    view.innerHTML = `${viewHead("Live map", `Where every player is right now, server by server. Red rings are reported or flagged players. Select a dot to open their profile.`)}
      <div class="toolbar"><label class="select-chip">${ic("server")}<span class="sr-only">Server</span><select id="mapsrv">${ss.map((x) => `<option value="${x.id}" ${x.id === s.id ? "selected" : ""}>${esc(x.name)} (${x.players.length + x.staff.length}/${x.max})</option>`).join("")}</select></label><span class="live-tag">Live</span></div>
      <div class="bento">
        <section class="tile span-8" style="padding:10px"><div class="map-wrap">${mapSvg(s, mapState.hl, "bigmap")}<div class="map-legend"><span><i style="background:#d6d9e0"></i>Player</span><span><i style="background:var(--bad)"></i>Reported or flagged</span><span><i style="background:var(--accent)"></i>Staff</span></div></div></section>
        <section class="tile span-4"><div class="tile-head"><h3>${ic("users")}In this server</h3><span class="pill">${s.players.length + s.staff.length}</span></div>
          <div class="search">${ic("search")}<input id="mapq" placeholder="Find a player" value="${esc(mapState.q)}" autocomplete="off" aria-label="Find a player"></div>
          <div class="list map-side" id="mapside"></div></section>
      </div>`;
    const side = () => {
      const q = mapState.q.toLowerCase();
      $("#mapside").innerHTML = s.players.map(P).filter((p) => !q || p.user.toLowerCase().includes(q) || p.display.toLowerCase().includes(q)).sort((a, b) => (reported(b.id) || detected(b.id)) - (reported(a.id) || detected(a.id))).map((p) => `<div class="row-item"><button class="who-btn grow" data-hl="${p.id}">${av(p.look)}<div><b>${esc(p.display)}</b><span class="sub">@${esc(p.user)}${detected(p.id) ? ", flagged" : reported(p.id) ? ", reported" : ""}</span></div></button><button class="icon-btn" data-spec="${p.id}" aria-label="Spectate ${esc(p.user)}">${ic("eye")}</button></div>`).join("");
      $$("[data-hl]").forEach((b) => (b.onclick = () => { mapState.hl = +b.dataset.hl; $("#bigmap .dots").dataset.ids = ""; updateMap($("#bigmap"), s, mapState.hl); }));
      $$("[data-spec]").forEach((b) => (b.onclick = () => openSpectate(+b.dataset.spec)));
      paint();
    };
    $("#mapsrv").onchange = (e) => { mapState.server = e.target.value; mapState.hl = null; render(); };
    $("#mapq").oninput = (e) => { mapState.q = e.target.value; side(); };
    side();
  };

  // ---------- live chat ----------
  const BAD = /\b(hacks?|free robux|trash|uninstall|link|spam|teleport|scam)\b/gi;
  const isBad = (t) => { BAD.lastIndex = 0; return BAD.test(t); };
  function addChat(gameId, ageSec = 0) {
    const pool = D.servers[gameId].flatMap((s) => s.players.map(P));
    if (!pool.length) return null;
    const p = D.pick(pool);
    const text = p.bad && D.rand() < 0.45 ? D.pick(D.chatBad) : D.pick(D.chatNormal);
    const m = { id: F.mid++, t: now() - ageSec * 1000, game: gameId, server: p.server, player: p.id, text };
    F.feed.push(m); p.chat.push({ t: m.t, text });
    if (F.feed.length > 400) F.feed.shift();
    return m;
  }
  D.games.forEach((g) => { for (let i = 40; i > 0; i--) addChat(g.id, i * 9); });
  const chatState = { q: "", server: "all", flagged: false, paused: false };
  const sendState = { to: null, as: "staff" };
  const playerReplies = ["ok sorry", "thanks!", "hi admin 👋", "wait are you a real mod?", "got it", "can i have admin lol", "ok i'll stop", "sure thing", "how do i report someone?", "yay"];
  const nameOf = (m) => (m.staff ? (m.as === "system" ? "Server" : ME.name) : P(m.player).display);
  views.chat = () => {
    if (!sendState.to || (sendState.to !== "all" && !serverById(sendState.to))) sendState.to = chatState.server !== "all" ? chatState.server : "all";
    view.innerHTML = `${viewHead("Live chat", `Every message from every server in ${esc(game().name)}, as it's sent. Rule-breaking words are highlighted. Type below to talk in a server.`)}
      <div class="toolbar"><div class="search">${ic("search")}<input type="search" id="chq" placeholder="Search messages or players" value="${esc(chatState.q)}" autocomplete="off" aria-label="Search chat"></div>
        <label class="select-chip">${ic("server")}<span class="sr-only">Show server</span><select id="chs"><option value="all">All servers</option>${servers().map((s) => `<option value="${s.id}" ${chatState.server === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>
        <button class="chip-btn" id="chf" aria-pressed="${chatState.flagged}">${ic("flag")} Flagged only</button>
        <button class="btn btn-sm" id="chp">${ic(chatState.paused ? "play" : "pause")}${chatState.paused ? "Resume" : "Pause"}</button></div>
      <section class="tile chat-tile" style="padding:6px"><div class="feed" id="feed" aria-live="off"></div>
        <form class="send-bar" id="sendf">
          <div class="send-opts">
            <label class="select-chip">${ic("send")}<span class="sr-only">Send to</span><select id="sendto"><option value="all" ${sendState.to === "all" ? "selected" : ""}>All servers</option>${servers().map((s) => `<option value="${s.id}" ${sendState.to === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>
            <div class="seg" role="group" aria-label="Send as"><button type="button" data-as="staff" aria-pressed="${sendState.as === "staff"}">As ${esc(ME.name)}</button><button type="button" data-as="system" aria-pressed="${sendState.as === "system"}">As Server</button></div>
          </div>
          <div class="send-row"><input class="input" id="sendt" maxlength="200" placeholder="Message ${sendState.to === "all" ? "every server" : esc(serverById(sendState.to)?.name || "")}..." autocomplete="off" aria-label="Message"><button class="btn btn-accent" type="submit" aria-label="Send">${ic("send")}<span class="hide-sm">Send</span></button></div>
        </form></section>`;
    drawFeed();
    $("#chq").oninput = (e) => { chatState.q = e.target.value; drawFeed(); };
    $("#chs").onchange = (e) => { chatState.server = e.target.value; if (e.target.value !== "all") { sendState.to = e.target.value; $("#sendto").value = e.target.value; updPh(); } drawFeed(); };
    $("#chf").onclick = (e) => { chatState.flagged = !chatState.flagged; e.currentTarget.setAttribute("aria-pressed", chatState.flagged); drawFeed(); };
    $("#chp").onclick = () => { chatState.paused = !chatState.paused; render(); };
    const updPh = () => { $("#sendt").placeholder = `Message ${sendState.to === "all" ? "every server" : serverById(sendState.to)?.name}...`; };
    $("#sendto").onchange = (e) => { sendState.to = e.target.value; updPh(); };
    $$("[data-as]").forEach((b) => (b.onclick = () => { sendState.as = b.dataset.as; $$("[data-as]").forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
    $("#sendf").onsubmit = (e) => {
      e.preventDefault();
      const input = $("#sendt"), text = input.value.trim();
      if (!text) return input.focus();
      const targets = sendState.to === "all" ? servers() : [serverById(sendState.to)];
      const m = { id: F.mid++, t: now(), game: S.game, server: sendState.to, staff: true, as: sendState.as, text };
      F.feed.push(m);
      input.value = "";
      log(sendState.as === "system" ? "Server message" : "Chat", "", text, sendState.to === "all" ? "all servers" : targets[0].name);
      drawFeed(true);
      input.focus();
      // someone in that server answers back now and then
      const mention = (text.match(/@([A-Za-z0-9_]+)/) || [])[1];
      const pool = targets.flatMap((s) => s.players.map(P));
      const who = (mention && pool.find((p) => p.user.toLowerCase() === mention.toLowerCase())) || (D.rand() < 0.6 && D.pick(pool));
      if (who) setTimeout(() => {
        if (!who.server) return;
        const r = { id: F.mid++, t: now(), game: who.game, server: who.server, player: who.id, text: mention ? D.pick(["ok sorry", "ok i'll stop", "got it", "sorry!"]) : D.pick(playerReplies) };
        F.feed.push(r); who.chat.push({ t: r.t, text: r.text });
        if (current() === "chat" && !chatState.paused) drawFeed(true);
      }, 1400 + D.rand() * 1800);
    };
  };
  let feedSeen = 0;
  function drawFeed(fresh) {
    const box = $("#feed"); if (!box) return;
    const q = chatState.q.toLowerCase();
    const list = F.feed.filter((m) => m.game === S.game && (chatState.server === "all" || m.server === chatState.server || m.server === "all") && (!chatState.flagged || isBad(m.text)) && (!q || m.text.toLowerCase().includes(q) || nameOf(m).toLowerCase().includes(q) || (!m.staff && P(m.player).user.toLowerCase().includes(q)))).slice(-80).reverse();
    box.innerHTML = list.map((m) => {
      const where = m.server === "all" ? "All servers" : serverById(m.server)?.name || "Left";
      const cls = `${fresh && m.id > feedSeen ? "msg-new" : ""}`;
      if (m.staff) {
        const sys = m.as === "system";
        return `<div class="fmsg mine ${sys ? "sys" : ""} ${cls}"><time>${timeStr(m.t)}</time>${sys ? `<span class="av sys-av">${ic("megaphone")}</span>` : av(ME.look)}<div class="txt"><b>${sys ? "[Server]" : esc(ME.name)}</b><span class="pill pill-accent">${sys ? "System" : "Staff"}</span><span class="pill">${esc(where)}</span> ${esc(m.text)}</div><div class="acts"><button class="icon-btn" data-delmsg="${m.id}" aria-label="Delete message">${ic("trash-2")}</button></div></div>`;
      }
      const p = P(m.player), bad = isBad(m.text);
      return `<div class="fmsg ${bad ? "bad" : ""} ${cls}"><time>${timeStr(m.t)}</time>${av(p.look)}<div class="txt"><b data-player="${p.id}">${esc(p.display)}</b><span class="pill">${esc(where)}</span> ${esc(m.text).replace(BAD, (w) => `<mark>${w}</mark>`)}</div><div class="acts">${p.server ? `<button class="btn btn-sm" data-reply="${m.id}">${ic("reply")}<span class="hide-sm">Reply</span></button><button class="btn btn-sm" data-run="warn" data-pl="${p.id}">Warn</button><button class="btn btn-sm" data-run="mute" data-pl="${p.id}">Mute</button>` : ""}<button class="icon-btn" data-delmsg="${m.id}" aria-label="Delete message">${ic("trash-2")}</button></div></div>`;
    }).join("") || empty("message-square-off", "No messages match", "Clear a filter to see more.");
    feedSeen = Math.max(feedSeen, ...F.feed.map((m) => m.id));
    $$("[data-delmsg]", box).forEach((b) => (b.onclick = () => { const m = F.feed.find((x) => x.id === +b.dataset.delmsg); F.feed = F.feed.filter((x) => x !== m); log("Delete message", m.staff ? "" : P(m.player).user, m.text, m.server === "all" ? "all servers" : serverById(m.server)?.name); toast("Message deleted", "Removed from chat for everyone in the server.", "trash-2"); drawFeed(); }));
    $$("[data-reply]", box).forEach((b) => (b.onclick = () => {
      const m = F.feed.find((x) => x.id === +b.dataset.reply), p = P(m.player);
      sendState.to = p.server; const sel = $("#sendto"); if (sel) sel.value = p.server;
      const input = $("#sendt"); input.value = `@${p.user} `; input.placeholder = `Message ${serverById(p.server).name}...`; input.focus();
    }));
    paint();
  }

  // ---------- analytics ----------
  const AN = {};
  D.games.forEach((g) => {
    const base = g.id === "pd" ? 160 : 90;
    const hourly = Array.from({ length: 24 }, (_, h) => Math.round(base * (0.45 + 0.55 * Math.max(0, Math.sin(((h - 9) / 24) * Math.PI * 2 * 0.5 + 0.2)) ** 1.4) + D.rand() * base * 0.12));
    const daily = Array.from({ length: 30 }, (_, d) => Math.round(base * (0.8 + d / 60 + (d % 7 >= 5 ? 0.35 : 0) + D.rand() * 0.15)));
    const mods = Array.from({ length: 14 }, () => ({ bans: D.int(0, 6), kicks: D.int(2, 14), warns: D.int(3, 18) }));
    AN[g.id] = { hourly, daily, mods, session: D.int(14, 31), newP: D.int(900, 2400), ret: [D.int(28, 42), D.int(12, 22), D.int(4, 10)] };
  });
  const anState = { range: "24h" };
  function lineChart(vals) {
    const mx = Math.max(...vals) * 1.1, mn = Math.min(...vals) * 0.8;
    const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * 600},${190 - ((v - mn) / (mx - mn)) * 175 - 6}`).join(" ");
    return `<svg class="chart" viewBox="0 0 600 190" preserveAspectRatio="none" role="img" aria-label="Players over time, peak ${Math.max(...vals)}">
      ${[0.25, 0.5, 0.75].map((f) => `<line x1="0" x2="600" y1="${190 * f}" y2="${190 * f}" stroke="var(--line)" vector-effect="non-scaling-stroke"/>`).join("")}
      <polyline class="area" points="0,190 ${pts} 600,190" fill="var(--accent-soft)"/>
      <polyline class="line" pathLength="1" points="${pts}" fill="none" stroke="var(--accent)" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
  }
  views.analytics = () => {
    const a = AN[S.game];
    const r = anState.range;
    const vals = r === "24h" ? a.hourly : r === "7d" ? a.daily.slice(-7) : a.daily;
    const labels = r === "24h" ? ["12am", "6am", "12pm", "6pm", "Now"] : r === "7d" ? ["7 days ago", "", "", "", "Today"] : ["30 days ago", "", "", "", "Today"];
    const peakH = a.hourly.indexOf(Math.max(...a.hourly));
    const hr = (h) => (h === 0 ? "12am" : h < 12 ? `${h}am` : h === 12 ? "12pm" : `${h - 12}pm`);
    const modMax = Math.max(...a.mods.map((m) => m.bans + m.kicks + m.warns));
    view.innerHTML = `${viewHead("Analytics", `How ${esc(game().name)} is doing: players, busy times, server health and moderation. Sample numbers.`, `<div class="seg" role="group">${[["24h", "24 hours"], ["7d", "7 days"], ["30d", "30 days"]].map(([k, l]) => `<button data-rng="${k}" aria-pressed="${r === k}">${l}</button>`).join("")}</div>`)}
      <div class="bento">
        <section class="tile span-12"><div class="stat-row">
          <div class="stat"><small>Peak players</small><b>${Math.max(...vals)}</b></div>
          <div class="stat"><small>Average session</small><b>${a.session}m</b></div>
          <div class="stat"><small>New players (${r === "24h" ? "today" : r})</small><b>${r === "24h" ? Math.round(a.newP / 30) : r === "7d" ? Math.round(a.newP / 4.3) : a.newP}</b></div>
          <div class="stat"><small>Come back next day</small><b>${a.ret[0]}%</b></div>
        </div></section>
        <section class="tile span-8"><div class="tile-head"><h3>${ic("trending-up")}Players online</h3></div>${lineChart(vals)}<div class="axis">${labels.map((l) => `<span>${l}</span>`).join("")}</div></section>
        <section class="tile span-4"><div class="tile-head"><h3>${ic("repeat")}Players who come back</h3></div>
          ${[["Next day", a.ret[0]], ["After a week", a.ret[1]], ["After a month", a.ret[2]]].map(([l, v]) => `<div><div style="display:flex;justify-content:space-between;font-size:13.5px"><span class="muted">${l}</span><b>${v}%</b></div><div class="ping-bar" style="width:100%;margin:6px 0 4px"><i style="width:${v * 2}%;background:var(--accent)"></i></div></div>`).join("")}
        </section>
        <section class="tile span-6"><div class="tile-head"><h3>${ic("clock")}Busiest hours</h3><span class="pill pill-accent">Peak ${hr(peakH)}</span></div>
          <div class="hours" role="img" aria-label="Players by hour, busiest at ${hr(peakH)}">${a.hourly.map((v, h) => `<i class="${h === peakH ? "peak" : ""}" style="height:${(v / Math.max(...a.hourly)) * 100}%" title="${hr(h)}: ${v} players"></i>`).join("")}</div>
          <div class="axis"><span>12am</span><span>6am</span><span>12pm</span><span>6pm</span><span>11pm</span></div>
          <p class="muted" style="font-size:13px">Plan events and staff shifts around ${hr(peakH)}.</p></section>
        <section class="tile span-6"><div class="tile-head"><h3>${ic("gavel")}Moderation, last 14 days</h3></div>
          <div class="modbars" role="img" aria-label="Bans, kicks and warnings per day">${a.mods.map((m) => `<div class="col" title="${m.bans} bans, ${m.kicks} kicks, ${m.warns} warns"><i style="height:${(m.bans / modMax) * 100}%;background:var(--bad)"></i><i style="height:${(m.kicks / modMax) * 100}%;background:var(--warn)"></i><i style="height:${(m.warns / modMax) * 100}%;background:#6b707a"></i></div>`).join("")}</div>
          <div class="key"><span><i style="background:var(--bad)"></i>Bans</span><span><i style="background:var(--warn)"></i>Kicks</span><span><i style="background:#6b707a"></i>Warnings</span></div></section>
        <section class="tile span-12"><div class="tile-head"><h3>${ic("activity")}Server health</h3><span class="muted" style="font-size:12.5px">Ping over 150 ms feels laggy</span></div>
          <div class="table-wrap" style="border:0;background:transparent"><table><thead><tr><th>Server</th><th>Players</th><th>Ping</th><th class="hide-sm">Server FPS</th><th class="hide-sm">Up for</th></tr></thead><tbody>
          ${servers().map((s) => { s.ping = s.ping || D.int(38, 190); s.fps = s.fps || D.int(42, 60); const c = s.ping > 150 ? "var(--bad)" : s.ping > 100 ? "var(--warn)" : "var(--good)"; return `<tr><td><button class="who-btn" data-server="${s.id}"><b>${esc(s.name)}</b></button></td><td class="num">${s.players.length + s.staff.length}/${s.max}</td><td class="nowrap"><span class="ping-bar"><i style="width:${Math.min(100, s.ping / 2)}%;background:${c}"></i></span><span class="num">${s.ping} ms</span></td><td class="hide-sm num">${s.fps}</td><td class="hide-sm muted">${mins(s.uptime)}</td></tr>`; }).join("")}
          </tbody></table></div></section>
      </div>`;
    $$("[data-rng]").forEach((b) => (b.onclick = () => { anState.range = b.dataset.rng; render(); }));
  };

  // ---------- Discord ----------
  function discordPost(kind, title, lines) {
    if (!S.discord.connected || !S.discord.events[kind]) return;
    F.discord.unshift({ kind, title, lines, t: now() });
    if (F.discord.length > 20) F.discord.pop();
  }
  const embed = (e) => `<div class="dc-embed ${e.kind}"><div class="dc-head"><span class="brand-mark"></span><b>Admin Hub</b><span class="dc-app">APP</span><span class="faint">${timeStr(e.t)}</span></div><div class="t">${esc(e.title)}</div>${e.lines.map((l) => `<div class="l">${esc(l)}</div>`).join("")}</div>`;
  views.integrations = () => {
    const d = S.discord;
    view.innerHTML = `${viewHead("Integrations", "Connect Admin Hub to the tools your team already uses.")}
      <div class="bento">
        <section class="tile span-7"><div class="tile-head"><h3 style="gap:12px"><span class="dc-logo">${ic("bot")}</span>Discord</h3>${d.connected ? `<span class="pill pill-good">Connected</span>` : ""}</div>
          ${d.connected ? `
            <div class="info-row plain">${ic("hash")}<span class="muted">Posting to</span><b>${esc(d.channel)}</b><span class="muted">in ${esc(d.server)}</span><button class="btn btn-sm btn-ghost" id="dcoff" style="margin-left:auto">Disconnect</button></div>
            <div><span class="lbl" style="font-weight:600;font-size:13px">Post an alert when</span>
              ${[["reports", "A player reports someone"], ["exploits", "Anti-exploit flags a player"], ["bans", "Someone is banned"], ["shutdowns", "A server is shut down"]].map(([k, l]) => `<div class="set-row"><div><b>${l}</b></div><label class="switch"><input type="checkbox" data-dce="${k}" ${d.events[k] ? "checked" : ""} aria-label="${l}"><span></span></label></div>`).join("")}</div>
            <div class="set-row"><div><b>Run commands from Discord</b><span class="sub muted">Staff use slash commands with their Admin Hub role, for example <code>/hub ban user:TurboDuck12 length:1d</code></span></div><label class="switch"><input type="checkbox" id="dccmd" ${d.commands ? "checked" : ""} aria-label="Run commands from Discord"><span></span></label></div>
            <div><button class="btn" id="dctest">${ic("send")}Send a test alert</button></div>`
          : `<p class="muted">Get reports, exploit flags and bans posted to a Discord channel, and let staff run commands with <code>/hub</code> slash commands.</p>
            <div><button class="btn btn-accent" id="dcon">${ic("plug")}Connect Discord</button></div>`}
        </section>
        <section class="tile span-5"><div class="tile-head"><h3>${ic("bell")}Recent alerts</h3><span class="muted" style="font-size:12.5px">${esc(d.channel)}</span></div>
          ${F.discord.length ? `<div class="list" style="gap:8px">${F.discord.slice(0, 6).map(embed).join("")}</div>` : `<p class="muted">${d.connected ? "Alerts appear here and in Discord as things happen. Send a test to see one." : "Connect Discord to see alerts here."}</p>`}
        </section>
      </div>`;
    if (!d.connected) {
      $("#dcon").onclick = () => openModal({
        html: () => `${head("Connect Discord", "Demo: no real Discord account is used")}<form class="modal-body" id="dcf">
          <div class="field"><label for="dcs">Discord server</label><select class="input" id="dcs">${["Parcel Dash Staff", "Fishing Adventures HQ", "My Studio"].map((x) => `<option>${x}</option>`).join("")}</select></div>
          <div class="field"><label for="dcc">Channel for alerts</label><select class="input" id="dcc">${["#mod-alerts", "#staff-chat", "#logs"].map((x) => `<option>${x}</option>`).join("")}</select></div>
          <p class="muted" style="font-size:13px">Admin Hub's bot will be able to post messages and use slash commands in this server.</p>
          <div class="modal-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn btn-accent">${ic("check")}Authorize</button></div></form>`,
        mount: (m) => { $("#dcf", m).onsubmit = (e) => { e.preventDefault(); d.connected = true; d.server = $("#dcs", m).value; d.channel = $("#dcc", m).value; save(); log("Connect Discord", "", `${d.server} ${d.channel}`, ""); closeModal(); toast("Discord connected", `Alerts will post to ${d.channel}.`, "bot"); render(); }; },
      });
    } else {
      $("#dcoff").onclick = () => confirmBox("Disconnect Discord?", "Alerts stop and /hub commands stop working in your Discord server.", "Disconnect", () => { d.connected = false; save(); render(); });
      $$("[data-dce]").forEach((c) => (c.onchange = () => { d.events[c.dataset.dce] = c.checked; save(); }));
      $("#dccmd").onchange = (e) => { d.commands = e.target.checked; save(); };
      $("#dctest").onclick = () => { F.discord.unshift({ kind: "reports", title: "Test alert", lines: [`Admin Hub is connected to ${d.channel}.`, `Game: ${game().name}`], t: now() }); toast("Test alert sent", `Check ${d.channel} in Discord.`, "send"); render(); };
    }
  };

  // live ticks for the new features
  setInterval(() => {
    if ($("#app").hidden) return;
    stepPositions();
    if (current() === "map") updateMap($("#bigmap"), serverById(mapState.server), mapState.hl);
    if (modalState?.spec) updateSpec();
  }, 700);
  setInterval(() => {
    if ($("#app").hidden) return;
    D.games.forEach((g) => { const n = D.int(0, 2); for (let i = 0; i < n; i++) addChat(g.id); });
    if (current() === "chat" && !chatState.paused && !(document.activeElement && document.activeElement.closest?.("#feed"))) drawFeed(true);
    if (D.rand() < 0.05) {
      const d = makeDetection(S.game, 0);
      if (d && S.det.notify) toast(d.status === "auto-kicked" ? `Auto-kicked @${P(d.player).user}` : `${detTypes[d.type].label} exploit flagged: @${P(d.player).user}`, `${d.value}, ${d.conf}% sure`, "shield-alert");
      if (current() === "detections") refresh();
    }
    drawNav(); paint();
  }, 2500);


  // ---------- shell ----------
  function current() { const v = location.hash.slice(1); return views[v] ? v : "home"; }
  function drawNav() {
    const v = current();
    $("#nav").innerHTML = nav.map((n) => n.sep ? `<div class="nav-sep">${n.sep}</div>` : `<a href="#${n.id}" class="${n.id === v ? "active" : ""}" ${n.id === v ? 'aria-current="page"' : ""}>${ic(n.icon)}${n.label}${n.count ? `<span class="count">${n.count()}</span>` : ""}</a>`).join("");
    const inMore = !tabs.some((t) => t.id === v);
    $("#tabbar").innerHTML = tabs.map((t) => `<a href="#${t.id}" class="${t.id === v || (t.id === "more" && inMore) ? "active" : ""}">${ic(t.icon)}${t.label}</a>`).join("");
    $("#top-title").textContent = (nav.find((n) => n.id === v) || { label: "More" }).label;
    $("#conn-label").textContent = `${game().name} via ${editions[S.edition]}`;
    $("#me-av").innerHTML = avatarSvg(ME.look);
    placePill();
  }
  let pillY = null;
  function placePill() {
    const navEl = $("#nav"), act = $("a.active", navEl);
    if (!act || !act.offsetHeight) return;
    const pill = document.createElement("span");
    pill.className = "nav-pill";
    navEl.prepend(pill);
    pill.style.height = act.offsetHeight + "px";
    pill.style.transform = `translateY(${pillY ?? act.offsetTop}px)`;
    void pill.offsetWidth;
    pill.style.transform = `translateY(${act.offsetTop}px)`;
    pillY = act.offsetTop;
  }
  const ENTER = ".view-head, .toolbar, .chips, .bento > *, .server-grid > *, .cmd-group, .table-wrap, .chat, .view > section.tile, .legend, .view > h3";
  let enteredAt = 0;
  function enter() {
    enteredAt = Date.now();
    const all = $$(ENTER, view);
    const items = all.filter((el) => !all.some((o) => o !== el && o.contains(el))).slice(0, 16);
    items.forEach((el, i) => { el.style.setProperty("--i", i); el.classList.add("rise"); });
    $(".spark", view)?.classList.add("draw");
    $$(".stat b", view).forEach((b) => {
      const to = parseInt(b.textContent, 10);
      if (!/^\d+$/.test(b.textContent.trim()) || to < 2) return;
      const t0 = performance.now(), dur = 700;
      const step = (t) => { const k = Math.min(1, (t - t0) / dur); b.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1 && b.isConnected) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  function render() { views[current()](); drawNav(); paint(); enter(); }
  function refresh() {
    const a = document.activeElement;
    const typing = a && view.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName);
    if (!typing && Date.now() - enteredAt > 900) { const y = view.scrollTop; views[current()](); view.scrollTop = y; }
    drawNav(); paint();
  }
  window.addEventListener("hashchange", () => { closeModal(); render(); view.scrollTop = 0; view.focus({ preventScroll: true }); });

  // delegated clicks
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-fav],[data-run],[data-player],[data-server],[data-go],[data-pban]");
    if (!t) return;
    if (t.dataset.fav) { e.stopPropagation(); const id = t.dataset.fav; S.favorites = S.favorites.includes(id) ? S.favorites.filter((f) => f !== id) : [...S.favorites, id]; save(); toast(S.favorites.includes(id) ? `Pinned ${cmdById(id).name} to Home` : `Unpinned ${cmdById(id).name}`, "", "star"); enteredAt = 0; refresh(); $(`[data-fav="${id}"]`)?.classList.add("pop"); return; }
    if (t.dataset.run === "spectate" && t.dataset.pl) return openSpectate(+t.dataset.pl);
    if (t.dataset.run) { const c = cmdById(t.dataset.run); if (!canRun(c)) return toast(`${c.name} needs ${cmdRank(c)}`, "Change who can use it in Customize.", "lock"); return openRunner(c.id, { players: t.dataset.pl ? t.dataset.pl.split(",").map(Number) : [] }); }
    if (t.dataset.pban) return openPlayer(+t.dataset.pban, "ban");
    if (t.dataset.player) return openPlayer(+t.dataset.player);
    if (t.dataset.server) return openServer(t.dataset.server);
    if (t.dataset.go) location.hash = t.dataset.go;
  });
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); if ($("#app").hidden) return; return modalState?.palette ? closeModal() : openPalette(); }
    if (e.key === "Escape" && modalState) { e.preventDefault(); closeModal(); }
    if (e.key === "/" && !modalState && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !$("#app").hidden) { e.preventDefault(); openPalette(); }
  });
  $("#open-palette").onclick = openPalette;
  $("#theme-toggle").onclick = () => { S.theme = S.theme === "dark" ? "light" : "dark"; save(); applyLook(); syncThemeBtn(); if (current() === "customize") render(); };
  function syncThemeBtn() { const b = $("#theme-toggle"); b.innerHTML = ic(S.theme === "dark" ? "sun" : "moon"); b.setAttribute("aria-label", S.theme === "dark" ? "Switch to light mode" : "Switch to dark mode"); paint(); }
  $("#mobile-search").onclick = openPalette;

  // ---------- live simulation ----------
  setInterval(() => {
    if ($("#app").hidden) return;
    D.games.forEach((g) => {
      const ss = D.servers[g.id];
      const s = D.pick(ss);
      const r = D.rand();
      if (r < 0.45 && !s.locked && s.players.length + s.staff.length < s.max) { const p = D.makePlayer(g.id, s.id, { bad: D.rand() < 0.03 }); p.joined = now(); p.fresh = true; s.players.push(p.id); }
      else if (r < 0.85 && s.players.length > 4) { const id = D.pick(s.players); if (!D.reports.some((x) => x.against === id && x.status === "open")) { const p = P(id); s.players = s.players.filter((x) => x !== id); p.server = null; p.lastSeen = now(); } }
    });
    playerHist.push(totalOnline()); playerHist.shift();
    if (D.rand() < 0.07) { const r = D.makeReport(S.game, 0); discordPost("reports", `New report: @${P(r.against).user}`, [`"${r.reason}"`, `Server: ${serverById(r.server).name}`]); if (S.notifyReports) toast(`New report on @${P(r.against).user}`, `"${r.reason}" in ${serverById(r.server).name}`, "flag"); }
    if (D.rand() < 0.06) { const who = D.pick(D.staff.filter((x) => x.online && !x.me)); postChat(who.name, D.pick(D.staffReplies)); }
    if (["home", "servers", "reports"].includes(current()) && Date.now() - enteredAt > 1200) refresh(); else drawNav();
    paint();
  }, 3500);
  setInterval(() => Object.values(D.servers).flat().forEach((s) => s.uptime++), MIN);

  // ---------- onboarding ----------
  const ob = { step: 0, signed: false, install: 0, dir: null, first: true };
  function startOnboarding() {
    closeModal();
    ob.step = 0; ob.signed = false; ob.install = 0; ob.first = true; ob.dir = null;
    $("#onboarding").classList.remove("leaving");
    $("#app").hidden = true; $("#onboarding").hidden = false;
    drawOb();
  }
  function drawOb() {
    const total = 6;
    const sample = Object.values(D.players).find((p) => p.server && p.accountAge > 900) || P(1);
    const logo = `<div class="ob-logo"><span class="brand-mark"></span>Admin Hub<span class="ob-by">by RUSHED</span></div>`;
    const dots = `<div class="ob-dots" aria-hidden="true">${Array.from({ length: total + 1 }, (_, i) => `<i class="${i === ob.step ? "on" : ""}"></i>`).join("")}</div>`;
    const steps = [
      () => ({ body: `${logo}<h1 class="ob-title">Run your game from anywhere.</h1><p class="ob-sub">Set up takes about a minute.</p>
          <div class="ob-preview"><div class="pcard"><div class="pcard-head">${av(sample.look, "av-lg")}<div class="grow"><b>${esc(sample.display)}</b><span class="sub">@${esc(sample.user)}</span></div>${ic("x")}</div>
          <div class="ptiles"><div class="ptile"><small>Playtime</small><b>Just joined</b></div><div class="ptile"><small>Account age</small><b>${ageStr(sample.accountAge)}</b></div><div class="ptile"><small>Visits</small><b>${sample.visits}</b></div></div>
          <div class="alist"><div class="aitem">${ic("log-out")}Kick</div><div class="aitem">${ic("ban")}Ban</div></div></div></div>`,
        btn: "Get Started", fine: "Prototype with sample data. Nothing connects to Roblox." }),
      () => ({ body: `${logo}<h2 style="margin-top:28px">Sign in with Roblox</h2><p>Staff sign in with their Roblox account, so the panel never sees a password.</p>
          ${ob.signed ? `<div class="choice" aria-pressed="true" style="margin-top:12px"><span class="ico">${avatarSvg(ME.look)}</span><div><b>${esc(ME.name)}</b><span>Signed in. Head Admin in 2 games.</span></div></div>`
          : `<button class="btn btn-pill btn-roblox" id="obsign" style="margin-top:12px">${ic("square")}Sign in with Roblox</button>`}`,
        btn: "Continue", disabled: !ob.signed }),
      () => ({ body: `${logo}<h2 style="margin-top:28px">Pick a game</h2><p>Games you own or manage. You can switch any time.</p>
          <div class="choice-list">${D.games.map((g, i) => `<button class="choice" data-obg="${g.id}" aria-pressed="${S.game === g.id}"><span class="ico" style="background:linear-gradient(135deg,${i ? "#00a3ff,#6c47ff" : "#ffb800,#ff3d5e"});font-weight:800">${g.name.split(" ").map((w) => w[0]).join("")}</span><div><b>${esc(g.name)}</b><span>${D.servers[g.id].length} live servers, ${g.version}</span></div></button>`).join("")}</div>`,
        btn: "Continue" }),
      () => ({ body: `${logo}<h2 style="margin-top:28px">How does it connect?</h2><p>Use our module, or keep the admin panel you already have.</p>
          <div class="choice-list">${[["hub", "Admin Hub module", "In-game commands plus the web panel", "boxes"], ["bridge", "My own admin panel", "Keep your panel; the Bridge connects it", "puzzle"]].map(([k, l, s, i]) => `<button class="choice" data-obe="${k}" aria-pressed="${S.edition === k}"><span class="ico">${ic(i)}</span><div><b>${l}</b><span>${s}</span></div></button>`).join("")}</div>`,
        btn: "Continue" }),
      () => {
        const items = S.edition === "bridge"
          ? [`Checking you own ${game().name}`, "Adding the Bridge module to ServerScriptService", "Creating your adapter script", "Connecting live servers"]
          : [`Checking you own ${game().name}`, "Adding the Admin Hub module to ServerScriptService", "Setting up roles from your group", "Connecting live servers"];
        const done = ob.install >= items.length;
        return { body: `${logo}<h2 style="margin-top:28px">${done ? "Installed" : "Install with one click"}</h2><p>${done ? "Your game is connected." : `Adds Admin Hub to ${esc(game().name)}.`}</p>
          <ul class="install-list">${items.map((t, i) => `<li class="${i < ob.install ? "done" : i === ob.install && ob.running ? "run" : ""} ${i === ob.install - 1 && ob.justTicked ? "just" : ""}"><span class="st">${i < ob.install ? ic("check") : ""}</span>${esc(t)}</li>`).join("")}</ul>`,
          btn: done ? "Continue" : ob.running ? "Installing..." : "Install", disabled: !!ob.running, install: !done };
      },
      () => ({ body: `${logo}<h2 style="margin-top:28px">Make it yours</h2><p>Pick an accent color. Change it later in Customize.</p>
          <div class="swatches" style="justify-content:center">${["#6c47ff", "#ff3d5e", "#ff8a00", "#ffb800", "#12b886", "#00a3ff", "#e64bd1", "#161827"].map((c) => `<button class="swatch" style="background:${c};width:42px;height:42px" data-oba="${c}" aria-label="Accent ${c}" aria-pressed="${S.accent === c}"></button>`).join("")}</div>
          <div class="preview-card" style="justify-content:center;margin-top:8px"><button class="btn btn-accent">${ic("ban")}Ban</button><span class="pill pill-accent">Head Admin</span><span class="qi">${ic("zap")}</span></div>`,
        btn: "Continue" }),
      () => ({ body: `${logo}<h1 class="ob-title">You're all set.</h1><p class="ob-sub">Here's your setup.</p>
          <div class="choice-list"><div class="choice"><span class="ico">${ic("gamepad-2")}</span><div><b>${esc(game().name)}</b><span>${servers().length} live servers</span></div></div>
          <div class="choice"><span class="ico">${ic("plug")}</span><div><b>${esc(edLong[S.edition])}</b><span>${S.edition === "bridge" ? "Adapter ready" : "Roles set up from your group"}</span></div></div>
          <div class="choice"><span class="ico" style="background:var(--accent)"></span><div><b>Accent color</b><span>${esc(S.accent)}</span></div></div></div>`,
        btn: "Open panel" }),
    ];
    const s = steps[ob.step]();
    $("#onboarding").innerHTML = `<div class="ob-card ${ob.first ? "first" : ""}">
      <div class="ob-top">${ob.step ? `<button class="icon-btn" id="obback" aria-label="Back">${ic("chevron-left")}</button>` : "<span></span>"}<button class="icon-btn" id="obskip" aria-label="Skip onboarding">${ic("x")}</button></div>
      <div class="ob-body">${s.body}</div>
      <div class="ob-foot"><button class="btn btn-accent btn-pill" id="obnext" ${s.disabled ? "disabled" : ""}>${s.btn}</button>${dots}${s.fine ? `<p class="ob-fine">${s.fine}</p>` : ""}</div></div>`;
    paint();
    if (ob.dir) { const body = $(".ob-body"); [...body.children].forEach((el, i) => el.style.setProperty("--i", i)); body.classList.add(ob.dir === "back" ? "slide-back" : "slide-fwd"); }
    ob.first = false; ob.dir = null; ob.justTicked = false;
    $("#obback")?.addEventListener("click", () => { ob.step--; ob.dir = "back"; drawOb(); });
    $("#obskip").onclick = finishOb;
    $("#obsign")?.addEventListener("click", () => { ob.signed = true; drawOb(); });
    $$("[data-obg]").forEach((b) => (b.onclick = () => { S.game = b.dataset.obg; drawOb(); }));
    $$("[data-obe]").forEach((b) => (b.onclick = () => { S.edition = b.dataset.obe; ob.install = 0; drawOb(); }));
    $$("[data-oba]").forEach((b) => (b.onclick = () => { S.accent = b.dataset.oba; applyLook(); drawOb(); }));
    $("#obnext").onclick = () => {
      if (s.install) {
        ob.running = true; drawOb();
        const n = S.edition === "bridge" ? 4 : 5;
        const tick = () => { ob.install++; ob.justTicked = true; if (ob.install >= n) ob.running = false; drawOb(); if (ob.install < n) setTimeout(tick, 650); };
        setTimeout(tick, 650);
        return;
      }
      if (ob.step === steps.length - 1) return finishOb();
      ob.step++; ob.dir = "fwd"; drawOb();
      $("#obnext")?.focus();
    };
  }
  function finishOb() {
    S.onboarded = true; save(); applyLook();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    $("#onboarding").classList.add("leaving");
    setTimeout(() => {
      $("#onboarding").hidden = true; $("#onboarding").classList.remove("leaving");
      $("#app").hidden = false; $("#app").classList.remove("app-in"); void $("#app").offsetWidth; $("#app").classList.add("app-in");
      openApp();
    }, reduce ? 0 : 280);
  }
  function openApp() {
    $("#game-select").value = S.game; $("#edition-select").value = S.edition;
    if (location.hash !== "#home") location.hash = "home"; else render();
    toast(`Welcome, ${ME.name}`, "Sample data only. Use Search (or Ctrl K) to find players and run commands.", "sparkles");
  }

  // ---------- boot ----------
  $("#game-select").innerHTML = D.games.map((g) => `<option value="${g.id}">${esc(g.name)}</option>`).join("");
  $("#game-select").value = S.game;
  $("#game-select").onchange = (e) => { S.game = e.target.value; save(); closeModal(); render(); };
  $("#edition-select").value = S.edition;
  $("#edition-select").onchange = (e) => { S.edition = e.target.value; save(); toast(`Now connected through ${edLong[S.edition]}`, S.edition === "bridge" ? "Commands go to the Bridge and your adapter." : "Commands run in game through the Admin Hub module.", "plug"); render(); };
  applyLook(); syncThemeBtn();
  if (S.onboarded) { $("#app").hidden = false; render(); } else startOnboarding();
})();
