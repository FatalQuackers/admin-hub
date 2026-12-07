// Admin Hub by RUSHED: website API
// Sign in with Roblox (official OAuth 2.0 with PKCE), connect games, read live data and send commands.
// Settings: AH_SITE_ORIGIN (optional). Sign-in uses the Admin Hub Verify game; its key hash lives in ah_config.
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const SITE_ORIGIN = Deno.env.get("AH_SITE_ORIGIN") ?? "https://fatalquackers.github.io";
const VERIFY_PLACE_ID = Number(Deno.env.get("AH_VERIFY_PLACE_ID") ?? "0");
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const ROLES = ["Trial Moderator", "Moderator", "Admin", "Head Admin", "Owner"];
const power = (r: string | null | undefined) => (r ? ROLES.indexOf(r) + 1 : 0);
// the lowest role that can run each command from the website (the game checks again)
const COMMAND_RANK: Record<string, string> = {
  kick: "Trial Moderator", warn: "Trial Moderator", say: "Trial Moderator", bridge: "Trial Moderator", mute: "Trial Moderator", unmute: "Trial Moderator", notify: "Trial Moderator",
  ban: "Moderator", teleport: "Moderator", freeze: "Moderator", unfreeze: "Moderator", heal: "Moderator", respawn: "Moderator",
  announce: "Moderator", slowmode: "Moderator", countdown: "Moderator",
  unban: "Admin", speed: "Admin", jump: "Admin", fly: "Admin", god: "Admin", invisible: "Admin", give: "Admin", lock: "Admin", time: "Admin",
  shutdown: "Head Admin",
};

const cors = {
  "access-control-allow-origin": SITE_ORIGIN,
  "access-control-allow-headers": "authorization, content-type",
  "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
  "vary": "origin",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });
const fail = (message: string, status = 400) => json({ error: message }, status);

const enc = new TextEncoder();
const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
const sha256 = async (s: string) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const randomToken = (bytes = 32) => b64url(crypto.getRandomValues(new Uint8Array(bytes)));
const ALNUM = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
const newGameKey = () => "ah_live_" + Array.from(crypto.getRandomValues(new Uint8Array(40)), (b) => ALNUM[b % ALNUM.length]).join("");

async function robloxJson(url: string, init?: RequestInit) {
  const r = await fetch(url, init);
  if (!r.ok) return null;
  return await r.json().catch(() => null);
}

// ---------- sessions ----------
async function currentUser(req: Request) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const { data } = await db.from("ah_sessions").select("roblox_id, expires_at, ah_users(username, display_name)")
    .eq("token_hash", await sha256(token)).maybeSingle();
  if (!data || new Date(data.expires_at) < new Date()) return null;
  const u = (data as any).ah_users;
  return { id: Number(data.roblox_id), username: u?.username as string, display: (u?.display_name ?? u?.username) as string, token };
}

// staff set up in the game itself (plugin Staff tab), saved by the hub from check-ins
type GameStaff = { ownerId: number | null; groupId: number; groupRanks: Record<string, number>; users: { userId: number; role: string }[] };
async function gameStaff(gameId: string): Promise<GameStaff | null> {
  const { data } = await db.from("ah_config").select("value").eq("key", `staff:${gameId}`).maybeSingle();
  try { return data ? JSON.parse(data.value) : null; } catch { return null; }
}
async function groupRanksOf(userId: number): Promise<Record<number, number>> {
  const r = await robloxJson(`https://groups.roblox.com/v2/users/${userId}/groups/roles`);
  const out: Record<number, number> = {};
  for (const g of r?.data ?? []) if (g?.group?.id) out[Number(g.group.id)] = Number(g.role?.rank ?? 0);
  return out;
}
// the game's real owner, asked of Roblox (a group game's owner is the group's owner); cached for 10 minutes
const ownerCache = new Map<number, { id: number | null; at: number }>();
async function trueOwner(universeId: number): Promise<number | null> {
  const hit = ownerCache.get(universeId);
  if (hit && Date.now() - hit.at < 600_000) return hit.id;
  const g = await robloxJson(`https://games.roblox.com/v1/games?universeIds=${universeId}`);
  const creator = g?.data?.[0]?.creator;
  let id: number | null = null;
  if (creator?.type === "User") id = Number(creator.id);
  else if (creator?.type === "Group") id = Number((await robloxJson(`https://groups.roblox.com/v1/groups/${creator.id}`))?.owner?.userId ?? 0) || null;
  ownerCache.set(universeId, { id, at: Date.now() });
  return id;
}

