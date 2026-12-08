/* Admin Hub by RUSHED: real web panel. Talks to the Admin Hub API; no sample data. */
{
  // if the browser kept an old copy of this page, load the new one
  (async () => {
    try {
      const mine = (document.querySelector('script[src*="app.js"]')?.getAttribute("src") || "").split("?v=")[1];
      const page = await fetch(location.pathname, { cache: "no-store" }).then((r) => r.text());
      const live = (page.match(/app\.js\?v=(\d+)/) || [])[1];
      if (live && live !== mine && !sessionStorage.getItem("ah-reloaded-" + live)) { sessionStorage.setItem("ah-reloaded-" + live, "1"); location.reload(); }
    } catch { /* offline: keep going */ }
  })();
  const API = window.ADMIN_HUB.api;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ic = (n) => `<i data-lucide="${n}"></i>`;
  const paint = () => { try { window.lucide && window.lucide.createIcons(); } catch { /* decorative */ } };
  const ago = (t) => { const s = Math.round((Date.now() - new Date(t)) / 1000); if (s < 60) return "just now"; const m = Math.round(s / 60); if (m < 60) return `${m} min ago`; const h = Math.round(m / 60); return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`; };
  const mins = (sec) => { const m = Math.round((sec || 0) / 60); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`; };
  const ROLES = ["Trial Moderator", "Moderator", "Admin", "Head Admin", "Owner"];
  const power = (r) => (r ? ROLES.indexOf(r) + 1 : 0);
  const store = { get: (k) => { try { return localStorage.getItem("ah-" + k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem("ah-" + k) : localStorage.setItem("ah-" + k, v); } catch { /* ignore */ } } };

  // ---------- theme ----------
  const theme = () => store.get("theme") || "light";
  const applyTheme = () => { document.documentElement.dataset.theme = theme(); const b = $("#theme-toggle"); if (b) { b.innerHTML = ic(theme() === "dark" ? "sun" : "moon"); paint(); } };
  applyTheme();

  // ---------- session ----------
  const hash = new URLSearchParams(location.hash.slice(1));
  if (hash.get("session")) { store.set("session", hash.get("session")); history.replaceState(null, "", location.pathname); }
  let session = store.get("session");

  async function call(path, opts = {}) {
    const r = await fetch(API + path, { ...opts, headers: { "content-type": "application/json", ...(session ? { authorization: `Bearer ${session}` } : {}), ...(opts.headers || {}) } });
    const body = await r.json().catch(() => ({}));
    if (r.status === 401) { store.set("session", null); session = null; showSignIn(); throw new Error("Please sign in again"); }
    if (!r.ok) throw new Error(body.error || `Request failed (${r.status})`);
    return body;
  }

  // ---------- toasts & modal ----------
  function toast(msg, sub, icon = "check-circle-2") {
    const el = document.createElement("div");
    el.className = "toast";
    el.innerHTML = `${ic(icon)}<div>${esc(msg)}${sub ? `<small>${esc(sub)}</small>` : ""}</div>`;
    $("#toasts").appendChild(el); paint();
    setTimeout(() => { el.classList.add("out"); setTimeout(() => el.remove(), 260); }, 4500);
  }
  const modalRoot = $("#modal-root");
  function modal(html, mount, cls = "") {
    modalRoot.innerHTML = `<div class="modal-wrap"><div class="modal ${cls}" role="dialog" aria-modal="true">${html}</div></div>`;
    const m = $(".modal", modalRoot);
    $(".modal-wrap", modalRoot).addEventListener("mousedown", (e) => { if (e.target.classList.contains("modal-wrap")) closeModal(); });
    $$("[data-close]", m).forEach((b) => (b.onclick = closeModal));
    mount?.(m); paint();
    (m.querySelector("[autofocus]") || m.querySelector("input, select, button:not([data-close])"))?.focus();
    return m;
  }
  function closeModal() { const w = $(".modal-wrap", modalRoot); if (!w) return; w.classList.add("closing"); setTimeout(() => (modalRoot.innerHTML = ""), 180); }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });
  const mhead = (title, sub) => `<div class="modal-head"><div class="grow"><h3>${title}</h3>${sub ? `<span class="sub">${sub}</span>` : ""}</div><button class="icon-btn" data-close aria-label="Close">${ic("x")}</button></div>`;

  // ---------- gate screens ----------
  const gate = $("#gate"), app = $("#app");
  const gateCard = (title, sub, body) => `<div class="gate-card"><div class="gate-head"><div class="brand"><span class="brand-mark"></span>Admin Hub <span style="opacity:.8;font-weight:600;font-size:12px">by RUSHED</span></div><h1>${title}</h1><p>${sub}</p></div><div class="gate-body">${body}</div></div>`;

  let codeTimer = null;
  function showSignIn() {
    app.hidden = true; gate.hidden = false; clearInterval(codeTimer);
    const configured = !API.includes("YOUR-PROJECT");
    gate.innerHTML = gateCard("Run your game from anywhere.", "Sign in by joining a tiny Roblox game with the account that owns your game, or the one its owner added as staff.",
      `${configured ? `<button class="btn btn-roblox" id="getcode">${ic("log-in")}Get a sign-in code</button>`
        : `<div class="warn-note">${ic("construction")}<span>The Admin Hub server isn't connected yet. Try the <a href="../demo/">demo</a> in the meantime.</span></div>`}
       <p class="faint" style="font-size:12.5px">Admin Hub only learns your Roblox user ID, username and display name. It never sees your password. <a href="../privacy.html">Privacy</a> · <a href="../terms.html">Terms</a></p>`);
    paint();
    if (configured) $("#getcode").onclick = startCode;
  }

  async function startCode() {
    const btn = $("#getcode"); btn.disabled = true;
    let r;
    try { r = await call("/auth/code", { method: "POST", body: "{}" }); }
    catch (err) { btn.disabled = false; toast("Couldn't get a code", err.message, "triangle-alert"); return; }
    const place = window.ADMIN_HUB.verifyPlace || r.placeId;
    const join = place ? `https://www.roblox.com/games/start?placeId=${place}&launchData=${r.code}` : "";
    gate.innerHTML = gateCard("Join to sign in", "Join the Admin Hub Verify game. Your code fills in by itself, or type it on the screen.",
      `<div class="signin-code" aria-label="Sign-in code">${r.code.split("").map((c) => `<span>${esc(c)}</span>`).join("")}</div>
       ${join ? `<a class="btn btn-roblox" href="${join}" target="_blank" rel="noopener">${ic("gamepad-2")}Join Admin Hub Verify</a>` : `<div class="warn-note">${ic("construction")}<span>The Verify game isn't published yet.</span></div>`}
       <p class="muted" id="codestate" style="display:flex;gap:8px;align-items:center">${ic("loader-circle")}Waiting for you to join… this code works for 10 minutes.</p>
       <button class="btn btn-ghost btn-sm" id="codeback">${ic("arrow-left")}Back</button>`);
    paint();
    $("#codeback").onclick = showSignIn;
    const started = Date.now();
    codeTimer = setInterval(async () => {
      if (Date.now() - started > 600_000) { clearInterval(codeTimer); $("#codestate").textContent = "That code ran out. Go back and get a new one."; return; }
      try {
        const p = await fetch(API + "/auth/poll", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ poll: r.poll }) }).then((x) => x.json());
        if (p.status === "done") { clearInterval(codeTimer); store.set("session", p.session); session = p.session; toast("Signed in", "Welcome to Admin Hub."); boot(); }
        else if (p.status === "expired") { clearInterval(codeTimer); $("#codestate").textContent = "That code ran out. Go back and get a new one."; }
      } catch { /* try again next tick */ }
    }, 2500);
  }

  let me = null, games = [];
  async function showGames(note) {
    app.hidden = true; gate.hidden = false;
    gate.innerHTML = gateCard(`Hi, ${esc(me.display)}`, "Pick a game, or connect one you own.",
      `${note || ""}
       ${games.length ? `<div class="list" style="gap:8px">${games.map((g) => `<button class="game-row" data-game="${g.id}"><span class="game-ico">${esc(g.name.slice(0, 1).toUpperCase())}</span><span class="grow" style="flex:1"><b>${esc(g.name)}</b><br><span class="sub">${esc(g.role)}</span></span>${ic("chevron-right")}</button>`).join("")}</div>`
        : `<p class="muted">You haven't connected a game yet.</p>`}
       <form id="addgame" class="field"><label for="place">Connect a game you own</label><input class="input" id="place" placeholder="Paste the game's link or place ID" autocomplete="off"><small>Only the game's owner, or the owner of its group, can connect it.</small><span class="err" id="adderr"></span><button class="btn btn-accent" type="submit">${ic("plus")}Connect game</button></form>
       <button class="btn btn-ghost btn-sm" id="gsignout">${ic("log-out")}Sign out</button>`);
    paint();
    $$("[data-game]").forEach((b) => (b.onclick = () => openGame(b.dataset.game)));
    $("#gsignout").onclick = signOut;
    $("#addgame").onsubmit = async (e) => {
      e.preventDefault();
      const btn = $("#addgame button"); btn.disabled = true; $("#adderr").textContent = "";
      try {
        const r = await call("/games", { method: "POST", body: JSON.stringify({ place: $("#place").value }) });
        games.push(r.game); showKey(r.game, r.key, true);
      } catch (err) { $("#adderr").textContent = err.message; btn.disabled = false; }
    };
  }

  function showKey(game, key, fresh) {
    app.hidden = true; gate.hidden = false;
    gate.innerHTML = gateCard(fresh ? `${esc(game.name)} is connected` : "Your new game key", "Now add Admin Hub to the game and paste this key.",
      `<div class="warn-note">${ic("key-round")}<span>Copy this key now. For safety it's only shown once. Anyone with it can send commands to your servers.</span></div>
       <div class="key-box"><code id="thekey">${esc(key)}</code><button class="btn" id="copykey">${ic("copy")}Copy</button></div>
       <ol class="steps">
         <li><div><b>Get the Studio plugin</b><br><span class="muted"><a href="${esc(window.ADMIN_HUB.plugin)}">Download AdminHubPlugin.rbxmx</a> and drop it in Studio's Plugins folder (Plugins tab, Plugins Folder), then restart Studio.</span></div></li>
         <li><div><b>Install and paste the key</b><br><span class="muted">Open your game, click Admin Hub on the Plugins tab, click Install, paste the key and click Save. Then click Allow HTTP requests.</span></div></li>
         <li><div><b>Publish</b><br><span class="muted">New servers show up here within a few seconds of starting.</span></div></li>
       </ol>
       <button class="btn btn-accent" id="opengame">${ic("arrow-right")}Open ${esc(game.name)}</button>`);
    paint();
    $("#copykey").onclick = async () => { try { await navigator.clipboard.writeText(key); toast("Key copied", "Paste it into the Admin Hub plugin in Studio.", "copy"); } catch { toast("Couldn't copy", "Select the key and copy it yourself.", "info"); } };
    $("#opengame").onclick = () => openGame(game.id);
  }

  async function signOut() {
    try { await call("/auth/logout", { method: "POST" }); } catch { /* already signed out */ }
    store.set("session", null); store.set("game", null); session = null; stopPolling(); showSignIn();
  }

  // ---------- the panel ----------
  let G = null; // live data for the open game
  let gameId = null, pollTimer = null, failures = 0;
  const pending = new Map(); // command id -> label
  const nav = [
    { id: "home", label: "Home", icon: "house" }, { id: "servers", label: "Servers", icon: "server" }, { id: "players", label: "Players", icon: "users" },
    { id: "reports", label: "Reports", icon: "flag", count: () => G?.reports.length || "" }, { id: "flags", label: "Anti-exploit", icon: "shield-alert", count: () => G?.flags.length || "" },
    { id: "commands", label: "Commands", icon: "terminal" }, { id: "chat", label: "Chat", icon: "messages-square" },
    { id: "activity", label: "Activity", icon: "activity" }, { id: "staff", label: "Staff", icon: "user-cog" }, { id: "settings", label: "Settings", icon: "settings" },
  ];
  const tabs = ["home", "servers", "players", "reports", "commands"];
  const view = $("#view");
  const current = () => { const v = location.hash.slice(1); return views[v] ? v : "home"; };
  const can = (rank) => power(G?.role) >= power(rank);
  const players = () => (G?.servers || []).flatMap((s) => (s.players || []).map((p) => ({ ...p, server: s.job_id })));
  const serverName = (job) => { const i = (G?.servers || []).findIndex((s) => s.job_id === job); return i < 0 ? "Left" : String(job).startsWith("studio-") ? `Studio test ${i + 1}` : `Server ${i + 1}`; };

  async function openGame(id) {
    gameId = id; store.set("game", id);
    gate.hidden = true; app.hidden = false;
    view.innerHTML = `<div class="empty-state">${ic("loader")}<h3>Loading...</h3></div>`; paint();
    await poll(true);
    if (!G) return showGames();
    startPolling();
  }
  async function poll(first) {
    try {
      G = await call(`/games/${gameId}/live`);
      failures = 0;
      $("#conn-dot").style.background = ""; $("#conn-label").textContent = G.servers.length ? `${G.servers.length} server${G.servers.length > 1 ? "s" : ""} live` : "No servers running";
      if (first) render(); else refresh();
      checkPending();
    } catch (e) {
      failures++;
      $("#conn-dot").style.background = "var(--bad)"; $("#conn-label").textContent = "Reconnecting...";
      if (first) { toast("Couldn't open that game", e.message, "triangle-alert"); G = null; }
    }
  }
  const startPolling = () => { stopPolling(); pollTimer = setInterval(() => poll(false), failures > 3 ? 15000 : 4000); };
  const stopPolling = () => clearInterval(pollTimer);

  async function checkPending() {
    if (!pending.size) return;
    try {
      const { commands } = await call(`/games/${gameId}/commands?ids=${[...pending.keys()].join(",")}`);
      for (const c of commands) {
        if (c.status === "done" || c.status === "failed" || c.status === "expired") {
          const label = pending.get(c.id); pending.delete(c.id);
          if (c.status === "done") toast(c.message || `${label} done`, serverName(c.job_id), "check-circle-2");
          else toast(c.status === "expired" ? `${label}: no server picked it up` : `${label} didn't work`, c.message || "The server may have closed.", "triangle-alert");
        }
      }
    } catch { /* try again next poll */ }
  }

  async function send(name, values, server, label) {
    try {
      const { ids } = await call(`/games/${gameId}/commands`, { method: "POST", body: JSON.stringify({ name, values, server }) });
      ids.forEach((id) => pending.set(id, label || name));
      toast(`${label || name} sent`, "Waiting for the server to run it...", "send");
    } catch (e) { toast(`Couldn't send ${label || name}`, e.message, "triangle-alert"); }
  }
  // player commands go to whichever server each player is in
  function sendToPlayers(name, list, values, label) {
    const byServer = {};
    for (const p of list) (byServer[p.server] ||= []).push(p.userId);
    for (const [server, ids] of Object.entries(byServer)) send(name, { ...values, targets: ids }, server, label);
  }

  function render() { views[current()](); drawShell(); paint(); }
  function refresh() {
    const a = document.activeElement;
    const typing = a && view.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName);
    if (!typing && !$(".modal-wrap") && ["home", "servers", "players", "reports", "flags"].includes(current())) { const y = view.scrollTop; views[current()](); view.scrollTop = y; }
    drawShell(); paint();
  }
  function drawShell() {
    const v = current();
    $("#nav").innerHTML = nav.map((n) => `<a href="#${n.id}" class="${n.id === v ? "active" : ""}">${ic(n.icon)}${n.label}${n.count ? `<span class="count">${n.count()}</span>` : ""}</a>`).join("");
    $("#tabbar").innerHTML = nav.filter((n) => tabs.includes(n.id)).map((n) => `<a href="#${n.id}" class="${n.id === v ? "active" : ""}">${ic(n.icon)}${n.label}</a>`).join("");
    $("#top-title").textContent = nav.find((n) => n.id === v)?.label || "";
    $("#game-name").textContent = G?.game.name || "Game";
    $("#me-name").textContent = me?.username || "";
    $("#me-role").textContent = G?.role || "";
    $("#me-av").innerHTML = `<span style="display:grid;place-items:center;width:100%;height:100%;background:var(--accent);color:#fff;font-weight:800">${esc((me?.username || "?").slice(0, 2).toUpperCase())}</span>`;
  }
  window.addEventListener("hashchange", () => { if (!app.hidden) render(); });
  const head = (title, sub, right = "") => `<div class="view-head"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ""}</div>${right}</div>`;
  const empty = (icon, title, text) => `<div class="empty-state">${ic(icon)}<h3>${title}</h3><p>${text}</p></div>`;

  // ---------- views ----------
  const views = {};
  views.home = () => {
    const ps = players();
    view.innerHTML = `<div class="bento">
      <section class="tile hello span-12"><div><h2>${esc(G.game.name)}</h2><p class="muted">You're ${G.role === "Owner" ? "the Owner" : `a ${esc(G.role)}`}. Data updates every few seconds.</p></div>
        <div class="stat-row"><a class="stat" href="#players" style="text-decoration:none;color:inherit"><small>Players online</small><b>${ps.length}</b></a><a class="stat" href="#servers" style="text-decoration:none;color:inherit"><small>Servers</small><b>${G.servers.length}</b></a><a class="stat" href="#reports" style="text-decoration:none;color:inherit"><small>Open reports</small><b>${G.reports.length}</b></a><a class="stat" href="#flags" style="text-decoration:none;color:inherit"><small>Anti-exploit flags</small><b>${G.flags.length}</b></a></div></section>
      ${G.servers.length ? "" : `<section class="tile span-12">${empty("server-off", "No servers are running", "Start a server (or press Play in a published game) and it appears here within a few seconds. Not set up yet? Open Settings for the plugin and steps.")}</section>`}
      <section class="tile span-7"><div class="tile-head"><h3>${ic("activity")}Recent activity</h3><a class="btn btn-sm btn-ghost" href="#activity">See all</a></div>
        ${G.logs.length ? `<div class="list">${G.logs.slice(0, 8).map(logRow).join("")}</div>` : `<p class="muted">Nothing yet. Commands from the website and from in-game chat show up here.</p>`}</section>
      <section class="tile span-5"><div class="tile-head"><h3>${ic("flag")}Needs attention</h3></div>
        ${[...G.reports.map((r) => ({ ...r, k: "report" })), ...G.flags.map((f) => ({ ...f, k: "flag" }))].slice(0, 5).map((e) => `<div class="row-item"><div class="grow"><b>${esc(e.data.name)}</b><span class="sub">${e.k === "report" ? `Reported: ${esc(e.data.reason)}` : `${esc(e.data.type)}: ${esc(e.data.value)}`}, ${ago(e.t)}</span></div><a class="btn btn-sm" href="#${e.k === "report" ? "reports" : "flags"}">Review</a></div>`).join("") || `<p class="muted">All clear.</p>`}</section>
    </div>`;
  };
  const logRow = (l) => `<div class="row-item"><div class="grow"><b>${esc(l.staff)} <span class="muted" style="font-weight:500">${esc(l.action)}${l.target ? ` ${esc(l.target)}` : ""}</span></b><span class="sub">${esc(l.detail || "")}${l.source === "web" ? " (website)" : ""}</span></div><span class="sub">${ago(l.t)}</span></div>`;

  views.servers = () => {
    const flagged = new Set([...G.reports, ...G.flags].map((e) => e.data.userId));
    view.innerHTML = `${head("Servers", `${G.servers.length} live. Every dot is a player.`, can("Moderator") && G.servers.length ? `<button class="btn" id="msgall">${ic("megaphone")}Message all servers</button>` : "")}
      ${G.servers.length ? `<div class="server-grid">${G.servers.map((s, i) => {
        const count = s.players.length, max = s.max_players || count;
        let dots = ""; s.players.forEach((p) => (dots += `<i class="dot ${flagged.has(p.userId) ? "flag" : p.role ? "staff" : "on"}"></i>`)); for (let k = count; k < max; k++) dots += `<i class="dot"></i>`;
        return `<button class="server" data-server="${esc(s.job_id)}"><div class="server-top"><span class="server-name">${esc(serverName(s.job_id))}</span><span class="server-count">${count}<small>/${max}</small></span></div><div class="dots">${dots}</div><div class="server-meta"><span>Up ${mins(s.uptime)}</span><span>${s.locked ? "Locked" : ""}</span></div></button>`;
      }).join("")}</div>` : empty("server-off", "No servers are running", "They appear here a few seconds after they start.")}`;
    $$("[data-server]").forEach((b) => (b.onclick = () => openServer(b.dataset.server)));
    $("#msgall")?.addEventListener("click", () => runner("announce", { server: "all" }));
  };

  function openServer(job) {
    const s = G.servers.find((x) => x.job_id === job); if (!s) return;
    modal(`${mhead(serverName(job), `${s.players.length} players, up ${mins(s.uptime)}, version ${esc(s.version || "?")}`)}<div class="modal-body">
      <div class="btn-row">${can("Moderator") ? `<button class="btn btn-sm" data-srun="announce">${ic("megaphone")}Message</button><button class="btn btn-sm" data-srun="slowmode">${ic("timer")}Slow mode</button><button class="btn btn-sm" data-srun="countdown">${ic("hourglass")}Countdown</button>` : ""}${can("Admin") ? `<button class="btn btn-sm" data-srun="lock">${ic(s.locked ? "lock-open" : "lock")}${s.locked ? "Unlock" : "Lock"}</button>` : ""}${can("Head Admin") ? `<button class="btn btn-sm btn-danger" data-srun="shutdown">${ic("power")}Shut down</button>` : ""}</div>
      <div class="list">${s.players.map((p) => playerRow({ ...p, server: job })).join("") || `<p class="muted">Nobody here.</p>`}</div></div>`, (m) => {
      $$("[data-srun]", m).forEach((b) => (b.onclick = () => { closeModal(); runner(b.dataset.srun, { server: job }); }));
      bindPlayerButtons(m);
    }, "modal-lg");
  }

  const playerRow = (p) => `<div class="row-item"><button class="grow linkish" data-profile="${p.userId}"><b>${esc(p.display || p.name)} <span class="muted" style="font-weight:500">@${esc(p.name)}</span></b><span class="sub">${esc(serverName(p.server))}${p.role ? `, ${esc(p.role)}` : ""}${p.speed != null ? `, moving ${p.speed} studs/s` : ""}</span></button><div class="btn-row" style="flex-wrap:nowrap">${can("Trial Moderator") && !p.role ? `<button class="btn btn-sm hide-sm" data-pact="warn" data-uid="${p.userId}">Warn</button><button class="btn btn-sm" data-pact="kick" data-uid="${p.userId}">Kick</button>` : ""}${can("Moderator") && !p.role ? `<button class="btn btn-sm btn-danger" data-pact="ban" data-uid="${p.userId}">Ban</button>` : ""}${!p.role ? `<button class="icon-btn" data-pact="more" data-uid="${p.userId}" aria-label="More commands">${ic("more-horizontal")}</button>` : ""}</div></div>`;
  function bindPlayerButtons(root) {
    $$("[data-profile]", root).forEach((b) => (b.onclick = () => { closeModal(); setTimeout(() => openPlayer(Number(b.dataset.profile)), 190); }));
    $$("[data-pact]", root).forEach((b) => (b.onclick = () => {
      const p = players().find((x) => String(x.userId) === b.dataset.uid); if (!p) return toast("That player left", "", "info");
      closeModal();
      runner(b.dataset.pact === "more" ? null : b.dataset.pact, { players: [p] });
    }));
  }

  const playerState = { q: "", users: null, looked: "" };
  views.players = () => {
    view.innerHTML = `${head("Players", "Everyone online right now. Search any Roblox username or user ID to look someone up, even if they're offline.", can("Moderator") ? `<button class="btn" id="banname">${ic("user-x")}Ban by username</button>` : "")}
      <div class="toolbar"><form class="search" id="pform">${ic("search")}<input type="search" id="pq" placeholder="Search players online, or any Roblox username or ID" value="${esc(playerState.q)}" autocomplete="off" aria-label="Search players"></form></div>
      <section class="tile" id="plist"></section><section class="tile" id="plookup" style="margin-top:14px" hidden></section>`;
    const draw = () => { const el = $("#plist"); if (!el) return; const q = playerState.q.toLowerCase(); const list = players().filter((p) => !q || p.name.toLowerCase().includes(q) || (p.display || "").toLowerCase().includes(q) || String(p.userId) === q); el.innerHTML = `<div class="tile-head"><h3>${ic("radio")}Online now <span class="muted" style="font-weight:600">${list.length}</span></h3></div>` + (list.length ? `<div class="list">${list.map(playerRow).join("")}</div>` : empty("users", q ? `No one online matches "${esc(playerState.q)}"` : "No one is online", q ? "Results from Roblox show below." : "Players show up here when servers are running.")); bindPlayerButtons(el); paint(); };
    const drawLookup = () => {
      const box = $("#plookup"); if (!box) return;
      if (!playerState.users) { box.hidden = true; return; }
      box.hidden = false;
      box.innerHTML = `<div class="tile-head"><h3>${ic("globe")}On Roblox</h3></div>` + (playerState.users === "loading" ? `<p class="muted">Looking up ${esc(playerState.looked)}...</p>` : typeof playerState.users === "string" ? `<p class="muted">${esc(playerState.users)}</p>` : playerState.users.length ? `<div class="list">${playerState.users.map((u) => `<button class="row-item linkish" data-profile="${u.id}"><span class="av">${u.avatar ? `<img src="${esc(u.avatar)}" alt="">` : ""}</span><span class="grow"><b>${esc(u.display)} <span class="muted" style="font-weight:500">@${esc(u.name)}</span></b><span class="sub">User ID ${u.id}</span></span>${ic("chevron-right")}</button>`).join("")}</div>` : `<p class="muted">No Roblox user called ${esc(playerState.looked)}.</p>`);
      $$("[data-profile]", box).forEach((b) => (b.onclick = () => openPlayer(Number(b.dataset.profile)))); paint();
    };
    const lookup = async () => {
      const q = playerState.q.trim();
      if (!/^[A-Za-z0-9_]{3,20}$|^\d{1,15}$/.test(q)) { playerState.users = null; drawLookup(); return; }
      playerState.looked = q; playerState.users = "loading"; drawLookup();
      try { playerState.users = (await call(`/games/${gameId}/search?q=${encodeURIComponent(q)}`)).users; }
      catch (e) { playerState.users = e.message; }
      if (playerState.looked === q) drawLookup();
    };
    let lookTimer = null;
    $("#pq").oninput = (e) => {
      playerState.q = e.target.value; draw();
      if (playerState.q.trim() !== playerState.looked) { playerState.users = null; drawLookup(); }
      clearTimeout(lookTimer); lookTimer = setTimeout(lookup, 450); // look them up on Roblox as you type
    };
    $("#pform").onsubmit = (e) => { e.preventDefault(); lookup(); };
    $("#banname")?.addEventListener("click", () => runner("ban", { offline: true }));
    draw(); drawLookup();
  };

  // ---------- one player ----------
  async function openPlayer(userId) {
    const m = modal(`${mhead("Player", "Loading...")}<div class="modal-body"><div class="empty-state">${ic("loader")}<h3>Loading...</h3></div></div>`, null, "modal-lg");
    let d;
    try { d = await call(`/games/${gameId}/players/${userId}`); } catch (e) { $(".modal-body", m).innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
    if (!document.body.contains(m)) return;
    const u = d.user, on = d.online;
    const live = on ? players().find((p) => p.userId === u.id) : null;
    const age = Math.floor((Date.now() - Date.parse(u.created)) / 86400000);
    const ageText = age < 1 ? "today" : age < 60 ? `${age} days ago` : age < 730 ? `${Math.round(age / 30)} months ago` : `${Math.round(age / 365)} years ago`;
    const isStaff = !!u.role;
    const acts = [];
    if (live && !isStaff) {
      if (can("Trial Moderator")) acts.push(["warn", "triangle-alert", "Warn"], ["notify", "bell", "Message"], ["mute", "mic-off", "Mute"], ["kick", "log-out", "Kick"]);
      if (can("Moderator")) acts.push(["freeze", "snowflake", "Freeze"], ["respawn", "refresh-ccw", "Respawn"], ["ban", "ban", "Ban"]);
      acts.push(["more", "more-horizontal", "More"]);
    } else if (!isStaff) {
      if (can("Moderator")) acts.push(["banoff", "ban", "Ban"]);
      if (can("Admin")) acts.push(["unban", "rotate-ccw", "Unban"]);
    }
    const tabsDef = [["history", `Staff actions (${d.history.length})`], ["reports", `Reports (${d.reports.length})`], ["flags", `Anti-exploit (${d.flags.length})`], ["chat", `Chat (${d.chat.length})`]];
    $(".modal", modalRoot).innerHTML = `${mhead(esc(u.display), `@${esc(u.name)}`)}<div class="modal-body">
      <div class="profile">
        <div class="profile-av">${u.body ? `<img src="${esc(u.body)}" alt="${esc(u.display)}'s avatar">` : u.avatar ? `<img src="${esc(u.avatar)}" alt="">` : ""}</div>
        <div class="profile-info">
          <div class="pill-row">${on ? `<span class="pill pill-good">${ic("radio")}Online in ${esc(serverName(on.server))}</span>` : `<span class="pill">Not in your game</span>`}${u.role ? `<span class="pill pill-accent">${esc(u.role)}</span>` : ""}${u.verified ? `<span class="pill">${ic("badge-check")}Verified</span>` : ""}${u.banned ? `<span class="pill pill-bad">Banned from Roblox</span>` : ""}</div>
          <dl class="facts"><div><dt>User ID</dt><dd>${u.id}</dd></div><div><dt>Account made</dt><dd>${ageText}</dd></div><div><dt>Reports sent</dt><dd>${d.reportsSent}</dd></div>${on && on.speed != null ? `<div><dt>Moving</dt><dd>${on.speed} studs/s</dd></div>` : ""}</dl>
          ${u.description ? `<p class="muted bio">${esc(u.description)}</p>` : ""}
          <div class="btn-row">${acts.map(([id, icon, label]) => `<button class="btn btn-sm ${id === "ban" || id === "banoff" ? "btn-danger" : ""}" data-pa="${id}">${ic(icon)}${label}</button>`).join("")}<a class="btn btn-sm btn-ghost" href="https://www.roblox.com/users/${u.id}/profile" target="_blank" rel="noopener">${ic("external-link")}Roblox profile</a></div>
        </div>
      </div>
      <div class="seg" role="tablist">${tabsDef.map(([id, l], i) => `<button role="tab" data-ptab="${id}" aria-selected="${i === 0}">${l}</button>`).join("")}</div>
      <div id="ptab"></div></div>`;
    const tabBody = {
      history: () => d.history.length ? `<div class="list">${d.history.map(logRow).join("")}</div>` : `<p class="muted">No staff actions on this player yet.</p>`,
      reports: () => d.reports.length ? d.reports.map((r) => `<div class="report"><div class="report-top"><b>From ${esc(r.data.fromName)}</b><span class="sub">${ago(r.t)}${r.resolved ? ", dismissed" : ""}</span></div><q>${esc(r.data.reason)}</q></div>`).join("") : `<p class="muted">No one has reported them.</p>`,
      flags: () => d.flags.length ? `<div class="list">${d.flags.map((f) => `<div class="row-item"><div class="grow"><b>${esc(f.data.type)}</b><span class="sub">${esc(f.data.value)} (${esc(f.data.limit)}), ${f.data.confidence}% sure</span></div><span class="sub">${ago(f.t)}</span></div>`).join("")}</div>` : `<p class="muted">Anti-exploit hasn't flagged them.</p>`,
      chat: () => d.chat.length ? `<div class="feed">${d.chat.map((c) => `<div class="fmsg"><time>${new Date(c.t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</time><span></span><div class="txt">${esc(c.data.text)}</div></div>`).join("")}</div>` : `<p class="muted">No chat from them in the last 7 days (or chat sharing is off).</p>`,
    };
    const showTab = (id) => { $$("[data-ptab]", modalRoot).forEach((b) => b.setAttribute("aria-selected", b.dataset.ptab === id)); $("#ptab", modalRoot).innerHTML = tabBody[id](); paint(); };
    $$("[data-ptab]", modalRoot).forEach((b) => (b.onclick = () => showTab(b.dataset.ptab)));
    showTab("history");
    $$("[data-close]", modalRoot).forEach((b) => (b.onclick = closeModal));
    $$("[data-pa]", modalRoot).forEach((b) => (b.onclick = () => {
      const a = b.dataset.pa; closeModal();
      setTimeout(() => {
        if (a === "banoff") return runner("ban", { offline: true, username: u.name });
        if (a === "unban") return runner("unban", { username: u.name });
        const p = players().find((x) => x.userId === u.id); if (!p) return toast("They just left", "", "info");
        runner(a === "more" ? null : a, { players: [p] });
      }, 190);
    }));
    paint();
  }

  // reports and anti-exploit flags: search, filters and select-all, kept across the live refresh
  const evState = { report: { q: "", who: "all", type: "all", sort: "new", sel: new Set() }, detection: { q: "", who: "all", type: "all", sort: "new", sel: new Set() } };
  function eventsView(kind) {
    const st = evState[kind];
    const isReport = kind === "report";
    const all = isReport ? G.reports : G.flags;
    const ids = new Set(all.map((e) => String(e.id)));
    for (const id of [...st.sel]) if (!ids.has(id)) st.sel.delete(id); // dismissed elsewhere
    const onlineOf = (e) => players().find((p) => p.userId === e.data.userId);
    const perPlayer = {}; for (const e of all) perPlayer[e.data.userId] = (perPlayer[e.data.userId] || 0) + 1;
    const types = isReport ? [] : [...new Set(all.map((e) => e.data.type))].sort();
    const shown = () => {
      const q = st.q.trim().toLowerCase();
      let list = all.filter((e) => {
        const on = !!onlineOf(e);
        if (st.who === "online" && !on) return false;
        if (st.who === "offline" && on) return false;
        if (st.who === "repeat" && perPlayer[e.data.userId] < 2) return false;
        if (!isReport && st.type !== "all" && e.data.type !== st.type) return false;
        if (!q) return true;
        const hay = `${e.data.name} ${e.data.userId} ${e.data.fromName || ""} ${e.data.reason || ""} ${e.data.type || ""} ${e.data.value || ""}`.toLowerCase();
        return q.split(/\s+/).every((w) => hay.includes(w));
      });
      if (st.sort === "old") list = [...list].sort((a, b) => new Date(a.t) - new Date(b.t));
      else if (st.sort === "most") list = [...list].sort((a, b) => perPlayer[b.data.userId] - perPlayer[a.data.userId] || new Date(b.t) - new Date(a.t));
      else list = [...list].sort((a, b) => new Date(b.t) - new Date(a.t));
      return list;
    };
    const seg = (name, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" data-${name}="${v}" aria-pressed="${st[name] === v}">${l}</button>`).join("")}</div>`;
    view.innerHTML = `${head(isReport ? "Reports" : "Anti-exploit", isReport ? "Reports players sent with ;report in game." : "Movement the game flagged as impossible. Staff decide what to do.")}
      ${all.length ? `<div class="toolbar"><label class="search">${ic("search")}<input type="search" id="eq" value="${esc(st.q)}" placeholder="${isReport ? "Search by player, reporter or reason" : "Search by player or what was flagged"}" autocomplete="off" aria-label="Search"></label>
        <select class="input" id="esort" style="width:auto" aria-label="Sort"><option value="new" ${st.sort === "new" ? "selected" : ""}>Newest first</option><option value="old" ${st.sort === "old" ? "selected" : ""}>Oldest first</option><option value="most" ${st.sort === "most" ? "selected" : ""}>Most ${isReport ? "reported" : "flagged"} players</option></select></div>
      <div class="toolbar">${seg("who", [["all", "Everyone"], ["online", "Online now"], ["offline", "Not online"], ["repeat", isReport ? "Reported 2+ times" : "Flagged 2+ times"]])}
        ${types.length > 1 ? seg("type", [["all", "All types"], ...types.map((t) => [t, esc(t)])]) : ""}</div>
      <div class="toolbar" id="ebulk" style="justify-content:space-between"></div>` : ""}
      <section class="tile" id="elist"></section>`;
    const draw = () => {
      const list = shown();
      const visIds = list.map((e) => String(e.id));
      const selVis = visIds.filter((id) => st.sel.has(id));
      const allOn = visIds.length > 0 && selVis.length === visIds.length;
      const bulk = $("#ebulk");
      if (bulk) {
        const selOnline = list.filter((e) => st.sel.has(String(e.id))).map(onlineOf).filter(Boolean);
        bulk.innerHTML = `<label style="display:flex;align-items:center;gap:8px;font-weight:600;font-size:14px"><input type="checkbox" id="eall" ${allOn ? "checked" : ""} ${visIds.length ? "" : "disabled"}>${st.sel.size ? `${st.sel.size} selected` : `Select all ${list.length}`}</label>
          <div class="btn-row">${st.sel.size ? `<button class="btn btn-sm btn-ghost" id="eclear">Clear</button>${selOnline.length && can("Trial Moderator") ? `<button class="btn btn-sm" id="ekick">${ic("log-out")}Kick ${selOnline.length} online</button>` : ""}<button class="btn btn-sm" id="edismiss">${ic("check-check")}Dismiss ${st.sel.size}</button>` : ""}</div>`;
        const ea = $("#eall"); if (ea) { ea.indeterminate = selVis.length > 0 && !allOn; ea.onchange = () => { if (ea.checked) visIds.forEach((id) => st.sel.add(id)); else visIds.forEach((id) => st.sel.delete(id)); draw(); }; }
        $("#eclear")?.addEventListener("click", () => { st.sel.clear(); draw(); });
        $("#ekick")?.addEventListener("click", () => { const seen = new Set(); runner("kick", { players: selOnline.filter((p) => !seen.has(p.userId) && seen.add(p.userId)) }); });
        $("#edismiss")?.addEventListener("click", async () => {
          const pick = [...st.sel]; let done = 0;
          const b = $("#edismiss"); b.disabled = true; b.textContent = "Dismissing...";
          for (let i = 0; i < pick.length; i += 5) { // a few at a time
            const res = await Promise.allSettled(pick.slice(i, i + 5).map((id) => call(`/games/${gameId}/events/${id}/resolve`, { method: "POST" })));
            res.forEach((r, j) => { if (r.status === "fulfilled") { done++; st.sel.delete(pick[i + j]); } });
          }
          toast(done === pick.length ? `Dismissed ${done}` : `Dismissed ${done} of ${pick.length}`, done === pick.length ? "" : "Try the rest again.", done === pick.length ? "check" : "triangle-alert");
          poll(false);
        });
      }
      const el = $("#elist");
      el.innerHTML = !all.length ? empty("check-check", "All clear", "Nothing waiting.") : !list.length ? empty("search-x", "Nothing matches", "Change the search or filters.")
        : list.map((e) => { const online = onlineOf(e); const id = String(e.id); const n = perPlayer[e.data.userId]; return `<div class="report"><div class="report-top"><label style="display:flex;gap:12px;align-items:flex-start;min-width:0;cursor:pointer"><input type="checkbox" data-sel="${esc(id)}" ${st.sel.has(id) ? "checked" : ""} aria-label="Select ${esc(e.data.name)}" style="margin-top:3px"><div style="min-width:0"><b>${esc(e.data.name)}</b>${n > 1 ? ` <span class="muted" style="font-size:12.5px;font-weight:600">${n} ${isReport ? "reports" : "flags"}</span>` : ""}<span class="sub" style="display:block">${isReport ? `Reported by ${esc(e.data.fromName)}` : `${esc(e.data.type)}, ${esc(e.data.value)} (${esc(e.data.limit)}), ${e.data.confidence}% sure`}${online ? `, in ${esc(serverName(online.server))}` : ", not online now"}</span></div></label><span class="sub">${ago(e.t)}</span></div>${isReport ? `<q>${esc(e.data.reason)}</q>` : ""}
          <div class="btn-row"><button class="btn btn-sm btn-ghost" data-view="${e.data.userId}">${ic("user")}View</button>${online && can("Trial Moderator") ? `<button class="btn btn-sm" data-ev="kick" data-uid="${online.userId}">${ic("log-out")}Kick</button>` : ""}${can("Moderator") ? `<button class="btn btn-sm btn-danger" data-ev="ban" data-uid="${e.data.userId}" data-name="${esc(e.data.name)}" data-reason="${esc(isReport ? e.data.reason : `Exploiting (${e.data.type})`)}">${ic("ban")}Ban</button>` : ""}<button class="btn btn-sm btn-ghost" data-dismiss="${esc(id)}">Dismiss</button></div></div>`; }).join("");
      $$("[data-sel]", el).forEach((c) => (c.onchange = () => { if (c.checked) st.sel.add(c.dataset.sel); else st.sel.delete(c.dataset.sel); draw(); }));
      $$("[data-view]", el).forEach((b) => (b.onclick = () => openPlayer(Number(b.dataset.view))));
      $$("[data-ev]", el).forEach((b) => (b.onclick = () => {
        const p = players().find((x) => String(x.userId) === b.dataset.uid);
        if (b.dataset.ev === "kick" && p) return runner("kick", { players: [p] });
        runner("ban", p ? { players: [p], reason: b.dataset.reason } : { offline: true, username: b.dataset.name, reason: b.dataset.reason });
      }));
      $$("[data-dismiss]", el).forEach((b) => (b.onclick = async () => { try { await call(`/games/${gameId}/events/${b.dataset.dismiss}/resolve`, { method: "POST" }); st.sel.delete(b.dataset.dismiss); toast("Dismissed", "", "check"); poll(false); } catch (e) { toast("Couldn't dismiss", e.message, "triangle-alert"); } }));
      paint();
    };
    $("#eq")?.addEventListener("input", (e) => { st.q = e.target.value; draw(); });
    $("#esort")?.addEventListener("change", (e) => { st.sort = e.target.value; draw(); });
    $$("[data-who]").forEach((b) => (b.onclick = () => { st.who = b.dataset.who; $$("[data-who]").forEach((x) => x.setAttribute("aria-pressed", x === b)); draw(); }));
    $$("[data-type]").forEach((b) => (b.onclick = () => { st.type = b.dataset.type; $$("[data-type]").forEach((x) => x.setAttribute("aria-pressed", x === b)); draw(); }));
    draw();
  }
  views.reports = () => eventsView("report");
  views.flags = () => eventsView("detection");

  // ---------- commands ----------
  const CMDS = [
    { id: "kick", name: "Kick", icon: "log-out", rank: "Trial Moderator", params: ["players", "text"] },
    { id: "warn", name: "Warn", icon: "triangle-alert", rank: "Trial Moderator", params: ["players", "text"] },
    { id: "mute", name: "Mute", icon: "mic-off", rank: "Trial Moderator", params: ["players", "minutes"] },
    { id: "unmute", name: "Unmute", icon: "mic", rank: "Trial Moderator", params: ["players"] },
    { id: "notify", name: "Private message", icon: "bell", rank: "Trial Moderator", params: ["players", "message"] },
    { id: "ban", name: "Ban", icon: "ban", rank: "Moderator", params: ["players", "duration", "text"] },
    { id: "unban", name: "Unban", icon: "rotate-ccw", rank: "Admin", params: ["username"] },
    { id: "freeze", name: "Freeze", icon: "snowflake", rank: "Moderator", params: ["players"] },
    { id: "unfreeze", name: "Unfreeze", icon: "sun", rank: "Moderator", params: ["players"] },
    { id: "heal", name: "Heal", icon: "heart-pulse", rank: "Moderator", params: ["players"] },
    { id: "respawn", name: "Respawn", icon: "refresh-ccw", rank: "Moderator", params: ["players"] },
    { id: "speed", name: "Speed", icon: "gauge", rank: "Admin", params: ["players", "speed"] },
    { id: "jump", name: "Jump power", icon: "arrow-big-up", rank: "Admin", params: ["players", "jump"] },
    { id: "fly", name: "Fly", icon: "plane", rank: "Admin", params: ["players"] },
    { id: "god", name: "God mode", icon: "shield", rank: "Admin", params: ["players"] },
    { id: "invisible", name: "Invisible", icon: "eye-off", rank: "Admin", params: ["players"] },
    { id: "announce", name: "Announce", icon: "megaphone", rank: "Moderator", params: ["message", "server"] },
    { id: "countdown", name: "Countdown", icon: "hourglass", rank: "Moderator", params: ["seconds", "label", "server"] },
    { id: "slowmode", name: "Slow mode", icon: "timer", rank: "Moderator", params: ["slow", "server"] },
    { id: "time", name: "Time of day", icon: "clock", rank: "Admin", params: ["hour", "server"] },
    { id: "lock", name: "Lock server", icon: "lock", rank: "Admin", params: ["server1"] },
    { id: "shutdown", name: "Shut down", icon: "power", rank: "Head Admin", params: ["server1", "text"] },
  ];
  views.commands = () => {
    const gc = G.gameCommands || [];
    const systems = [...new Set(gc.map((c) => c.system))];
    const total = gc.length + CMDS.length;
    view.innerHTML = `${head("Commands", `All ${total} commands in one place, from Admin Hub and your game's own admin system. Your game checks your role again before it runs anything.`)}
      <div class="toolbar"><label class="search">${ic("search")}<input type="search" id="cq" placeholder="Search ${total} commands, for example money, weather or ban" autocomplete="off" aria-label="Search commands"></label></div>
      <p class="muted" id="cnone" hidden>No commands match. Try another word.</p>
      ${systems.map((sys) => `<div class="tile-head" style="margin:4px 0 10px"><h3>${ic("puzzle")}${esc(sys)}</h3><span class="sub muted">From your game's own admin system</span></div>
        <div class="cmd-grid" style="margin-bottom:22px">${gc.filter((c) => c.system === sys).map((c) => { const ok = can(c.rank); return `<div class="cmd-wrap"><button class="cmd ${ok ? "" : "locked"}" data-gcmd="${esc(c.name)}" title="${esc(c.help || "")}"><span class="qi">${ic(c.params.some((p) => p.kind === "players") ? "user-cog" : "zap")}</span><span style="min-width:0"><b>${esc(c.label)}</b><span class="sub">${ok ? c.rank + "+" : "Needs " + c.rank}</span></span></button></div>`; }).join("")}</div>`).join("")}
      ${systems.length ? `<div class="tile-head" style="margin:4px 0 10px"><h3>${ic("shield")}Admin Hub</h3></div>` : ""}
      <div class="cmd-grid">${CMDS.map((c) => { const ok = can(c.rank); return `<div class="cmd-wrap"><button class="cmd ${ok ? "" : "locked"}" data-cmd="${c.id}"><span class="qi">${ic(c.icon)}</span><span style="min-width:0"><b>${c.name}</b><span class="sub">${ok ? c.rank + "+" : "Needs " + c.rank}</span></span></button></div>`; }).join("")}</div>`;
    $$("[data-cmd]").forEach((b) => (b.onclick = () => runner(b.dataset.cmd, {})));
    $$("[data-gcmd]").forEach((b) => (b.onclick = () => gameRunner(b.dataset.gcmd)));
    // search: matches the name, the help text and the system
    const info = new Map([...gc.map((c) => [`g:${c.name}`, `${c.label} ${c.name} ${c.help} ${c.system}`]), ...CMDS.map((c) => [`a:${c.id}`, `${c.name} ${c.id} admin hub`])]);
    $("#cq").oninput = (e) => {
      const q = e.target.value.trim().toLowerCase();
      let shown = 0;
      $$(".cmd-wrap", view).forEach((w) => {
        const b = $(".cmd", w); const k = b.dataset.gcmd ? `g:${b.dataset.gcmd}` : `a:${b.dataset.cmd}`;
        const hit = !q || q.split(/\s+/).every((word) => (info.get(k) || "").toLowerCase().includes(word));
        w.hidden = !hit; if (hit) shown++;
      });
      $$(".cmd-grid", view).forEach((g) => { const any = [...g.children].some((w) => !w.hidden); g.hidden = !any; const h = g.previousElementSibling; if (h && h.classList.contains("tile-head")) h.hidden = !any; });
      $("#cnone").hidden = shown > 0;
    };
  };

  // a command from the game's own admin system: the form is built from the fields the game described
  function gameRunner(name) {
    const c = (G.gameCommands || []).find((x) => x.name === name);
    if (!c) return toast("That command is gone", "Your game no longer lists it.", "triangle-alert");
    if (!can(c.rank)) return toast(`${c.label} needs ${c.rank}`, "Ask your game's Owner or a Head Admin.", "lock");
    const pkey = (c.params.find((p) => p.kind === "players") || {}).key;
    let picked = [];
    const field = (p, i) => {
      const id = `g-${i}`;
      if (p.kind === "players") return `<div class="field picker"><span class="lbl">${esc(p.label || "Players")}</span><div class="picked" id="picked"></div><div class="search">${ic("search")}<input id="f-pq" placeholder="Search players online" autocomplete="off"></div><div class="pick-results" id="f-pr"></div></div>`;
      if (p.kind === "number") return `<div class="field"><label for="${id}">${esc(p.label)}</label><input class="input" type="number" id="${id}" data-key="${esc(p.key)}" data-kind="number" ${p.min != null ? `min="${p.min}"` : ""} ${p.max != null ? `max="${p.max}"` : ""} value="${esc(p.default ?? "")}" placeholder="${esc(p.placeholder || "")}"></div>`;
      if (p.kind === "bool") return `<div class="set-row"><div><b>${esc(p.label)}</b></div><label class="switch"><input type="checkbox" id="${id}" data-key="${esc(p.key)}" data-kind="bool" ${p.default === true ? "checked" : ""}><span></span></label></div>`;
      if (p.kind === "choice") return `<div class="field"><label for="${id}">${esc(p.label)}</label><select class="input" id="${id}" data-key="${esc(p.key)}" data-kind="choice">${(p.options || []).map((o) => `<option ${o === p.default ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></div>`;
      return `<div class="field"><label for="${id}">${esc(p.label)}</label><input class="input" id="${id}" data-key="${esc(p.key)}" data-kind="text" maxlength="200" value="${esc(typeof p.default === "string" ? p.default : "")}" placeholder="${esc(p.placeholder || "")}" autocomplete="off"></div>`;
    };
    const serverField = pkey ? "" : `<div class="field"><label for="f-server">Server</label><select class="input" id="f-server">${G.servers.length > 1 ? `<option value="all">All servers (${G.servers.length})</option>` : ""}${G.servers.map((sv) => `<option value="${esc(sv.job_id)}">${esc(serverName(sv.job_id))} (${sv.players.length} players)</option>`).join("")}</select></div>`;
    modal(`${mhead(esc(c.label), `${esc(c.system)} · ${c.rank} or higher`)}<form class="modal-body" id="rf">${c.help ? `<p class="muted" style="margin-top:0">${esc(c.help)}</p>` : ""}${c.params.map(field).join("")}${serverField}<div class="modal-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn btn-accent" type="submit">${ic("send")}Run</button></div></form>`, (m) => {
      const drawPicked = () => { const box = $("#picked", m); if (!box) return; box.innerHTML = picked.map((p) => `<span class="pill">${esc(p.name)}<button type="button" data-unpick="${p.userId}" aria-label="Remove">×</button></span>`).join("") || `<span class="muted" style="font-size:13px">No one picked yet</span>`; $$("[data-unpick]", box).forEach((b) => (b.onclick = () => { picked = picked.filter((p) => String(p.userId) !== b.dataset.unpick); drawPicked(); })); };
      drawPicked();
      const pq = $("#f-pq", m);
      if (pq) pq.oninput = () => { const q = pq.value.toLowerCase(); const res = q ? players().filter((p) => !picked.some((x) => x.userId === p.userId) && (p.name.toLowerCase().includes(q) || (p.display || "").toLowerCase().includes(q))).slice(0, 8) : []; $("#f-pr", m).innerHTML = res.map((p) => `<button type="button" data-p="${p.userId}"><span><b>${esc(p.display || p.name)}</b> <span class="muted">@${esc(p.name)}</span></span><span class="muted" style="margin-left:auto;font-size:12.5px">${esc(serverName(p.server))}</span></button>`).join(""); $$("[data-p]", m).forEach((b) => (b.onclick = () => { const p = players().find((x) => String(x.userId) === b.dataset.p); if (p) picked.push(p); pq.value = ""; $("#f-pr", m).innerHTML = ""; drawPicked(); pq.focus(); })); };
      $("#rf", m).onsubmit = (e) => {
        e.preventDefault();
        const args = {};
        $$("[data-key]", m).forEach((el) => { args[el.dataset.key] = el.dataset.kind === "bool" ? el.checked : el.dataset.kind === "number" ? Number(el.value) : el.value; });
        if (pkey) {
          if (!picked.length) return toast("Pick at least one player", "", "user-round-x");
          closeModal();
          const byServer = {};
          for (const p of picked) (byServer[p.server] ||= []).push(p.userId);
          for (const [server, ids] of Object.entries(byServer)) send("bridge", { cmd: c.name, args: { ...args, [pkey]: ids } }, server, `${c.label} ${picked.map((p) => p.name).join(", ")}`);
          return;
        }
        if (!G.servers.length) return toast("No servers are running", "Start a server first.", "server-off");
        closeModal(); send("bridge", { cmd: c.name, args }, $("#f-server", m).value, c.label);
      };
    });
  }

  // the form for running one command
  function runner(cmdId, preset) {
    if (!cmdId) {
      const list = CMDS.filter((c) => c.params.includes("players") && can(c.rank));
      return modal(`${mhead("Run a command", preset.players ? `On @${esc(preset.players[0].name)}` : "")}<div class="modal-body"><div class="cmd-grid">${list.map((c) => `<button class="cmd" data-pick="${c.id}"><span class="qi">${ic(c.icon)}</span><b>${c.name}</b></button>`).join("")}</div></div>`,
        (m) => $$("[data-pick]", m).forEach((b) => (b.onclick = () => runner(b.dataset.pick, preset))), "modal-lg");
    }
    const c = CMDS.find((x) => x.id === cmdId);
    if (!can(c.rank)) return toast(`${c.name} needs ${c.rank}`, "Ask your game's Owner or a Head Admin.", "lock");
    let picked = [...(preset.players || [])];
    const offline = preset.offline && c.id === "ban";
    const field = (p) => {
      if (p === "players") return offline ? `<div class="field"><label for="f-username">Roblox username</label><input class="input" id="f-username" value="${esc(preset.username || "")}" placeholder="TurboDuck12" autocomplete="off" autofocus><small>They don't need to be online. A running server applies the ban.</small></div>`
        : `<div class="field picker"><span class="lbl">Players</span><div class="picked" id="picked"></div><div class="search">${ic("search")}<input id="f-pq" placeholder="Search players online" autocomplete="off"></div><div class="pick-results" id="f-pr"></div></div>`;
      if (p === "text") return `<div class="field"><label for="f-text">Reason</label><input class="input" id="f-text" value="${esc(preset.reason || "")}" maxlength="200" placeholder="${c.id === "shutdown" ? "Updating the game, please rejoin" : "What did they do?"}" autocomplete="off"><small>Players see this after Roblox's text filter.</small></div>`;
      if (p === "message") return `<div class="field"><label for="f-text">Message</label><input class="input" id="f-text" maxlength="200" placeholder="Double coins weekend starts now!" autocomplete="off" autofocus><small>Players see this after Roblox's text filter.</small></div>`;
      if (p === "label") return `<div class="field"><label for="f-text">Label</label><input class="input" id="f-text" maxlength="60" placeholder="Race starts in" autocomplete="off"></div>`;
      if (p === "username") return `<div class="field"><label for="f-username">Roblox username</label><input class="input" id="f-username" value="${esc(preset.username || "")}" placeholder="TurboDuck12" autocomplete="off" autofocus></div>`;
      if (p === "duration") return `<div class="field"><span class="lbl">Ban length</span><div class="dur-grid">${[["1 hour", 3600], ["1 day", 86400], ["7 days", 604800], ["Permanent", -1]].map(([l, v], i) => `<button type="button" data-dur="${v}" aria-pressed="${i === 1}" ${v === -1 && !can("Head Admin") ? "disabled title='Head Admin or Owner only'" : ""}>${l}</button>`).join("")}</div></div>
        <div class="set-row"><div><b>Ban alt accounts too</b><span class="sub muted">Roblox blocks accounts it links to this player.</span></div><label class="switch"><input type="checkbox" id="f-alts"><span></span></label></div>`;
      const nums = { minutes: ["Minutes", 1, 120, 10], speed: ["Walk speed", 0, 200, 16], jump: ["Jump power", 0, 300, 50], seconds: ["Seconds", 3, 600, 10], slow: ["Seconds between messages (0 = off)", 0, 60, 5], hour: ["Hour", 0, 24, 14] }[p];
      if (nums) return `<div class="field"><label for="f-num">${nums[0]}</label><div class="range-row"><input type="range" id="f-num" min="${nums[1]}" max="${nums[2]}" value="${nums[3]}"><output>${nums[3]}</output></div></div>`;
      if (p === "server" || p === "server1") return `<div class="field"><label for="f-server">Server</label><select class="input" id="f-server">${p === "server" ? `<option value="all">All servers (${G.servers.length})</option>` : ""}${G.servers.map((s, i) => `<option value="${esc(s.job_id)}" ${preset.server === s.job_id ? "selected" : ""}>Server ${i + 1} (${s.players.length} players)</option>`).join("")}</select></div>`;
      return "";
    };
    modal(`${mhead(c.name, `${c.rank} or higher`)}<form class="modal-body" id="rf">${c.params.map(field).join("")}<div class="modal-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn btn-accent" type="submit">${ic(c.icon)}${c.name}</button></div></form>`, (m) => {
      const drawPicked = () => { const box = $("#picked", m); if (!box) return; box.innerHTML = picked.map((p) => `<span class="pill">${esc(p.name)}<button type="button" data-unpick="${p.userId}" aria-label="Remove">×</button></span>`).join("") || `<span class="muted" style="font-size:13px">No one picked yet</span>`; $$("[data-unpick]", box).forEach((b) => (b.onclick = () => { picked = picked.filter((p) => String(p.userId) !== b.dataset.unpick); drawPicked(); })); };
      drawPicked();
      const pq = $("#f-pq", m);
      if (pq) pq.oninput = () => { const q = pq.value.toLowerCase(); const res = q ? players().filter((p) => !p.role && !picked.some((x) => x.userId === p.userId) && (p.name.toLowerCase().includes(q) || (p.display || "").toLowerCase().includes(q))).slice(0, 8) : []; $("#f-pr", m).innerHTML = res.map((p) => `<button type="button" data-p="${p.userId}"><span><b>${esc(p.display || p.name)}</b> <span class="muted">@${esc(p.name)}</span></span><span class="muted" style="margin-left:auto;font-size:12.5px">${esc(serverName(p.server))}</span></button>`).join(""); $$("[data-p]", m).forEach((b) => (b.onclick = () => { const p = players().find((x) => String(x.userId) === b.dataset.p); if (p) picked.push(p); pq.value = ""; $("#f-pr", m).innerHTML = ""; drawPicked(); pq.focus(); })); };
      $$("[data-dur]", m).forEach((b) => (b.onclick = () => $$("[data-dur]", m).forEach((x) => x.setAttribute("aria-pressed", x === b))));
      const r = $("#f-num", m); if (r) r.oninput = () => (r.nextElementSibling.textContent = r.value);
      $("#rf", m).onsubmit = (e) => {
        e.preventDefault();
        const values = {};
        const text = $("#f-text", m)?.value.trim() ?? "";
        if (text) values.text = text;
        if (r) values.number = Number(r.value);
        const dur = $("[data-dur][aria-pressed=true]", m); if (dur) values.duration = Number(dur.dataset.dur);
        if ($("#f-alts", m)) values.alts = $("#f-alts", m).checked;
        if ((c.id === "announce" || c.id === "notify") && !text) return toast("Write a message first", "", "pencil");
        const server = $("#f-server", m)?.value;
        const uname = $("#f-username", m)?.value.trim();
        if (c.params.includes("username") || offline) {
          if (!/^[A-Za-z0-9_]{3,20}$/.test(uname || "")) return toast("Enter a Roblox username", "3 to 20 letters, numbers or underscores.", "pencil");
          values.username = uname; closeModal(); return send(c.id, values, G.servers[0]?.job_id || "any", `${c.name} ${uname}`);
        }
        if (c.params.includes("players")) {
          if (!picked.length) return toast("Pick at least one player", "", "user-round-x");
          closeModal(); return sendToPlayers(c.id, picked, values, `${c.name} ${picked.map((p) => p.name).join(", ")}`);
        }
        closeModal(); send(c.id, values, server, c.name);
      };
    });
  }

  // ---------- chat, activity, staff, settings ----------
  let chatAfter = 0, chatTimer = null, chatLines = [];
  views.chat = () => {
    const canSay = can("Trial Moderator");
    const sharingOff = G.servers.length && G.servers.every((sv) => sv.info && sv.info.chat === false);
    const oldVersion = G.servers.some((sv) => !sv.version || sv.version < "1.2.0");
    view.innerHTML = `${head("Chat", "Filtered chat from every server, kept for 7 days. Staff messages you send show up in the game's chat window.")}
      ${sharingOff ? `<div class="warn-note" style="margin-bottom:12px">${ic("message-square-off")}<span><b>Chat sharing is off in this game.</b> In Studio, open the Admin Hub plugin, go to Game, turn on "Share chat with the web panel", click Save and publish.</span></div>` : ""}
      ${oldVersion ? `<div class="warn-note" style="margin-bottom:12px">${ic("download")}<span><b>Some servers run an old Admin Hub.</b> Open the Admin Hub plugin in Studio, click Update, then publish so chat works everywhere.</span></div>` : ""}
      <section class="tile chat-tile"><div class="feed" id="feed"></div>
      ${canSay ? `<form class="composer" id="say"><select class="input" id="say-server" aria-label="Send to">${G.servers.length > 1 ? `<option value="all">All servers</option>` : ""}${G.servers.map((sv) => `<option value="${esc(sv.job_id)}">${esc(serverName(sv.job_id))}</option>`).join("")}</select><input class="input" id="say-text" maxlength="200" placeholder="${G.servers.length ? "Message the server as staff" : "Start a server to chat"}" autocomplete="off" ${G.servers.length ? "" : "disabled"}><button class="btn btn-accent" type="submit" ${G.servers.length ? "" : "disabled"}>${ic("send")}Send</button></form>` : ""}</section>`;
    const draw = () => { const box = $("#feed"); if (!box) return clearInterval(chatTimer); box.innerHTML = chatLines.length ? chatLines.slice(-150).reverse().map((c) => `<div class="fmsg ${c.data.staff ? "staff" : ""}"><time>${new Date(c.t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time><span></span><div class="txt"><button class="linkish" data-chatp="${c.data.userId}"><b>${c.data.staff ? "[Staff] " : ""}${esc(c.data.name)}</b></button><span class="pill">${esc(serverName(c.server))}</span> ${esc(c.data.text)}</div><div class="acts">${can("Trial Moderator") && !c.data.staff ? `<button class="btn btn-sm" data-cuid="${c.data.userId}">Warn</button>` : ""}</div></div>`).join("") : empty("message-square-off", "No chat yet", "Messages show up here a few seconds after players send them. If nothing ever shows, turn on chat sharing in the Admin Hub plugin (Game tab)."); $$("[data-cuid]", box).forEach((b) => (b.onclick = () => { const p = players().find((x) => String(x.userId) === b.dataset.cuid); p ? runner("warn", { players: [p] }) : toast("They left", "", "info"); })); $$("[data-chatp]", box).forEach((b) => (b.onclick = () => openPlayer(Number(b.dataset.chatp)))); paint(); };
    const load = async () => { try { const { chat } = await call(`/games/${gameId}/chat?after=${chatAfter}`); if (chat.length) { chatLines.push(...chat); chatAfter = chat.at(-1).id; } draw(); } catch { /* next time */ } };
    $("#say")?.addEventListener("submit", (e) => { e.preventDefault(); const t = $("#say-text").value.trim(); if (!t) return; send("say", { text: t }, $("#say-server").value, "Chat message"); $("#say-text").value = ""; });
    clearInterval(chatTimer); chatTimer = setInterval(() => (current() === "chat" ? load() : clearInterval(chatTimer)), 3000); load();
  };
  views.activity = () => {
    view.innerHTML = `${head("Activity", "Everything staff did, in game and on the website. Staff can't edit it.")}<section class="tile" id="acts">${empty("loader", "Loading...", "")}</section>`;
    call(`/games/${gameId}/logs`).then(({ logs }) => { const el = $("#acts"); if (el) { el.innerHTML = logs.length ? `<div class="list">${logs.map(logRow).join("")}</div>` : empty("activity", "Nothing yet", "Actions show up here."); paint(); } }).catch((e) => toast("Couldn't load activity", e.message, "triangle-alert"));
  };
  views.staff = () => {
    const manage = can("Head Admin");
    view.innerHTML = `${head("Staff", "The game's owner is always Owner. Staff set in Studio and staff added here can both sign in; each person gets the higher of their roles.")}
      ${manage ? `<form class="tile" id="addstaff" style="margin-bottom:14px"><div class="two"><div class="field"><label for="s-user">Roblox username</label><input class="input" id="s-user" placeholder="HelperHannah" autocomplete="off"></div><div class="field"><label for="s-role">Role</label><select class="input" id="s-role">${ROLES.slice(0, 4).filter((r) => G.role === "Owner" || power(r) < power(G.role)).map((r) => `<option>${r}</option>`).join("")}</select></div></div><div><button class="btn btn-accent" type="submit">${ic("user-plus")}Add staff</button></div></form>` : ""}
      <section class="tile" id="ingame-staff" style="margin-bottom:14px"><div class="tile-head"><h3>${ic("gamepad-2")}Set in Studio</h3></div><p class="muted">Loading the staff set up in your game...</p></section>
      <section class="tile"><div class="tile-head"><h3>${ic("globe")}Added on the website</h3></div><div class="list"><div class="row-item"><div class="grow"><b>Owner</b><span class="sub">Roblox user ${esc(G.game.ownerId)}</span></div><span class="pill pill-accent">Owner</span></div>${G.staff.map((s) => `<div class="row-item"><div class="grow"><b>${esc(s.username)}</b><span class="sub">${esc(s.role)}</span></div>${manage && (G.role === "Owner" || power(s.role) < power(G.role)) ? `<button class="btn btn-sm btn-danger" data-rm="${s.roblox_id}">Remove</button>` : `<span class="pill">${esc(s.role)}</span>`}</div>`).join("")}</div></section>`;
    (async () => {
      const box = $("#ingame-staff"); if (!box) return;
      let d; try { d = (await call(`/games/${gameId}/staff`)).inGame; } catch { d = undefined; }
      if (!document.body.contains(box)) return;
      const headHtml = `<div class="tile-head"><h3>${ic("gamepad-2")}Set in Studio</h3></div>`;
      if (!d) { box.innerHTML = headHtml + `<p class="muted">Nothing from your game yet. Staff you add in the Admin Hub plugin's Staff tab show up here once a server running Admin Hub 1.1 or later checks in. Click Update in the plugin, Save, then publish.</p>`; paint(); return; }
      const rows = [];
      if (d.owner) rows.push(`<div class="row-item"><div class="grow"><b>${esc(d.owner.username)}</b><span class="sub">Game owner</span></div><span class="pill pill-accent">Owner</span></div>`);
      d.users.forEach((u) => rows.push(`<button class="row-item linkish" data-profile="${u.userId}"><span class="grow"><b>${esc(u.username)}</b><span class="sub">${u.role === "Owner" ? "Co-owner, set in Studio" : "Set in Studio"}</span></span><span class="pill">${esc(u.role)}</span></button>`));
      const ranks = Object.entries(d.groupRanks || {}).filter(([r]) => r !== "Owner").sort((a, b) => b[1] - a[1]);
      box.innerHTML = headHtml + `<p class="muted">These people can sign in here with the same role they have in game. Change them in the Admin Hub plugin in Studio, then publish.</p>`
        + (rows.length ? `<div class="list">${rows.join("")}</div>` : "")
        + (d.groupId ? `<div class="tile-head" style="margin-top:12px"><h3>${ic("users")}Group: ${esc(d.groupName || d.groupId)}</h3></div><div class="list">${ranks.map(([r, n]) => `<div class="row-item"><div class="grow"><b>${esc(r)}</b><span class="sub">Rank ${n} and above</span></div></div>`).join("")}</div>` : "");
      $$("[data-profile]", box).forEach((b) => (b.onclick = () => openPlayer(Number(b.dataset.profile))));
      paint();
    })();
    $("#addstaff")?.addEventListener("submit", async (e) => { e.preventDefault(); try { const r = await call(`/games/${gameId}/staff`, { method: "POST", body: JSON.stringify({ username: $("#s-user").value.trim(), role: $("#s-role").value }) }); toast(`${r.user.name} is now ${$("#s-role").value}`, "They can sign in on this page to use the panel.", "user-plus"); await poll(false); render(); } catch (err) { toast("Couldn't add them", err.message, "triangle-alert"); } });
    $$("[data-rm]").forEach((b) => (b.onclick = async () => { try { await call(`/games/${gameId}/staff/${b.dataset.rm}`, { method: "DELETE" }); toast("Removed from staff", "", "user-minus"); await poll(false); render(); } catch (err) { toast("Couldn't remove", err.message, "triangle-alert"); } }));
  };
  views.settings = () => {
    const owner = G.role === "Owner";
    view.innerHTML = `${head("Settings", "")}<div class="bento">
      <section class="tile span-6"><div class="tile-head"><h3>${ic("key-round")}Game key</h3></div><p class="muted">Your key ends in <code>${esc(G.game.keyHint)}</code>. It's only shown in full when it's made.</p>${owner ? `<div><button class="btn" id="rotate">${ic("refresh-cw")}Make a new key</button></div><p class="faint" style="font-size:12.5px">The old key stops working straight away. Paste the new one into the plugin and publish.</p>` : `<p class="faint">Only the Owner can make a new key.</p>`}</section>
      <section class="tile span-6"><div class="tile-head"><h3>${ic("puzzle")}Set up in Studio</h3></div><ol class="steps"><li><div><a href="${esc(window.ADMIN_HUB.plugin)}">Download the Admin Hub plugin</a> and put it in Studio's Plugins folder.</div></li><li><div>In your game, click Admin Hub, Install, paste your key and allow HTTP requests.</div></li><li><div>Publish. Servers appear here within seconds.</div></li></ol></section>
      ${can("Head Admin") ? `<section class="tile span-12" id="apikeys"><div class="tile-head"><h3>${ic("code-xml")}Developer API keys</h3><a class="btn btn-sm btn-ghost" href="../docs/" target="_blank" rel="noopener">${ic("book-open")}Docs</a></div><p class="muted">Let AI tools (through the Admin Hub MCP), bots and your own scripts see this game and run commands. A key acts with the role you pick, never more than yours, and can't change staff or keys.</p><div id="keylist" class="list"><p class="muted">Loading...</p></div><form class="two" id="newkey" style="margin-top:12px;align-items:end"><div class="field"><label for="k-name">Name</label><input class="input" id="k-name" maxlength="40" placeholder="Claude" autocomplete="off"></div><div class="field"><label for="k-role">Role</label><select class="input" id="k-role">${ROLES.slice(0, 4).filter((r) => power(r) <= power(G.role)).map((r) => `<option ${r === "Moderator" ? "selected" : ""}>${r}</option>`).join("")}</select></div><div><button class="btn btn-accent" type="submit">${ic("key-round")}Make key</button></div></form></section>` : ""}
      ${owner ? `<section class="tile span-12"><div class="tile-head"><h3>${ic("unplug")}Disconnect</h3></div><p class="muted">Removes this game, its staff list, activity and reports from Admin Hub. Your game keeps working in game only.</p><div><button class="btn btn-danger" id="disconnect">${ic("trash-2")}Disconnect ${esc(G.game.name)}</button></div></section>` : ""}</div>`;
    const drawKeys = async () => {
      const box = $("#keylist"); if (!box) return;
      let keys; try { keys = (await call(`/games/${gameId}/apikeys`)).keys; } catch (e) { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
      box.innerHTML = keys.length ? keys.map((k) => `<div class="row-item"><div class="grow"><b>${esc(k.name)}</b><span class="sub">${esc(k.role)} · ends in ${esc(k.hint)} · made by ${esc(k.createdByName)} · ${k.lastUsed ? "used " + ago(k.lastUsed) : "not used yet"}</span></div><button class="btn btn-sm btn-danger" data-rmkey="${esc(k.id)}">Remove</button></div>`).join("") : `<p class="muted">No keys yet.</p>`;
      $$("[data-rmkey]", box).forEach((b) => (b.onclick = async () => { try { await call(`/games/${gameId}/apikeys/${b.dataset.rmkey}`, { method: "DELETE" }); toast("Key removed", "It stops working straight away.", "key-round"); drawKeys(); } catch (e) { toast("Couldn't remove it", e.message, "triangle-alert"); } }));
      paint();
    };
    drawKeys();
    $("#newkey")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const { key } = await call(`/games/${gameId}/apikeys`, { method: "POST", body: JSON.stringify({ name: $("#k-name").value.trim(), role: $("#k-role").value }) });
        const mcp = JSON.stringify({ "admin-hub": { command: "node", args: ["C:/path/to/admin-hub-mcp.mjs"], env: { ADMIN_HUB_KEY: key } } }, null, 2);
        modal(`${mhead("Your API key", "Shown once. Copy it now.")}<div class="modal-body"><div class="keybox"><code>${esc(key)}</code><button class="btn btn-sm" id="copykey">${ic("copy")}Copy</button></div><p class="muted">Keep it secret, like a password. Anyone with it can act on this game as ${esc($("#k-role").value)}.</p><p style="margin-bottom:6px"><b>For Claude or another AI tool</b>: download <a href="https://github.com/FatalQuackers/admin-hub/raw/main/mcp/admin-hub-mcp.mjs">admin-hub-mcp.mjs</a> and add this to its MCP settings:</p><pre class="codebox">${esc(mcp)}</pre><p class="muted">Scripts and bots: send it as <code>Authorization: Bearer</code> to the API. See the <a href="../docs/" target="_blank" rel="noopener">docs</a>.</p><div class="modal-actions"><button class="btn btn-accent" data-close>I've copied it</button></div></div>`, (m) => { $("#copykey", m).onclick = () => navigator.clipboard.writeText(key).then(() => toast("Copied", "", "copy")); });
        $("#k-name").value = ""; drawKeys();
      } catch (err) { toast("Couldn't make a key", err.message, "triangle-alert"); }
    });
    $("#rotate")?.addEventListener("click", () => modal(`${mhead("Make a new key?", "")}<div class="modal-body"><p class="muted">The old key stops working straight away. Servers won't connect until you paste the new key and publish.</p><div class="modal-actions"><button class="btn" data-close>Cancel</button><button class="btn btn-accent" id="ok">Make new key</button></div></div>`, (m) => { $("#ok", m).onclick = async () => { try { const { key } = await call(`/games/${gameId}/key`, { method: "POST" }); closeModal(); stopPolling(); showKey({ id: gameId, name: G.game.name }, key, false); } catch (e) { toast("Couldn't make a key", e.message, "triangle-alert"); } }; }));
    $("#disconnect")?.addEventListener("click", () => modal(`${mhead(`Disconnect ${esc(G.game.name)}?`, "")}<div class="modal-body"><p class="muted">This deletes its staff list, activity and reports from Admin Hub and can't be undone.</p><div class="modal-actions"><button class="btn" data-close>Cancel</button><button class="btn btn-danger" id="ok">Disconnect</button></div></div>`, (m) => { $("#ok", m).onclick = async () => { try { await call(`/games/${gameId}`, { method: "DELETE" }); closeModal(); stopPolling(); games = games.filter((g) => g.id !== gameId); store.set("game", null); showGames(); toast("Game disconnected", "", "unplug"); } catch (e) { toast("Couldn't disconnect", e.message, "triangle-alert"); } }; }));
  };

  // ---------- boot ----------
  $("#switch-game").onclick = () => { stopPolling(); store.set("game", null); showGames(); };
  $("#signout").onclick = signOut;
  $("#theme-toggle").onclick = () => { store.set("theme", theme() === "dark" ? "light" : "dark"); applyTheme(); };
  async function boot() {
    if (!session) return showSignIn();
    try {
      const r = await call("/me");
      me = r.user; games = r.games;
      const saved = store.get("game");
      if (saved && games.some((g) => g.id === saved)) openGame(saved); else showGames();
    } catch { /* call() already showed sign-in */ }
  }
  boot();
}
