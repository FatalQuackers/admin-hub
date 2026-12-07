#!/usr/bin/env node
// Admin Hub by RUSHED: MCP server
// Lets AI tools that speak MCP (Claude, and others) see your game's servers and players,
// read chat and activity, and run commands, with the role of the API key you give it.
//
// Setup: on the Admin Hub website open Settings > Developer API keys, make a key, then add this
// to your AI tool's MCP settings (Claude Desktop: Settings > Developer > Edit config):
//
//   "admin-hub": { "command": "node", "args": ["C:/path/to/admin-hub-mcp.mjs"], "env": { "ADMIN_HUB_KEY": "ahk_..." } }
//
// Needs Node 18 or newer. No packages to install.

const API = process.env.ADMIN_HUB_API || "https://ddaxsaaqljibhhatyhpz.supabase.co/functions/v1/ah-api/v1";
const KEY = process.env.ADMIN_HUB_KEY || "";

// ---------- Admin Hub API ----------
async function call(path, init = {}) {
  if (!KEY) throw new Error("Set ADMIN_HUB_KEY to an API key from the Admin Hub website (Settings > Developer API keys).");
  const r = await fetch(API + path, { ...init, headers: { authorization: `Bearer ${KEY}`, "content-type": "application/json", ...(init.headers || {}) } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || `Admin Hub said ${r.status}`);
  return body;
}

// built-in Admin Hub commands and the values each takes
const BUILT_IN = {
  kick: { rank: "Trial Moderator", players: true, values: { text: "reason" } },
  warn: { rank: "Trial Moderator", players: true, values: { text: "reason" } },
  mute: { rank: "Trial Moderator", players: true, values: { number: "minutes" } },
  unmute: { rank: "Trial Moderator", players: true },
  notify: { rank: "Trial Moderator", players: true, values: { text: "message" } },
  ban: { rank: "Moderator", players: true, values: { duration: "seconds, -1 = permanent (Head Admin+)", text: "reason", alts: "true to ban alt accounts" } },
  unban: { rank: "Admin", values: { username: "Roblox username" } },
  freeze: { rank: "Moderator", players: true }, unfreeze: { rank: "Moderator", players: true },
  heal: { rank: "Moderator", players: true }, respawn: { rank: "Moderator", players: true },
  speed: { rank: "Admin", players: true, values: { number: "walk speed" } },
  jump: { rank: "Admin", players: true, values: { number: "jump power" } },
  fly: { rank: "Admin", players: true }, god: { rank: "Admin", players: true }, invisible: { rank: "Admin", players: true },
  announce: { rank: "Moderator", values: { text: "message" } },
  say: { rank: "Trial Moderator", values: { text: "message shown in game chat as [Staff]" } },
  countdown: { rank: "Moderator", values: { number: "seconds", text: "label" } },
  slowmode: { rank: "Moderator", values: { number: "seconds between messages, 0 = off" } },
  time: { rank: "Admin", values: { number: "hour 0-24" } },
  lock: { rank: "Admin" }, shutdown: { rank: "Head Admin", values: { text: "reason" } },
};

async function live() { return call("/live"); }
function allPlayers(l) { return l.servers.flatMap((s) => s.players.map((p) => ({ ...p, server: s.job_id }))); }

// match names or user IDs to players online and group them by server
function resolvePlayers(l, list) {
  const online = allPlayers(l);
  const found = [], missing = [];
  for (const q of list || []) {
    const s = String(q).toLowerCase();
    const p = online.find((x) => String(x.userId) === s || x.name.toLowerCase() === s || (x.display || "").toLowerCase() === s)
      || online.find((x) => x.name.toLowerCase().startsWith(s));
    p ? found.push(p) : missing.push(q);
  }
  const byServer = {};
  for (const p of found) (byServer[p.server] ||= []).push(p.userId);
  return { byServer, found, missing };
}

async function waitFor(ids) {
  for (let i = 0; i < 10; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const { commands } = await call(`/commands?ids=${ids.join(",")}`);
    if (commands.every((c) => ["done", "failed", "expired"].includes(c.status))) return commands;
  }
  return (await call(`/commands?ids=${ids.join(",")}`)).commands;
}

async function queue(name, values, server) {
  const { ids } = await call("/commands", { method: "POST", body: JSON.stringify({ name, values, server }) });
  return ids;
}

// ---------- tools ----------
const tools = {
  overview: {
    description: "The game right now: servers, how many players, open reports, anti-exploit flags and recent staff activity. Start here.",
    inputSchema: { type: "object", properties: {} },
    run: async () => {
      const l = await live();
      return {
        game: l.game.name, yourRole: l.role,
        servers: l.servers.map((s) => ({ server: s.job_id, players: s.players.length, maxPlayers: s.max_players, locked: s.locked, uptimeMinutes: Math.round((s.uptime || 0) / 60), version: s.version })),
        openReports: l.reports.map((r) => ({ id: r.id, player: r.data.name, from: r.data.fromName, reason: r.data.reason, when: r.t })),
        antiExploitFlags: l.flags.map((f) => ({ id: f.id, player: f.data.name, type: f.data.type, value: f.data.value, confidence: f.data.confidence, when: f.t })),
        recentActivity: l.logs.slice(0, 15).map((x) => `${x.t} ${x.staff}: ${x.action} ${x.target || ""} ${x.detail || ""}`.trim()),
      };
    },
  },
  list_players: {
    description: "Everyone online, with their server, role and movement speed.",
    inputSchema: { type: "object", properties: {} },
    run: async () => allPlayers(await live()).map((p) => ({ name: p.name, display: p.display, userId: p.userId, role: p.role, server: p.server, speed: p.speed })),
  },
  look_up_player: {
    description: "A player's profile: account age, whether they're online, reports, anti-exploit flags, recent chat and staff actions. Works for offline players too.",
    inputSchema: { type: "object", properties: { player: { type: "string", description: "Roblox username or user ID" } }, required: ["player"] },
    run: async ({ player }) => {
      let id = /^\d+$/.test(String(player)) ? Number(player) : null;
      if (!id) { const { users } = await call(`/search?q=${encodeURIComponent(player)}`); id = users[0]?.id; }
      if (!id) throw new Error(`No Roblox user called ${player}`);
      const d = await call(`/players/${id}`);
      return { user: d.user, online: d.online, reports: d.reports.map((r) => ({ from: r.data.fromName, reason: r.data.reason, when: r.t })), flags: d.flags.map((f) => ({ type: f.data.type, value: f.data.value, when: f.t })), recentChat: d.chat.map((c) => c.data.text), staffActions: d.history };
    },
  },
  list_commands: {
    description: "Every command you can run: Admin Hub's own and the ones your game's admin system shares (with their fields and the role each needs).",
    inputSchema: { type: "object", properties: {} },
    run: async () => {
      const l = await live();
      return { yourRole: l.role, adminHub: BUILT_IN, gameCommands: (l.gameCommands || []).map((c) => ({ name: c.name, label: c.label, system: c.system, rank: c.rank, help: c.help, fields: c.params })) };
    },
  },
  run_command: {
    description: "Run an Admin Hub command (see list_commands). Give player names for player commands. Server commands go to every server unless you name one. Waits for the result.",
    inputSchema: {
      type: "object",
      properties: {
        command: { type: "string", description: "for example kick, warn, ban, announce, say, speed" },
        players: { type: "array", items: { type: "string" }, description: "usernames or user IDs, for player commands" },
        text: { type: "string", description: "reason or message" },
        number: { type: "number", description: "minutes, speed, seconds or hour, depending on the command" },
        duration: { type: "number", description: "ban length in seconds, -1 = permanent" },
        username: { type: "string", description: "for unban" },
        server: { type: "string", description: "a server id from overview, or all" },
      },
      required: ["command"],
    },
    run: async (a) => {
      const def = BUILT_IN[a.command];
      if (!def) throw new Error(`Unknown command ${a.command}. Use list_commands.`);
      const values = {};
      for (const k of ["text", "number", "duration", "username"]) if (a[k] !== undefined) values[k] = a[k];
      const l = await live();
      let ids = [];
      if (def.players) {
        const { byServer, missing } = resolvePlayers(l, a.players);
        if (!Object.keys(byServer).length) throw new Error(`None of those players are online: ${(a.players || []).join(", ")}`);
        for (const [server, targets] of Object.entries(byServer)) ids.push(...(await queue(a.command, { ...values, targets }, server)));
        const res = await waitFor(ids);
        return { results: res, notOnline: missing };
      }
      ids = await queue(a.command, values, a.server || (a.command === "unban" ? "any" : "all"));
      return { results: await waitFor(ids) };
    },
  },
  run_game_command: {
    description: "Run a command from your game's own admin system (names from list_commands, gameCommands). Put field values in args by their key; player fields take usernames.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        args: { type: "object", description: "field key -> value" },
        server: { type: "string", description: "for commands without a player field: a server id, or all" },
      },
      required: ["name"],
    },
    run: async ({ name, args = {}, server }) => {
      const l = await live();
      const def = (l.gameCommands || []).find((c) => c.name === name);
      if (!def) throw new Error(`Your game doesn't share a command called ${name}`);
      const pf = def.params.find((p) => p.kind === "players");
      if (pf) {
        const { byServer, missing } = resolvePlayers(l, [].concat(args[pf.key] || []));
        if (!Object.keys(byServer).length) throw new Error("None of those players are online");
        const ids = [];
        for (const [sv, targets] of Object.entries(byServer)) ids.push(...(await queue("bridge", { cmd: name, args: { ...args, [pf.key]: targets } }, sv)));
        return { results: await waitFor(ids), notOnline: missing };
      }
      const ids = await queue("bridge", { cmd: name, args }, server || "all");
      return { results: await waitFor(ids) };
    },
  },
  read_chat: {
    description: "Recent filtered chat from every server (kept 7 days). Pass after to get only newer messages.",
    inputSchema: { type: "object", properties: { after: { type: "number", description: "last message id you saw" } } },
    run: async ({ after = 0 }) => (await call(`/chat?after=${after}`)).chat.map((c) => ({ id: c.id, when: c.t, server: c.server, name: c.data.name, text: c.data.text, staff: !!c.data.staff })),
  },
  activity: {
    description: "The staff activity log: who did what, from the game or the website.",
    inputSchema: { type: "object", properties: {} },
    run: async () => (await call("/logs")).logs.map((x) => ({ when: x.t, staff: x.staff, action: x.action, target: x.target, detail: x.detail, from: x.source })),
  },
  dismiss: {
    description: "Mark a report or anti-exploit flag as dealt with.",
    inputSchema: { type: "object", properties: { id: { type: "number" } }, required: ["id"] },
    run: async ({ id }) => call(`/events/${id}/resolve`, { method: "POST" }),
  },
};