// staff roles from the game's own setup, including co-owners the game lists as Owner
function roleFromGame(cfg: GameStaff | null, userId: number, groups: Record<number, number> | null): string | null {
  if (!cfg) return null;
  let best: string | null = cfg.users?.find((u) => u.userId === userId)?.role ?? null;
  const rank = cfg.groupId && groups ? groups[cfg.groupId] : 0;
  if (rank) for (const [r, min] of Object.entries(cfg.groupRanks ?? {})) if (rank >= min && power(r) > power(best)) best = r;
  return best;
}
const higher = (a: string | null, b: string | null) => (power(b) > power(a) ? b : a);

async function roleIn(gameId: string, userId: number) {
  const { data: game } = await db.from("ah_games").select("id, owner_id, name, universe_id, key_hint").eq("id", gameId).maybeSingle();
  if (!game) return { game: null, role: null };
  if (Number(game.owner_id) === userId || (await trueOwner(Number(game.universe_id))) === userId) return { game, role: "Owner" };
  const { data: s } = await db.from("ah_staff").select("role").eq("game_id", gameId).eq("roblox_id", userId).maybeSingle();
  const cfg = await gameStaff(gameId);
  const groups = cfg?.groupId ? await groupRanksOf(userId) : null;
  return { game, role: higher((s?.role as string) ?? null, roleFromGame(cfg, userId, groups)) };
}

async function log(gameId: string, staff: string, action: string, target = "", detail = "", server = "") {
  await db.from("ah_logs").insert({ game_id: gameId, staff, action, target, detail, server, source: "web" });
}

// ---------- Roblox lookups ----------
async function universeFromInput(input: string): Promise<number | null> {
  const m = input.match(/(\d{3,20})/);
  if (!m) return null;
  const id = m[1];
  const fromPlace = await robloxJson(`https://apis.roblox.com/universes/v1/places/${id}/universe`);
  if (fromPlace?.universeId) return Number(fromPlace.universeId);
  const asUniverse = await robloxJson(`https://games.roblox.com/v1/games?universeIds=${id}`);
  return asUniverse?.data?.length ? Number(id) : null;
}

async function userByName(username: string) {
  const r = await robloxJson("https://users.roblox.com/v1/usernames/users", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ usernames: [username], excludeBannedUsers: false }),
  });
  const u = r?.data?.[0];
  return u ? { id: Number(u.id), name: u.name as string, display: u.displayName as string } : null;
}

// the game's own staff setup with names, for the Staff page
async function describeGameStaff(gameId: string) {
  const cfg = await gameStaff(gameId);
  if (!cfg) return null;
  const ids = [...new Set([...(cfg.users ?? []).map((u) => u.userId), ...(cfg.ownerId ? [cfg.ownerId] : [])])].slice(0, 100);
  const names: Record<number, string> = {};
  if (ids.length) {
    const r = await robloxJson("https://users.roblox.com/v1/users", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ userIds: ids, excludeBannedUsers: false }) });
    for (const u of r?.data ?? []) names[Number(u.id)] = u.name;
  }
  const group = cfg.groupId ? await robloxJson(`https://groups.roblox.com/v1/groups/${cfg.groupId}`) : null;
  return {
    owner: cfg.ownerId ? { userId: cfg.ownerId, username: names[cfg.ownerId] ?? String(cfg.ownerId) } : null,
    users: (cfg.users ?? []).map((u) => ({ ...u, username: names[u.userId] ?? String(u.userId) })),
    groupId: cfg.groupId || 0, groupName: group?.name ?? null, groupRanks: cfg.groupRanks ?? {},
  };
}

