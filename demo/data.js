/* Sample data for the Admin Hub prototype. Generated in the browser with a fixed seed. */
window.FWP = (() => {
  "use strict";
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = (a) => a[Math.floor(rand() * a.length)];
  const int = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const now = () => Date.now();
  const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;

  const ranks = ["Trial Moderator", "Moderator", "Admin", "Head Admin", "Owner"]; // index = power
  const rankPower = (r) => ranks.indexOf(r);

  const games = [
    { id: "pd", name: "Parcel Dash", regions: ["US East", "US West", "EU West", "EU Central", "Asia SE", "Oceania"], max: 24, version: "v1.8.2", tools: ["Speed Coil", "Gravity Coil", "Grapple Hook", "Parcel Launcher"], servers: 9 },
    { id: "fa", name: "Fishing Adventures", regions: ["US East", "US Central", "EU West", "Asia East", "Oceania"], max: 16, version: "v0.9.4", tools: ["Starter Rod", "Frost Rod", "Ember Rod", "Moonfall Net"], servers: 6 },
  ];

  // ---------- avatars ----------
  const bgs = ["#2f3a8f", "#1f7a5a", "#8a3b1c", "#5b3a9b", "#11657e", "#7a5418", "#2c5fc2", "#8c2a5d", "#3b4250", "#246b3b"];
  const skins = ["#f5c99b", "#e0a878", "#c68856", "#8d5a3b", "#f2d6b3", "#ffd65a"];
  const hairs = ["#1d1d1f", "#5a3a22", "#d9a441", "#a33b2b", "#e8e8e8", "#3a4bd8", "#222"];
  const shirts = ["#e94e4e", "#3fa7f5", "#2fc28a", "#f5b640", "#9a6cf0", "#f2f3f5", "#1e1f24", "#ff7aa2"];
  const look = () => ({ bg: pick(bgs), skin: pick(skins), hair: pick(hairs), shirt: pick(shirts), hat: rand() < 0.3 });

  // ---------- names ----------
  const A = ["Turbo", "Pixel", "Noodle", "Shadow", "Cosmic", "Frosty", "Bacon", "Crimson", "Lucky", "Rapid", "Sneaky", "Mega", "Silent", "Golden", "Dizzy", "Neon", "Captain", "Sir", "Tiny", "Wild", "Epic", "Sunny", "Mystic", "Hyper"];
  const B = ["Duck", "Fox", "Gamer", "Ninja", "Builder", "Toast", "Panda", "Racer", "Wizard", "Shark", "Bean", "Rider", "Knight", "Cat", "Pilot", "Moose", "Blox", "Taco", "Comet", "Otter", "Courier", "Angler", "Frog", "Yeti"];
  const firsts = ["Alex", "Sam", "Mia", "Leo", "Zoe", "Max", "Ava", "Kai", "Noah", "Ivy", "Eli", "Luna", "Finn", "Ruby", "Theo", "Nova"];
  const used = new Set(["DemoAdmin", "GameOwner", "NightShiftMod", "HelperHannah", "BuilderBen", "QuietQuinn"]);
  function username() {
    let n;
    do {
      const r = rand();
      n = r < 0.5 ? pick(A) + pick(B) + (rand() < 0.6 ? int(1, 999) : "") : r < 0.8 ? pick(A).toLowerCase() + "_" + pick(B).toLowerCase() + int(1, 99) : pick(firsts) + pick(B) + int(10, 2099);
    } while (used.has(n));
    used.add(n);
    return n;
  }

  const chatNormal = ["anyone wanna trade", "how do i get on the roof", "lol", "gg", "this map is huge", "who has the speed coil", "brb", "can someone help me", "wait how did you get there", "im lagging so bad", "nice one", "add me", "race me to the tower", "how much is vip", "ok", "omg i dropped my parcel", "first time playing this is fun", "where is the shop", "thx!", "follow me i know a shortcut"];
  const chatBad = ["imagine not having fly hacks lol", "join my server for free robux", "ur so trash uninstall", "get speed hacks at my link", "i can teleport lol watch", "spam spam spam spam spam"];
  const reasonsReport = ["Flying around the map", "Teleporting to every delivery", "Saying mean things in chat", "Killing people at spawn", "Scamming in trades", "Speed hacking", "Advertising a scam link"];
  const warnReasons = ["Spamming chat", "Bad language", "Trolling new players", "Spawn killing"];
  const banReasons = ["Exploiting (fly)", "Exploiting (speed)", "Scam links in chat", "Harassing players", "Teleport exploit"];

  const staff = [
    { name: "GameOwner", rank: "Owner", look: look(), online: false, added: now() - 300 * DAY },
    { name: "DemoAdmin", rank: "Head Admin", look: { bg: "#6c47ff", skin: "#ffd65a", hair: "#1d1d1f", shirt: "#f2f3f5", hat: false }, online: true, me: true, added: now() - 120 * DAY },
    { name: "BuilderBen", rank: "Admin", look: look(), online: true, added: now() - 80 * DAY },
    { name: "NightShiftMod", rank: "Moderator", look: look(), online: true, added: now() - 40 * DAY },
    { name: "HelperHannah", rank: "Moderator", look: look(), online: true, added: now() - 18 * DAY },
    { name: "QuietQuinn", rank: "Trial Moderator", look: look(), online: false, added: now() - 4 * DAY },
  ];
  const staffBy = (n) => staff.find((s) => s.name === n);
  const otherStaff = () => staff.filter((s) => !s.me).map((s) => s.name);

  // ---------- players ----------
  const players = {};
  let pid = 1;
  function makePlayer(gameId, serverId, opts = {}) {
    const user = username();
    const bad = !!opts.bad;
    const p = {
      id: pid++, user, display: rand() < 0.4 ? pick(firsts) + (rand() < 0.5 ? pick(B) : "") : user.replace(/_/g, " ").replace(/\d+$/, ""),
      userId: int(100000000, 5999999999), look: look(), game: gameId, server: serverId,
      joined: now() - int(1, 80) * MIN, accountAge: int(3, 3200), playtime: int(20, 18000), visits: int(1, 400),
      firstSeen: now() - int(1, 500) * DAY, lastSeen: now(), history: [], chat: [], banned: null, notes: [], bad,
    };
    if (!serverId) p.lastSeen = now() - int(1, 30 * 24) * HOUR;
    const lines = int(5, 12);
    for (let i = 0; i < lines; i++) p.chat.push({ t: now() - (lines - i) * int(1, 4) * MIN, text: bad && rand() < 0.5 ? pick(chatBad) : pick(chatNormal) });
    if (rand() < 0.14 || bad) p.history.push({ kind: "warn", title: "Warned", reason: pick(warnReasons), by: pick(otherStaff()), t: now() - int(2, 60) * DAY });
    if (rand() < 0.05 || (bad && rand() < 0.5)) {
      const t = now() - int(70, 200) * DAY;
      p.history.push({ kind: "ban", title: "Banned for 1 day", reason: pick(banReasons), by: pick(otherStaff()), t, evidence: "Clip in Team Connect" });
      p.history.push({ kind: "unban", title: "Ban ended", reason: "", by: "System", t: t + DAY });
    }
    p.history.sort((a, b) => b.t - a.t);
    players[p.id] = p;
    return p;
  }

  const servers = {};
  games.forEach((g) => {
    servers[g.id] = [];
    for (let i = 0; i < g.servers; i++) {
      const region = g.regions[i % g.regions.length];
      const n = servers[g.id].filter((s) => s.region === region).length + 1;
      const s = { id: `${g.id}-${i + 1}`, game: g.id, name: `${region} ${n}`, region, max: g.max, uptime: int(4, 600), players: [], locked: false, staff: [] };
      const fill = i === 0 ? g.max - 1 : int(Math.floor(g.max * 0.3), g.max - 2);
      for (let k = 0; k < fill; k++) s.players.push(makePlayer(g.id, s.id, { bad: rand() < 0.04 }).id);
      servers[g.id].push(s);
    }
    // offline players who have played before
    for (let k = 0; k < 40; k++) makePlayer(g.id, null);
  });
  servers.pd[1].staff.push("NightShiftMod");
  servers.pd[4].staff.push("BuilderBen");
  servers.fa[0].staff.push("HelperHannah");
  staffBy("DemoAdmin").server = null;

  // ---------- bans (Roblox Ban API style) ----------
  function addBan(p, length, reason, by, ago, opts = {}) {
    const t = now() - ago;
    const lengths = { "1 hour": HOUR, "1 day": DAY, "3 days": 3 * DAY, "7 days": 7 * DAY, "30 days": 30 * DAY, Permanent: null };
    const ms = lengths[length];
    p.banned = { length, reason, by, t, until: ms === null ? null : t + ms, alts: !!opts.alts, universe: opts.universe !== false, note: opts.note || "", evidence: opts.evidence || "" };
    p.history.unshift({ kind: "ban", title: length === "Permanent" ? "Banned permanently" : `Banned for ${length}`, reason, by, t, evidence: opts.evidence || "", note: opts.note || "" });
    if (p.server) {
      const s = servers[p.game].find((x) => x.id === p.server);
      if (s) s.players = s.players.filter((id) => id !== p.id);
      p.server = null;
    }
  }
  games.forEach((g) => {
    const offline = Object.values(players).filter((p) => p.game === g.id && !p.server && !p.banned);
    for (let i = 0; i < (g.id === "pd" ? 9 : 5); i++) {
      const p = offline[i];
      p.bad = true;
      const len = pick(["1 day", "3 days", "7 days", "30 days", "Permanent", "Permanent"]);
      const maxH = { "1 day": 20, "3 days": 60, "7 days": 150, "30 days": 600, Permanent: 480 }[len];
      addBan(p, len, pick(banReasons), pick(otherStaff()), int(1, maxH) * HOUR, { alts: rand() < 0.4, evidence: rand() < 0.5 ? "Video clip" : "" });
    }
  });

  // ---------- reports ----------
  const reports = [];
  let rid = 1;
  function makeReport(gameId, ageMin) {
    const list = servers[gameId].filter((s) => s.players.length > 3);
    const s = pick(list);
    const pool = s.players.map((id) => players[id]);
    const against = pool.find((p) => p.bad && !reports.some((r) => r.against === p.id && r.status === "open")) || pick(pool);
    against.bad = true;
    against.chat.push({ t: now() - ageMin * MIN, text: pick(chatBad) });
    let from = pick(pool);
    if (from === against) from = pool.find((p) => p !== against);
    const r = { id: rid++, game: gameId, server: s.id, against: against.id, from: from.id, reason: pick(reasonsReport), t: now() - ageMin * MIN, status: "open" };
    reports.unshift(r);
    return r;
  }
  makeReport("pd", 2); makeReport("pd", 9); makeReport("pd", 23); makeReport("fa", 6); makeReport("fa", 31);

  // ---------- activity log ----------
  const audit = [];
  [
    ["NightShiftMod", "Kick", "Exploiting (fly)", 34, "pd"],
    ["GameOwner", "Announce", "Double coins weekend is live!", 95, "pd"],
    ["BuilderBen", "Ban", "Toxic chat, 3rd warning (7 days)", 180, "pd"],
    ["HelperHannah", "Warn", "Spamming trade requests", 240, "pd"],
    ["NightShiftMod", "Shutdown", "Server lagging after update", 420, "pd"],
    ["BuilderBen", "Speed", "Event host speed 40", 500, "pd"],
    ["HelperHannah", "Kick", "AFK in event area", 50, "fa"],
    ["GameOwner", "Announce", "New island: Moonfall is open", 300, "fa"],
  ].forEach(([who, action, detail, m, game]) => {
    const target = ["Announce", "Shutdown"].includes(action) ? "" : username();
    audit.push({ t: now() - m * MIN, staff: who, action, target, detail, server: pick(servers[game]).name, via: "Admin Hub module", game });
  });

  // ---------- Team Connect ----------
  const chat = [
    { by: "BuilderBen", t: now() - 52 * MIN, text: "Hosting the rooftop race in EU Central 1 at the top of the hour, I'll handle speed boosts." },
    { by: "NightShiftMod", t: now() - 21 * MIN, text: "Keep an eye on this one, flying around the map again.", card: null },
    { by: "HelperHannah", t: now() - 19 * MIN, text: "On it, joining now." },
    { by: "NightShiftMod", t: now() - 6 * MIN, text: "Thanks! Kicked from my server, if they rejoin yours go ahead and ban." },
  ];
  const flaggedPd = reports.find((r) => r.game === "pd");
  chat[1].card = flaggedPd ? flaggedPd.against : null;
  const staffReplies = ["Got it 👍", "Thanks, logging it.", "I'll take the next report.", "Event starting in 5, anyone free to help?", "That server is calm now.", "Can someone check Asia SE 1? Ping is spiking.", "Nice catch."];

  // ---------- commands ----------
  const P = { type: "player", label: "Players" };
  const P1 = { type: "player", label: "Player", single: true };
  const commands = [
    { id: "kick", name: "Kick", icon: "log-out", cat: "Moderation", desc: "Remove from the server", rank: "Trial Moderator", params: [P, { type: "text", label: "Reason", placeholder: "What did they do?" }] },
    { id: "ban", name: "Ban", icon: "ban", cat: "Moderation", desc: "Ban with Roblox Ban API", rank: "Moderator", params: [P, { type: "choice", label: "Duration", options: ["1 hour", "1 day", "7 days", "30 days", "Permanent"], value: "1 day" }, { type: "text", label: "Reason", placeholder: "Exploiting (fly)" }] },
    { id: "unban", name: "Unban", icon: "rotate-ccw", cat: "Moderation", desc: "Lift a ban by username", rank: "Admin", params: [{ type: "text", label: "Username", placeholder: "TurboDuck12" }] },
    { id: "warn", name: "Warn", icon: "triangle-alert", cat: "Moderation", desc: "Send a warning", rank: "Trial Moderator", params: [P, { type: "text", label: "Reason", placeholder: "Spamming chat" }] },
    { id: "mute", name: "Mute", icon: "mic-off", cat: "Moderation", desc: "Stop them chatting", rank: "Trial Moderator", params: [P, { type: "slider", label: "Minutes", min: 1, max: 60, step: 1, value: 10, unit: "min" }] },
    { id: "unmute", name: "Unmute", icon: "mic", cat: "Moderation", desc: "Let them chat again", rank: "Trial Moderator", params: [P] },
    { id: "teleport", name: "Teleport", icon: "send", cat: "Player", desc: "Move to another server", rank: "Moderator", params: [P, { type: "server", label: "To server" }] },
    { id: "bring", name: "Bring", icon: "magnet", cat: "Player", desc: "Pull players to you", rank: "Moderator", params: [P] },
    { id: "goto", name: "Go to", icon: "navigation", cat: "Player", desc: "Jump to a player", rank: "Trial Moderator", params: [P1] },
    { id: "spectate", name: "Spectate", icon: "eye", cat: "Player", desc: "Watch their screen", rank: "Trial Moderator", params: [P1] },
    { id: "freeze", name: "Freeze", icon: "snowflake", cat: "Player", desc: "Lock them in place", rank: "Moderator", params: [P] },
    { id: "unfreeze", name: "Unfreeze", icon: "sun", cat: "Player", desc: "Let them move again", rank: "Moderator", params: [P] },
    { id: "heal", name: "Heal", icon: "heart-pulse", cat: "Player", desc: "Full health", rank: "Moderator", params: [P] },
    { id: "respawn", name: "Respawn", icon: "refresh-ccw", cat: "Player", desc: "Reset their character", rank: "Moderator", params: [P] },
    { id: "speed", name: "Speed", icon: "gauge", cat: "Player", desc: "Set walk speed", rank: "Admin", params: [P, { type: "slider", label: "Walk speed", min: 0, max: 100, step: 1, value: 16 }] },
    { id: "jump", name: "Jump power", icon: "arrow-big-up", cat: "Player", desc: "Set jump height", rank: "Admin", params: [P, { type: "slider", label: "Jump power", min: 0, max: 200, step: 5, value: 50 }] },
    { id: "fly", name: "Fly", icon: "plane", cat: "Player", desc: "Toggle flying", rank: "Admin", params: [P] },
    { id: "god", name: "God mode", icon: "shield", cat: "Player", desc: "Can't take damage", rank: "Admin", params: [P] },
    { id: "invisible", name: "Invisible", icon: "eye-off", cat: "Player", desc: "Hide their character", rank: "Admin", params: [P] },
    { id: "give", name: "Give tool", icon: "package", cat: "Player", desc: "Give an item", rank: "Admin", params: [P, { type: "choice", label: "Tool", options: "TOOLS" }] },
    { id: "announce", name: "Announce", icon: "megaphone", cat: "Server", desc: "Banner for everyone", rank: "Moderator", params: [{ type: "text", label: "Message", placeholder: "Double coins weekend starts now!" }, { type: "server", label: "Servers", all: true }] },
    { id: "notify", name: "Notify", icon: "bell", cat: "Server", desc: "Private message", rank: "Trial Moderator", params: [P, { type: "text", label: "Message", placeholder: "Please stop spawn killing" }] },
    { id: "slowmode", name: "Slow mode", icon: "timer", cat: "Server", desc: "Limit chat speed", rank: "Moderator", params: [{ type: "server", label: "Server", all: true }, { type: "slider", label: "Seconds between messages", min: 0, max: 30, step: 1, value: 5, unit: "s" }] },
    { id: "lock", name: "Lock server", icon: "lock", cat: "Server", desc: "Stop new joins", rank: "Admin", params: [{ type: "server", label: "Server" }] },
    { id: "timeofday", name: "Time of day", icon: "clock", cat: "Server", desc: "Change the sky", rank: "Admin", params: [{ type: "server", label: "Server", all: true }, { type: "slider", label: "Hour", min: 0, max: 24, step: 1, value: 14, unit: ":00" }] },
    { id: "shutdown", name: "Shut down", icon: "power", cat: "Server", desc: "Close one server", rank: "Head Admin", params: [{ type: "server", label: "Server" }] },
    { id: "shutdownall", name: "Shut down all", icon: "power-off", cat: "Server", desc: "Close every server", rank: "Owner", params: [] },
    { id: "countdown", name: "Countdown", icon: "hourglass", cat: "Events", desc: "Big on-screen timer", rank: "Moderator", params: [{ type: "text", label: "Label", placeholder: "Rooftop race starts in" }, { type: "slider", label: "Seconds", min: 3, max: 120, step: 1, value: 10, unit: "s" }, { type: "server", label: "Server", all: true }] },
    { id: "givecoins", name: "Give coins", icon: "coins", cat: "Events", desc: "Custom command", rank: "Admin", custom: true, runs: "GiveCoins", params: [P, { type: "slider", label: "Coins", min: 10, max: 5000, step: 10, value: 250 }] },
  ];
  const categories = [
    { id: "Moderation", icon: "gavel" }, { id: "Player", icon: "user-round" }, { id: "Server", icon: "server" }, { id: "Events", icon: "party-popper" },
  ];

  const permissions = [
    { id: "kick", label: "Kick and warn" },
    { id: "ban", label: "Timed bans" },
    { id: "permban", label: "Permanent bans" },
    { id: "unban", label: "Unban" },
    { id: "player", label: "Player commands" },
    { id: "announce", label: "Announcements" },
    { id: "server", label: "Server controls" },
    { id: "staff", label: "Manage staff" },
    { id: "customize", label: "Customize panel" },
  ];
  const defaultPerms = {
    "Trial Moderator": ["kick"],
    Moderator: ["kick", "ban", "player", "announce"],
    Admin: ["kick", "ban", "unban", "player", "announce", "server"],
    "Head Admin": ["kick", "ban", "permban", "unban", "player", "announce", "server", "staff", "customize"],
    Owner: permissions.map((p) => p.id),
  };

  return {
    rand, pick, int, now, MIN, HOUR, DAY, ranks, rankPower, games, servers, players, staff, staffBy, reports, audit, chat, staffReplies,
    commands, categories, permissions, defaultPerms, makePlayer, makeReport, addBan, username, chatNormal, chatBad,
  };
})();