// ---------- MCP over stdio (JSON-RPC, one message per line) ----------
const send = (msg) => process.stdout.write(JSON.stringify(msg) + "\n");
async function handle(m) {
  if (m.method === "initialize") {
    return send({ jsonrpc: "2.0", id: m.id, result: { protocolVersion: m.params?.protocolVersion || "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "admin-hub", version: "1.0.0" },
      instructions: "Admin Hub by RUSHED: moderate a Roblox game. Start with overview. Commands check your API key's role, and the game checks it again." } });
  }
  if (m.method === "tools/list") {
    return send({ jsonrpc: "2.0", id: m.id, result: { tools: Object.entries(tools).map(([name, t]) => ({ name, description: t.description, inputSchema: t.inputSchema })) } });
  }
  if (m.method === "tools/call") {
    const t = tools[m.params?.name];
    if (!t) return send({ jsonrpc: "2.0", id: m.id, error: { code: -32602, message: "Unknown tool" } });
    try {
      const out = await t.run(m.params.arguments || {});
      return send({ jsonrpc: "2.0", id: m.id, result: { content: [{ type: "text", text: JSON.stringify(out, null, 2) }] } });
    } catch (e) {
      return send({ jsonrpc: "2.0", id: m.id, result: { content: [{ type: "text", text: String(e.message || e) }], isError: true } });
    }
  }
  if (m.method === "ping") return send({ jsonrpc: "2.0", id: m.id, result: {} });
  if (m.id !== undefined && m.method) send({ jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "Method not found" } });
}
let buf = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buf += chunk;
  let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!line) continue;
    try { handle(JSON.parse(line)); } catch { /* ignore bad lines */ }
  }
});