// developer API keys live in ah_config as apikey:<sha256 of the key>
type ApiKey = { gameId: string; name: string; role: string; createdBy: number; lastUsed: string | null; hash: string };
async function apiKeyFrom(key: string): Promise<ApiKey | null> {
  if (!/^ahk_[A-Za-z0-9_-]{20,80}$/.test(key)) return null;
  const hash = await sha256(key);
  const { data } = await db.from("ah_config").select("value").eq("key", `apikey:${hash}`).maybeSingle();
  if (!data) return null;
  let v: any; try { v = JSON.parse(data.value); } catch { return null; }
  // note when it was last used, at most every 10 minutes
  if (!v.lastUsed || Date.now() - Date.parse(v.lastUsed) > 600_000) {
    v.lastUsed = new Date().toISOString();
    await db.from("ah_config").update({ value: JSON.stringify(v) }).eq("key", `apikey:${hash}`);
  }
  return { ...v, hash };
}

async function headshots(ids: number[]): Promise<Record<number, string>> {
  if (!ids.length) return {};
  const r = await robloxJson(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${ids.join(",")}&size=150x150&format=Png&isCircular=false`);
  const out: Record<number, string> = {};
  for (const t of r?.data ?? []) if (t.imageUrl) out[Number(t.targetId)] = t.imageUrl;
  return out;
}

// ---------- routes ----------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const url = new URL(req.url);
  const path = url.pathname.replace(/^.*\/ah-api/, "").replace(/\/+$/, "") || "/";
  const parts = path.split("/").filter(Boolean);

  try {
    // ----- sign in by joining the Admin Hub Verify game -----
    // 1. the website asks for a code; it gets the code to show and a private "poll" token
    if (path === "/auth/code" && req.method === "POST") {
      const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => CODE_CHARS[b % CODE_CHARS.length]).join("");
      const poll = randomToken(32);
      const { error } = await db.from("ah_login_codes").insert({ code, poll_hash: await sha256(poll) });
      if (error) return fail("Couldn't make a code, try again", 500);
      return json({ code, poll, placeId: VERIFY_PLACE_ID, expiresIn: 600 });
    }

    // 2. the Verify game's server confirms who typed the code (Roblox tells the server who is playing)
    if (path === "/auth/game" && req.method === "POST") {
      const key = req.headers.get("x-verify-key") ?? "";
      const { data: cfg } = await db.from("ah_config").select("value").eq("key", "verify_key_hash").maybeSingle();
      if (!cfg || !key || (await sha256(key)) !== cfg.value) return fail("Not the Verify game", 401);
      const body = await req.json().catch(() => ({}));
      const code = String(body.code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
      const id = Number(body.userId);
      if (code.length !== 6 || !Number.isInteger(id) || id <= 0) return fail("Bad request");
      const { data: row } = await db.from("ah_login_codes").select("code").eq("code", code).is("roblox_id", null)
        .gt("created_at", new Date(Date.now() - 600_000).toISOString()).maybeSingle();
      if (!row) return json({ ok: false, message: "That code is wrong or has run out. Get a new one on the website." });
      const username = String(body.name ?? id).slice(0, 40), display = String(body.display ?? username).slice(0, 40);
      await db.from("ah_users").upsert({ roblox_id: id, username, display_name: display, last_login: new Date().toISOString() });
      await db.from("ah_login_codes").update({ roblox_id: id }).eq("code", code);
      return json({ ok: true, message: "You're signed in. Go back to the website." });
    }

    // one-time setup: the Verify game's key is made inside Studio and only its hash is stored here.
    // Works only while no key is registered; to change the key, clear verify_key_hash in ah_config first.
    if (path === "/auth/verify-setup" && req.method === "POST") {
      const key = req.headers.get("x-verify-key") ?? "";
      if (!/^ahv_[A-Za-z0-9]{32,80}$/.test(key)) return fail("Bad key");
      const { error } = await db.from("ah_config").insert({ key: "verify_key_hash", value: await sha256(key) });
      return error ? fail("A Verify key is already set", 409) : json({ ok: true });
    }

    // 3. the website checks if its code has been used in game yet
    if (path === "/auth/poll" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const pollHash = await sha256(String(body.poll ?? ""));
      const { data: row } = await db.from("ah_login_codes").select("code, roblox_id, created_at").eq("poll_hash", pollHash).maybeSingle();
      if (!row || Date.parse(row.created_at) < Date.now() - 600_000) return json({ status: "expired" });
      if (!row.roblox_id) return json({ status: "waiting" });
      await db.from("ah_login_codes").delete().eq("code", row.code);
      const session = randomToken(32);
      await db.from("ah_sessions").insert({ token_hash: await sha256(session), roblox_id: row.roblox_id });
      return json({ status: "done", session });
    }

    // ----- developer API: a key made on the website stands in for its maker, for one game -----
    // Authorization: Bearer ahk_...  and paths under /v1/ (for example GET /v1/live, POST /v1/commands)
    const bearer = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    let apiKey: ApiKey | null = null;
    if (bearer.startsWith("ahk_")) {
      apiKey = await apiKeyFrom(bearer);
      if (!apiKey) return fail("That API key isn't valid. Make a new one on the Admin Hub website.", 401);
      if (parts[0] !== "v1") return fail("API keys work on /v1/ paths", 404);
      const allowed = ["live", "servers", "chat", "logs", "commands", "players", "search", "events"];
      if (!allowed.includes(parts[1] ?? "")) return fail("Not available with an API key", 404);
      parts.splice(0, 1, "games", apiKey.gameId);
    }

    // everything below needs a signed-in user (or an API key)
    const user = apiKey
      ? { id: apiKey.createdBy, username: `${apiKey.name} (API)`, display: apiKey.name, token: "" }
      : await currentUser(req);
    if (!user) return fail("Please sign in", 401);

    if (path === "/auth/logout" && req.method === "POST") {
      await db.from("ah_sessions").delete().eq("token_hash", await sha256(user.token));
      return json({ ok: true });
    }

    if (path === "/me" && req.method === "GET") {
      const { data: owned } = await db.from("ah_games").select("id, name, universe_id, key_hint").eq("owner_id", user.id);
      const { data: staffRows } = await db.from("ah_staff").select("role, ah_games(id, name, universe_id)").eq("roblox_id", user.id);
      const byId = new Map<string, any>();
      for (const g of owned ?? []) byId.set(g.id, { ...g, role: "Owner" });
      for (const s of (staffRows ?? []) as any[]) if (s.ah_games && !byId.has(s.ah_games.id)) byId.set(s.ah_games.id, { ...s.ah_games, role: s.role });
      // games whose own staff setup (plugin Staff tab) includes this person
      const { data: cfgRows } = await db.from("ah_config").select("key, value").like("key", "staff:%");
      let groups: Record<number, number> | null = null;
      for (const row of cfgRows ?? []) {
        let cfg: GameStaff; try { cfg = JSON.parse(row.value); } catch { continue; }
        if (cfg.groupId && !groups) groups = await groupRanksOf(user.id);
        const gid = row.key.slice(6);
        let r = roleFromGame(cfg, user.id, groups);
        if (cfg.ownerId === user.id) {
          const { data: g0 } = await db.from("ah_games").select("universe_id").eq("id", gid).maybeSingle();
          if (g0 && (await trueOwner(Number(g0.universe_id))) === user.id) r = "Owner";
        }
        if (!r) continue;
        const have = byId.get(gid);
        if (have) { have.role = higher(have.role, r); continue; }
        const { data: g } = await db.from("ah_games").select("id, name, universe_id").eq("id", gid).maybeSingle();
        if (g) byId.set(gid, { ...g, role: r });
      }
      return json({ user: { id: user.id, username: user.username, display: user.display }, games: [...byId.values()] });
    }

    if (path === "/lookup" && req.method === "GET") {
      const name = (url.searchParams.get("username") ?? "").trim();
      if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) return fail("Usernames are 3 to 20 letters, numbers or underscores");
      const u = await userByName(name);
      return u ? json(u) : fail("No Roblox user with that name", 404);
    }

    // ----- connect a game -----
    if (path === "/games" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const universeId = await universeFromInput(String(body.place ?? ""));
      if (!universeId) return fail("Couldn't find that game. Paste the game's link or place ID.");
      const info = (await robloxJson(`https://games.roblox.com/v1/games?universeIds=${universeId}`))?.data?.[0];
      if (!info) return fail("Couldn't read that game from Roblox. Try again in a moment.", 502);
      let ownerId: number | null = null;
      if (info.creator?.type === "User") ownerId = Number(info.creator.id);
      if (info.creator?.type === "Group") {
        const group = await robloxJson(`https://groups.roblox.com/v1/groups/${info.creator.id}`);
        ownerId = group?.owner?.userId ? Number(group.owner.userId) : null;
      }
      if (ownerId !== user.id) return fail("Only the game's owner (or the owner of its group) can connect it.", 403);
      const { data: existing } = await db.from("ah_games").select("id").eq("universe_id", universeId).maybeSingle();
      if (existing) return fail("This game is already connected. Open it from your games list.", 409);
      const key = newGameKey();
      const { data: game, error } = await db.from("ah_games").insert({
        universe_id: universeId, name: String(info.name ?? "My game").slice(0, 80), owner_id: user.id,
        key_hash: await sha256(key), key_hint: key.slice(-4),
      }).select("id, name, universe_id, key_hint").single();
      if (error) return fail("Couldn't save the game", 500);
      await log(game.id, user.username, "Connect game", "", game.name);
      return json({ game: { ...game, role: "Owner" }, key });
    }

    // ----- one game -----
    if (parts[0] === "games" && parts[1]) {
      const looked = await roleIn(parts[1], user.id);
      const game = looked.game;
      // an API key never has more than its maker has now, or the role it was made with
      const role = apiKey ? (power(looked.role) < power(apiKey.role) ? looked.role : apiKey.role) : looked.role;
      if (!game || !role) return fail("You don't have access to this game", 403);
      const gid = game.id as string;
      const sub = parts[2] ?? "";

      if (sub === "" && req.method === "DELETE") {
        if (role !== "Owner") return fail("Only the owner can disconnect the game", 403);
        await db.from("ah_games").delete().eq("id", gid);
        return json({ ok: true });
      }

      if (sub === "key" && req.method === "POST") {
        if (role !== "Owner") return fail("Only the owner can make a new key", 403);
        const key = newGameKey();
        await db.from("ah_games").update({ key_hash: await sha256(key), key_hint: key.slice(-4) }).eq("id", gid);
        await log(gid, user.username, "New game key");
        return json({ key });
      }

      if (sub === "servers" && req.method === "GET") {
        const { data } = await db.from("ah_servers").select("job_id, place_id, players, max_players, uptime, locked, version, last_seen")
          .eq("game_id", gid).gte("last_seen", new Date(Date.now() - 30_000).toISOString()).order("job_id");
        return json({ servers: data ?? [] });
      }

      // developer API keys (website only: Owner and Head Admins)
      if (sub === "apikeys") {
        if (apiKey) return fail("Not available with an API key", 404);
        if (!(role === "Owner" || role === "Head Admin")) return fail("Only the Owner and Head Admins manage API keys", 403);
        const { data: rows } = await db.from("ah_config").select("key, value").like("key", "apikey:%");
        const mine = (rows ?? []).map((r) => { try { return { id: r.key.slice(7, 19), ...JSON.parse(r.value) }; } catch { return null; } }).filter((k) => k && k.gameId === gid);
        if (req.method === "GET") return json({ keys: mine.map(({ id, name, role: r, hint, createdByName, createdAt, lastUsed }) => ({ id, name, role: r, hint, createdByName, createdAt, lastUsed })) });
        if (req.method === "POST") {
          const body = await req.json().catch(() => ({}));
          const name = String(body.name ?? "").trim().slice(0, 40);
          const keyRole = String(body.role ?? "");
          if (!name) return fail("Give the key a name, like \"Claude\" or \"Discord bot\"");
          if (!ROLES.slice(0, 4).includes(keyRole)) return fail("Pick a role up to Head Admin");
          if (power(keyRole) > power(role)) return fail("A key can't have a higher role than yours", 403);
          if (mine.length >= 10) return fail("A game can have up to 10 keys. Remove one first.");
          const key = "ahk_" + randomToken(32);
          const hash = await sha256(key);
          await db.from("ah_config").insert({ key: `apikey:${hash}`, value: JSON.stringify({ gameId: gid, name, role: keyRole, createdBy: user.id, createdByName: user.username, createdAt: new Date().toISOString(), hint: key.slice(-4), lastUsed: null }) });
          await log(gid, user.username, "New API key", name, keyRole);
          return json({ key, id: hash.slice(0, 12) });
        }
        if (req.method === "DELETE" && parts[3]) {
          const target = mine.find((k) => k.id === parts[3]);
          if (!target) return json({ ok: true });
          await db.from("ah_config").delete().like("key", `apikey:${parts[3]}%`);
          await log(gid, user.username, "Remove API key", target.name);
          return json({ ok: true });
        }
      }

      if (sub === "live" && req.method === "GET") {
        const since = new Date(Date.now() - 30_000).toISOString();
        const [servers, reports, flags, logs, staff, bridge] = await Promise.all([
          db.from("ah_servers").select("job_id, place_id, players, max_players, uptime, locked, version, last_seen, info").eq("game_id", gid).gte("last_seen", since).order("job_id"),
          db.from("ah_events").select("id, data, server, t").eq("game_id", gid).eq("kind", "report").eq("resolved", false).order("t", { ascending: false }).limit(50),
          db.from("ah_events").select("id, data, server, t").eq("game_id", gid).eq("kind", "detection").eq("resolved", false).order("t", { ascending: false }).limit(50),
          db.from("ah_logs").select("t, staff, action, target, detail, server, source").eq("game_id", gid).order("t", { ascending: false }).limit(40),
          db.from("ah_staff").select("roblox_id, username, role").eq("game_id", gid).order("role"),
          db.from("ah_config").select("value").eq("key", `commands:${gid}`).maybeSingle(),
        ]);
        let gameCommands: unknown[] = [];
        try { gameCommands = bridge.data ? JSON.parse(bridge.data.value) : []; } catch { /* none */ }
        return json({
          game: { id: gid, name: game.name, universeId: game.universe_id, keyHint: game.key_hint, ownerId: game.owner_id },
          role, servers: servers.data ?? [], reports: reports.data ?? [], flags: flags.data ?? [], logs: logs.data ?? [], staff: staff.data ?? [], gameCommands,
        });
      }

      // ----- players: search anyone on Roblox, and one player's full profile -----
      if (sub === "search" && req.method === "GET") {
        const q = (url.searchParams.get("q") ?? "").trim();
        const out: unknown[] = [];
        if (/^\d{1,15}$/.test(q)) {
          const u = await robloxJson(`https://users.roblox.com/v1/users/${q}`);
          if (u?.id) out.push({ id: Number(u.id), name: u.name, display: u.displayName });
        }
        if (/^[A-Za-z0-9_]{3,20}$/.test(q)) {
          const u = await userByName(q);
          if (u && !out.some((x: any) => x.id === u.id)) out.push(u);
        }
        const heads = await headshots(out.map((x: any) => x.id));
        return json({ users: out.map((x: any) => ({ ...x, avatar: heads[x.id] ?? null })) });
      }

      if (sub === "players" && parts[3] && req.method === "GET") {
        const id = Number(parts[3]);
        if (!Number.isInteger(id) || id <= 0) return fail("Bad user ID");
        const since = new Date(Date.now() - 30_000).toISOString();
        const [profile, heads, full, servers, events, staffRow] = await Promise.all([
          robloxJson(`https://users.roblox.com/v1/users/${id}`),
          headshots([id]),
          robloxJson(`https://thumbnails.roblox.com/v1/users/avatar?userIds=${id}&size=420x420&format=Png&isCircular=false`),
          db.from("ah_servers").select("job_id, players, uptime").eq("game_id", gid).gte("last_seen", since),
          db.from("ah_events").select("id, kind, data, server, t, resolved").eq("game_id", gid).or(`data->>userId.eq.${id},data->>fromId.eq.${id}`).order("t", { ascending: false }).limit(80),
          db.from("ah_staff").select("role").eq("game_id", gid).eq("roblox_id", id).maybeSingle(),
        ]);
        if (!profile?.id) return fail("No Roblox user with that ID", 404);
        const { data: logs } = await db.from("ah_logs").select("t, staff, action, target, detail, source").eq("game_id", gid)
          .ilike("target", `%${String(profile.name).replace(/[%_]/g, "")}%`).order("t", { ascending: false }).limit(50);
        let online: unknown = null;
        for (const sv of servers.data ?? []) {
          const p = (sv.players as any[]).find((x) => x.userId === id);
          if (p) online = { server: sv.job_id, ...p };
        }
        const ev = events.data ?? [];
        return json({
          user: {
            id, name: profile.name, display: profile.displayName, created: profile.created, banned: profile.isBanned === true,
            verified: profile.hasVerifiedBadge === true, description: String(profile.description ?? "").slice(0, 500),
            avatar: heads[id] ?? null, body: full?.data?.[0]?.imageUrl ?? null,
            role: Number(game.owner_id) === id ? "Owner" : (staffRow.data?.role ?? null),
          },
          online,
          reports: ev.filter((e) => e.kind === "report" && e.data?.userId === id),
          reportsSent: ev.filter((e) => e.kind === "report" && e.data?.fromId === id).length,
          flags: ev.filter((e) => e.kind === "detection"),
          chat: ev.filter((e) => e.kind === "chat").slice(0, 30),
          history: logs ?? [],
        });
      }

      if (sub === "chat" && req.method === "GET") {
        const after = Number(url.searchParams.get("after") ?? 0);
        const { data } = await db.from("ah_events").select("id, data, server, t").eq("game_id", gid).eq("kind", "chat").gt("id", after).order("id", { ascending: false }).limit(100);
        return json({ chat: (data ?? []).reverse() });
      }

      if (sub === "logs" && req.method === "GET") {
        const { data } = await db.from("ah_logs").select("t, staff, action, target, detail, server, source").eq("game_id", gid).order("t", { ascending: false }).limit(200);
        return json({ logs: data ?? [] });
      }

      if (sub === "events" && parts[3] && parts[4] === "resolve" && req.method === "POST") {
        await db.from("ah_events").update({ resolved: true, resolved_by: user.username }).eq("id", Number(parts[3])).eq("game_id", gid);
        await log(gid, user.username, "Dismiss", "", `Event #${parts[3]}`);
        return json({ ok: true });
      }

      if (sub === "commands" && req.method === "POST") {
        const body = await req.json().catch(() => ({}));
        const name = String(body.name ?? "").toLowerCase();
        const need = COMMAND_RANK[name];
        if (!need) return fail("That command can't be run from the website");
        if (power(role) < power(need)) return fail(`${name} needs ${need} or higher`, 403);
        const vals = typeof body.values === "object" && body.values ? body.values : {};
        if (name === "bridge") {
          // the game's own admin commands: check the role the game set for this one
          const { data: b } = await db.from("ah_config").select("value").eq("key", `commands:${gid}`).maybeSingle();
          let list: any[] = []; try { list = b ? JSON.parse(b.value) : []; } catch { /* none */ }
          const def = list.find((c) => c.name === vals.cmd);
          if (!def) return fail("Your game doesn't have that command");
          if (power(role) < power(def.rank)) return fail(`${def.label} needs ${def.rank} or higher`, 403);
        }
        if (name === "ban" && Number(vals.duration) < 0 && power(role) < power("Head Admin")) return fail("Only Head Admins and Owners can ban permanently", 403);
        const by = { userId: user.id, name: user.username, role };
        // which servers: one job id, every live server, or whichever server checks in first
        let jobs: (string | null)[] = [];
        if (body.server === "all") {
          const { data } = await db.from("ah_servers").select("job_id").eq("game_id", gid).gte("last_seen", new Date(Date.now() - 30_000).toISOString());
          jobs = (data ?? []).map((s) => s.job_id);
          if (!jobs.length) return fail("No servers are running right now", 409);
        } else if (body.server === "any") {
          jobs = [null];
        } else if (typeof body.server === "string" && body.server) {
          jobs = [body.server];
        } else return fail("Say which server");
        const rows = jobs.map((job_id) => ({ game_id: gid, job_id, name, vals, by_user: by }));
        const { data: inserted, error } = await db.from("ah_commands").insert(rows).select("id");
        if (error) return fail("Couldn't queue the command", 500);
        return json({ ids: (inserted ?? []).map((r) => r.id) });
      }

      if (sub === "commands" && req.method === "GET") {
        const ids = (url.searchParams.get("ids") ?? "").split(",").map(Number).filter(Boolean).slice(0, 50);
        if (!ids.length) return json({ commands: [] });
        const { data } = await db.from("ah_commands").select("id, name, status, message, job_id").eq("game_id", gid).in("id", ids);
        return json({ commands: data ?? [] });
      }

      if (sub === "staff") {
        const canManage = role === "Owner" || role === "Head Admin";
        if (req.method === "GET") {
          const { data } = await db.from("ah_staff").select("roblox_id, username, role, added_at").eq("game_id", gid).order("added_at");
          return json({ staff: data ?? [], inGame: await describeGameStaff(gid) });
        }
        if (!canManage) return fail("Only the Owner and Head Admins can change staff", 403);
        if (req.method === "POST") {
          const body = await req.json().catch(() => ({}));
          const newRole = String(body.role ?? "");
          if (!ROLES.slice(0, 4).includes(newRole)) return fail("Pick a role");
          if (role !== "Owner" && power(newRole) >= power(role)) return fail("You can only give roles lower than your own", 403);
          const u = await userByName(String(body.username ?? "").trim());
          if (!u) return fail("No Roblox user with that name", 404);
          if (u.id === Number(game.owner_id)) return fail("That's the owner");
          await db.from("ah_staff").upsert({ game_id: gid, roblox_id: u.id, username: u.name, role: newRole, added_by: user.id });
          await log(gid, user.username, "Set role", u.name, newRole);
          return json({ ok: true, user: u });
        }
        if (req.method === "DELETE" && parts[3]) {
          const target = Number(parts[3]);
          const { data: s } = await db.from("ah_staff").select("role, username").eq("game_id", gid).eq("roblox_id", target).maybeSingle();
          if (!s) return json({ ok: true });
          if (role !== "Owner" && power(s.role) >= power(role)) return fail("You can't remove someone at or above your role", 403);
          await db.from("ah_staff").delete().eq("game_id", gid).eq("roblox_id", target);
          await log(gid, user.username, "Remove staff", s.username);
          return json({ ok: true });
        }
      }
    }

    return fail("Not found", 404);
  } catch (e) {
    console.error(e);
    return fail("Something went wrong", 500);
  }
});
