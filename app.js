/* Flare Web Panel prototype (Exe 6 style). Everything runs on sample data in the browser. */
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
    onboarded: false, accent: "#2f45ff", theme: "dark", density: "comfortable", game: "pd", edition: "exe6",
    favorites: ["kick", "ban", "warn", "announce", "teleport", "speed", "freeze", "countdown"],
    custom: [], overrides: {}, perms: null, panelName: "Flare Web Panel", notifyReports: true, showDots: true,
  };
  let S = { ...defaults };
  try { S = { ...defaults, ...JSON.parse(localStorage.getItem("fwp2") || "{}") }; } catch { /* storage unavailable */ }
  if (!S.perms) S.perms = JSON.parse(JSON.stringify(D.defaultPerms));
  const save = () => { try { localStorage.setItem("fwp2", JSON.stringify(S)); } catch { /* storage unavailable */ } };

  const ME = D.staffBy("DemoAdmin");
  const editions = { exe7: "Exe 7", exe6: "Exe 6", bridge: "Bridge" };
  const edLong = { exe7: "Exe 7", exe6: "Exe 6", bridge: "Bridge + custom panel" };
  const viaLine = () => (S.edition === "bridge" ? "Sent to the Bridge module; your adapter ran it in your own panel." : `Ran as an ${editions[S.edition]} command with your ${editions[S.edition]} role.`);

  function applyLook() {
    const r = document.documentElement;
    r.style.setProperty("--accent", S.accent);
    const hex = S.accent.replace("#", "");
    const [R, G, B] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const lum = (0.299 * R + 0.587 * G + 0.114 * B) / 255;
    r.style.setProperty("--accent-ink", lum > 0.62 ? "#111" : "#fff");
    r.dataset.theme = S.theme;
    r.dataset.density = S.density;
    $("#panel-name").textContent = S.panelName || "Flare Web Panel";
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

  // ---------- player card (Exe 6 style) ----------
  function openPlayer(id, page = "main") {
    const st = { id, page, dur: "1 day", alts: false, universe: true };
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
        <div class="field"><label for="f-reason">Reason</label><input class="input" id="f-reason" placeholder="Type here..." autocomplete="off" autofocus><small>Shown to the player when they try to join.</small></div>
        <div class="field"><label for="f-note">Moderator note</label><textarea class="input" id="f-note" placeholder="Only staff can see this"></textarea></div>
        <div class="field"><span class="lbl">Duration</span><div class="dur-grid">${durs.map((d) => `<button type="button" data-dur="${d}" aria-pressed="${st.dur === d}" ${d === "Permanent" && !hasPerm("permban") ? "disabled title='Your role cannot give permanent bans'" : ""}>${d}</button>`).join("")}</div></div>
        <div class="field"><label for="f-ev">Evidence</label><input class="input" id="f-ev" placeholder="Link to a clip or screenshot" autocomplete="off"></div>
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
      if (a === "spectate") { log("Spectate", p.user, "", serverById(p.server)?.name); toast(`Spectating @${p.user}`, "Opens their view in your Roblox client when you're in game."); return; }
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
        <div class="info-row plain">${ic(S.edition === "bridge" ? "puzzle" : "plug")}<span class="muted">${S.edition === "bridge" ? `Runs through your adapter${c.runs ? ` as "${esc(c.runs)}"` : ""}.` : `Runs as ${editions[S.edition]} command <b>${esc(c.runs || c.id)}</b>.`}</span></div>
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
      execute(c, st.players.map(P), vals);
      closeModal();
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
    { sep: "Overview" }, { id: "home", label: "Home", icon: "house" }, { id: "servers", label: "Servers", icon: "server" },
    { sep: "Moderation" }, { id: "people", label: "People", icon: "users" }, { id: "reports", label: "Reports", icon: "flag", count: () => openReports().length || "" },
    { id: "bans", label: "Bans", icon: "ban" }, { id: "activity", label: "Activities", icon: "activity" },
    { sep: "Tools" }, { id: "commands", label: "Commands", icon: "terminal" }, { id: "announce", label: "Announcements", icon: "megaphone" }, { id: "team", label: "Team Connect", icon: "messages-square" },
    { sep: "Settings" }, { id: "customize", label: "Customize", icon: "palette" }, { id: "connection", label: "Game connection", icon: "plug" },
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
      <section class="tile span-5">
        <div class="tile-head"><h3>${ic("users-round")}Staff online</h3><a class="btn btn-sm btn-ghost" href="#team">Team Connect</a></div>
        <div class="list">${staffOn.map((s) => { const sv = servers().find((x) => x.staff.includes(s.name)); return `<div class="row-item">${av(s.look)}<div class="grow"><b>${esc(s.name)}${s.me ? " (you)" : ""}</b><span class="sub">${sv ? `In ${esc(sv.name)}` : s.me ? "On the web panel" : "In another game"}</span></div><span class="pill ${s.me ? "pill-accent" : ""}">${esc(s.rank)}</span></div>`; }).join("")}</div>
      </section>
    </div>`;
  };

  views.servers = () => {
    const ss = servers();
    view.innerHTML = `${viewHead("Servers", `${totalOnline()} players across ${ss.length} live servers. Every dot is a player; select a server to manage it.`, `<button class="btn" data-run="announce">${ic("megaphone")}Message all servers</button>`)}
      <div class="server-grid">${ss.map((s) => {
        const count = s.players.length + s.staff.length;
        const rep = s.players.some(reported);
        let dots = "";
        if (S.showDots) {
          s.staff.forEach(() => (dots += `<i class="dot staff"></i>`));
          s.players.forEach((id) => (dots += `<i class="dot ${reported(id) ? "flag" : "on"} ${P(id).fresh ? "new" : ""}"></i>`));
          for (let k = count; k < s.max; k++) dots += `<i class="dot"></i>`;
        }
        return `<button class="server ${rep ? "rep" : ""}" data-server="${s.id}" aria-label="${esc(s.name)}, ${count} of ${s.max} players${rep ? ", has a reported player" : ""}">
          <div class="server-top"><span class="server-name">${esc(s.name)}</span><span class="server-count">${count}<small>/${s.max}</small></span></div>
          ${S.showDots ? `<div class="dots" aria-hidden="true">${dots}</div>` : `<div style="height:6px;background:var(--tile-2);border-radius:9px;overflow:hidden"><div style="height:100%;width:${(count / s.max) * 100}%;background:var(--accent)"></div></div>`}
          <div class="server-meta"><span>Up ${mins(s.uptime)}</span><span>${s.locked ? "Locked" : count >= s.max ? "Full" : rep ? "Reported" : s.staff.length ? "Staff here" : ""}</span></div>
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
    view.innerHTML = `${viewHead("Commands", `Every ${editions[S.edition]} command as a button. Star the ones you use most to pin them on Home. Press Ctrl K anywhere to run one by typing.`, `<button class="btn btn-accent" id="newcmd">${ic("plus")}Custom command</button>`)}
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
    const swatches = ["#2f45ff", "#7c4dff", "#e5484d", "#ff7a1a", "#f5b640", "#30a46c", "#12a5c7", "#e93d82", "#f2f3f5"];
    const ranksDesc = D.ranks.slice().reverse();
    const fromExe = S.edition !== "bridge";
    view.innerHTML = `${viewHead("Customize", "Make the panel yours. Changes save in this browser and apply instantly.")}
      <div class="bento">
        <section class="tile span-6"><div class="tile-head"><h3>${ic("palette")}Appearance</h3></div>
          <div class="field"><span class="lbl">Accent color</span><div class="swatches">${swatches.map((c) => `<button class="swatch" style="background:${c}" data-acc="${c}" aria-label="Accent ${c}" aria-pressed="${S.accent.toLowerCase() === c}"></button>`).join("")}<input type="color" class="swatch-custom" id="accc" value="${S.accent}" aria-label="Custom accent color"></div></div>
          <div class="field"><span class="lbl">Theme</span><div class="seg" role="group"><button data-theme-set="dark" aria-pressed="${S.theme === "dark"}">Dark</button><button data-theme-set="midnight" aria-pressed="${S.theme === "midnight"}">Midnight</button></div></div>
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
        <section class="tile span-12"><div class="tile-head"><h3>${ic("key-round")}Roles and permissions</h3>${fromExe ? `<span class="pill pill-accent">${ic("refresh-cw")}Synced with ${editions[S.edition]} roles</span>` : ""}</div>
          <div class="table-wrap" style="border:0;background:transparent"><table class="perm-table"><thead><tr><th>Permission</th>${ranksDesc.map((r) => `<th>${esc(r)}</th>`).join("")}</tr></thead><tbody>
            ${D.permissions.map((pm) => `<tr><td>${esc(pm.label)}</td>${ranksDesc.map((r) => `<td><input type="checkbox" data-perm="${pm.id}" data-rank="${esc(r)}" ${(S.perms[r] || []).includes(pm.id) ? "checked" : ""} ${r === "Owner" || !hasPerm("staff") ? "disabled" : ""} aria-label="${esc(r)}: ${esc(pm.label)}"></td>`).join("")}</tr>`).join("")}
          </tbody></table></div>
          <p class="faint" style="font-size:12.5px">${fromExe ? `Changes here update the roles in ${editions[S.edition]}, so in-game and web permissions always match.` : "The Bridge also asks your own panel for each staff member's rank before running anything."}</p>
        </section>
        <section class="tile span-7"><div class="tile-head"><h3>${ic("terminal")}Commands</h3><span class="muted" style="font-size:12.5px">Who can use each one</span></div>
          <div class="table-wrap" style="border:0;background:transparent;max-height:420px;overflow-y:auto"><table><thead><tr><th>Command</th><th>Minimum role</th><th class="right">On</th></tr></thead><tbody>
            ${allCommands().map((c) => `<tr><td><span style="display:inline-flex;gap:10px;align-items:center">${ic(c.icon)}<b>${esc(c.name)}</b>${c.custom ? `<span class="pill pill-accent">Custom</span>` : ""}</span></td><td><select class="input" style="padding:6px 8px;width:auto" data-crank="${c.id}" aria-label="Minimum role for ${esc(c.name)}">${D.ranks.map((r) => `<option ${r === cmdRank(c) ? "selected" : ""}>${r}</option>`).join("")}</select></td><td class="right"><label class="switch"><input type="checkbox" data-con="${c.id}" ${cmdOn(c) ? "checked" : ""} aria-label="${esc(c.name)} on"><span></span></label></td></tr>`).join("")}
          </tbody></table></div>
        </section>
        <section class="tile span-5"><div class="tile-head"><h3>${ic("sparkles")}Custom commands</h3><button class="btn btn-sm btn-accent" id="newcmd2">${ic("plus")}New</button></div>
          <p class="muted">Build your own command buttons with Player, Slider, Text and Choice parameters, like ${S.edition === "bridge" ? "your adapter actions" : `Exe 6 custom commands`}.</p>
          <div class="list">${allCommands().filter((c) => c.custom).map((c) => `<div class="row-item"><span class="qi">${ic(c.icon)}</span><div class="grow"><b>${esc(c.name)}</b><span class="sub">${c.params.map((x) => x.type).join(", ") || "No parameters"}, runs "${esc(c.runs || c.id)}"</span></div>${S.custom.includes(c) ? `<button class="icon-btn" data-delcmd="${c.id}" aria-label="Delete ${esc(c.name)}">${ic("trash-2")}</button>` : ""}</div>`).join("")}</div>
        </section>
      </div>`;
    const setAccent = (c) => { S.accent = c; save(); applyLook(); $$("[data-acc]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.acc === c.toLowerCase())); };
    $$("[data-acc]").forEach((b) => (b.onclick = () => { setAccent(b.dataset.acc); $("#accc").value = b.dataset.acc; }));
    $("#accc").oninput = (e) => setAccent(e.target.value);
    $$("[data-theme-set]").forEach((b) => (b.onclick = () => { S.theme = b.dataset.themeSet; save(); applyLook(); render(); }));
    $$("[data-dens]").forEach((b) => (b.onclick = () => { S.density = b.dataset.dens; save(); applyLook(); render(); }));
    $("#pname").oninput = (e) => { S.panelName = e.target.value; save(); applyLook(); };
    $("#optrep").onchange = (e) => { S.notifyReports = e.target.checked; save(); };
    $("#optdots").onchange = (e) => { S.showDots = e.target.checked; save(); };
    $("#replay").onclick = () => startOnboarding();
    $("#reset").onclick = () => confirmBox("Reset the demo?", "Your accent, roles, quick commands and custom commands go back to the defaults.", "Reset", () => { try { localStorage.removeItem("fwp2"); } catch { /* ignore */ } location.hash = ""; location.reload(); });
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
        <div class="field"><label for="br">Runs</label><input class="input" id="br" value="${esc(st.runs)}" placeholder="${S.edition === "bridge" ? "givePet (adapter action)" : "GivePet (Exe custom command)"}" autocomplete="off"></div></div>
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
    const e = S.edition, exe = e !== "bridge";
    view.innerHTML = `${viewHead("Game connection", `How ${esc(game().name)} talks to the web panel. Switch the plug menu at the top to compare Exe 7, Exe 6 and the Bridge.`)}
      <div class="bento">
        <section class="tile span-12"><div class="stat-row">
          <div class="stat"><small>Status</small><b style="font-size:18px;display:flex;align-items:center;gap:8px"><span class="live-dot"></span>Connected</b></div>
          <div class="stat"><small>Servers reporting</small><b>${servers().length}/${servers().length}</b></div>
          <div class="stat"><small>Command delivery</small><b style="font-size:18px">Under 1 second</b></div>
          <div class="stat"><small>Through</small><b style="font-size:18px">${esc(edLong[e])}</b></div>
        </div></section>
        <section class="tile span-6"><div class="tile-head"><h3>${ic("list-checks")}${exe ? `Setup with ${editions[e]}` : "Setup with the Bridge module"}</h3></div>
          <ol class="steps">${exe ? `
            <li><div><b>Open ${editions[e]} in Studio</b><br><span class="muted">Click the ${editions[e]} plugin. On the floating panel, choose Apps.</span></div></li>
            <li><div><b>Turn on Flare Web Panel</b><br><span class="muted">One click. It checks you own the game, then adds the web panel to your ${editions[e]} install.</span></div></li>
            <li><div><b>Publish the game</b><br><span class="muted">New servers connect on their own. Your ${editions[e]} roles show up under Customize.</span></div></li>` : `
            <li><div><b>Insert the Bridge module</b><br><span class="muted">Drop it into ServerScriptService. It works like a plugin and doesn't change your game.</span></div></li>
            <li><div><b>Fill in the adapter</b><br><span class="muted">Tell the Bridge which function in your own panel handles each command, like the example.</span></div></li>
            <li><div><b>Paste your game key and publish</b><br><span class="muted">New servers connect on their own. Commands you don't map stay hidden on the website.</span></div></li>`}</ol>
          <div class="field"><span class="lbl">Game key</span><div class="btn-row" style="flex-wrap:nowrap"><input class="input" id="gkey" value="fwp_live_••••••••••••7Q2a" readonly aria-label="Game key"><button class="btn" id="copyk">${ic("copy")}Copy</button><button class="btn" id="regen">${ic("refresh-cw")}New key</button></div><small>Keep this secret. Anyone with it can send commands to your servers.</small></div>
        </section>
        <section class="tile span-6"><div class="tile-head"><h3>${ic("code-xml")}${exe ? `${editions[e]} settings` : "Adapter for your own panel"}</h3></div>
          ${exe ? `<pre><span class="c">-- Added for you by ${editions[e]} Apps</span>
WebPanel = {
  Enabled = <span class="k">true</span>,
  GameKey = <span class="s">"fwp_live_••••••••"</span>,
  UseExeRoles = <span class="k">true</span>,
  ShareCustomCommands = <span class="k">true</span>,
}</pre><p class="muted">Every web action runs as a normal ${editions[e]} command, so your roles, logs and custom commands keep working. Custom commands you make in ${editions[e]} appear as buttons here.</p>`
          : `<pre><span class="c">-- Adapter for your own admin panel</span>
<span class="k">local</span> Bridge = require(script.Parent.FlareBridge)
<span class="k">local</span> MyPanel = require(script.Parent.MyAdmin)

Bridge.setup({
  gameKey = <span class="s">"fwp_live_••••••••"</span>,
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
    $("#copyk").onclick = async () => { try { await navigator.clipboard.writeText("fwp_live_demo_key_7Q2a"); toast("Game key copied", "This is a demo key and won't connect anything.", "copy"); } catch { toast("Couldn't copy here", "Select the key and copy it yourself.", "info"); } };
    $("#regen").onclick = () => confirmBox("Make a new game key?", "The old key stops working straight away. You'll need to paste the new one into your game and publish again.", "Make new key", () => { log("New game key", "", "", ""); toast("New game key made", "Paste it into your game and publish.", "key-round"); });
  };

  views.more = () => {
    view.innerHTML = `${viewHead("More", "")}<section class="tile"><div class="more-list">${nav.filter((n) => !n.sep && !tabs.some((t) => t.id === n.id)).map((n) => `<a href="#${n.id}">${ic(n.icon)}${n.label}${n.count && n.count() ? `<span class="count">${n.count()}</span>` : ""}<i data-lucide="chevron-right" class="chev"></i></a>`).join("")}</div></section>`;
  };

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
    if (D.rand() < 0.07) { const r = D.makeReport(S.game, 0); if (S.notifyReports) toast(`New report on @${P(r.against).user}`, `"${r.reason}" in ${serverById(r.server).name}`, "flag"); }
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
    const logo = `<div class="ob-logo"><span class="brand-mark"></span>Flare Web Panel</div>`;
    const dots = `<div class="ob-dots" aria-hidden="true">${Array.from({ length: total + 1 }, (_, i) => `<i class="${i === ob.step ? "on" : ""}"></i>`).join("")}</div>`;
    const steps = [
      () => ({ body: `${logo}<div class="ob-script">onboarding</div>
          <div class="ob-preview"><div class="pcard"><div class="pcard-head">${av(sample.look, "av-lg")}<div class="grow"><b>${esc(sample.display)}</b><span class="sub">@${esc(sample.user)}</span></div>${ic("x")}</div>
          <div class="ptiles"><div class="ptile"><small>Playtime</small><b>Just joined</b></div><div class="ptile"><small>Account age</small><b>${ageStr(sample.accountAge)}</b></div><div class="ptile"><small>Visits</small><b>${sample.visits}</b></div></div>
          <div class="alist"><div class="aitem">${ic("log-out")}Kick</div><div class="aitem">${ic("ban")}Ban</div></div></div></div>`,
        btn: "Get Started", fine: "Prototype with sample data. Nothing connects to Roblox." }),
      () => ({ body: `${logo}<h2 style="margin-top:28px">Sign in with Roblox</h2><p>Staff sign in with their Roblox account, so the panel never sees a password.</p>
          ${ob.signed ? `<div class="choice" aria-pressed="true" style="margin-top:12px"><span class="ico">${avatarSvg(ME.look)}</span><div><b>${esc(ME.name)}</b><span>Signed in. Head Admin in 2 games.</span></div></div>`
          : `<button class="btn btn-pill" id="obsign" style="background:#fff;color:#111;margin-top:12px">${ic("square")}Sign in with Roblox</button>`}`,
        btn: "Continue", disabled: !ob.signed }),
      () => ({ body: `${logo}<h2 style="margin-top:28px">Pick a game</h2><p>Games you own or manage. You can switch any time.</p>
          <div class="choice-list">${D.games.map((g, i) => `<button class="choice" data-obg="${g.id}" aria-pressed="${S.game === g.id}"><span class="ico" style="background:linear-gradient(135deg,${i ? "#12a5c7,#2f45ff" : "#ff7a1a,#e5484d"});font-weight:800">${g.name.split(" ").map((w) => w[0]).join("")}</span><div><b>${esc(g.name)}</b><span>${D.servers[g.id].length} live servers, ${g.version}</span></div></button>`).join("")}</div>`,
        btn: "Continue" }),
      () => ({ body: `${logo}<h2 style="margin-top:28px">How does it connect?</h2><p>Use the admin panel you already have, or your own.</p>
          <div class="choice-list">${[["exe7", "Exe 7", "Turn it on from Exe 7 Apps", "sparkles"], ["exe6", "Exe 6", "Turn it on from Exe 6 Apps", "hexagon"], ["bridge", "My own panel", "Add the Bridge module and an adapter", "puzzle"]].map(([k, l, s, i]) => `<button class="choice" data-obe="${k}" aria-pressed="${S.edition === k}"><span class="ico">${ic(i)}</span><div><b>${l}</b><span>${s}</span></div></button>`).join("")}</div>`,
        btn: "Continue" }),
      () => {
        const items = S.edition === "bridge"
          ? [`Checking you own ${game().name}`, "Adding the Bridge module to ServerScriptService", "Creating your adapter script", "Connecting live servers"]
          : [`Checking you own ${game().name}`, `Finding ${editions[S.edition]} in your game`, `Turning on the web panel in ${editions[S.edition]}`, `Importing ${editions[S.edition]} roles and custom commands`, "Connecting live servers"];
        const done = ob.install >= items.length;
        return { body: `${logo}<h2 style="margin-top:28px">${done ? "Installed" : "Install with one click"}</h2><p>${done ? "Your game is connected." : `Adds Flare Web Panel to ${esc(game().name)}.`}</p>
          <ul class="install-list">${items.map((t, i) => `<li class="${i < ob.install ? "done" : i === ob.install && ob.running ? "run" : ""} ${i === ob.install - 1 && ob.justTicked ? "just" : ""}"><span class="st">${i < ob.install ? ic("check") : ""}</span>${esc(t)}</li>`).join("")}</ul>`,
          btn: done ? "Continue" : ob.running ? "Installing..." : "Install", disabled: !!ob.running, install: !done };
      },
      () => ({ body: `${logo}<h2 style="margin-top:28px">Make it yours</h2><p>Pick an accent color. Change it later in Customize.</p>
          <div class="swatches" style="justify-content:center">${["#2f45ff", "#7c4dff", "#e5484d", "#ff7a1a", "#f5b640", "#30a46c", "#12a5c7", "#e93d82"].map((c) => `<button class="swatch" style="background:${c};width:42px;height:42px" data-oba="${c}" aria-label="Accent ${c}" aria-pressed="${S.accent === c}"></button>`).join("")}</div>
          <div class="preview-card" style="justify-content:center;margin-top:8px"><button class="btn btn-accent">${ic("ban")}Ban</button><span class="pill pill-accent">Head Admin</span><span class="qi">${ic("zap")}</span></div>`,
        btn: "Continue" }),
      () => ({ body: `${logo}<div class="ob-script" style="margin-top:20px">all set</div><p>Here's your setup.</p>
          <div class="choice-list"><div class="choice"><span class="ico">${ic("gamepad-2")}</span><div><b>${esc(game().name)}</b><span>${servers().length} live servers</span></div></div>
          <div class="choice"><span class="ico">${ic("plug")}</span><div><b>${esc(edLong[S.edition])}</b><span>${S.edition === "bridge" ? "Adapter ready" : `${editions[S.edition]} roles imported`}</span></div></div>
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
  $("#edition-select").onchange = (e) => { S.edition = e.target.value; save(); toast(`Now connected through ${edLong[S.edition]}`, S.edition === "bridge" ? "Commands go to the Bridge and your adapter." : `Commands run as ${editions[S.edition]} commands with ${editions[S.edition]} roles.`, "plug"); render(); };
  applyLook();
  if (S.onboarded) { $("#app").hidden = false; render(); } else startOnboarding();
})();
