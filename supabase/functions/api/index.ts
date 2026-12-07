// Admin Hub by RUSHED: website API
// Sign in with Roblox (official OAuth 2.0 with PKCE), connect games, read live data and send commands.
// Secrets (set in Supabase): AH_ROBLOX_CLIENT_ID, AH_ROBLOX_CLIENT_SECRET, AH_SITE_ORIGIN, AH_SITE_URL
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const SITE_ORIGIN = Deno.env.get("AH_SITE_ORIGIN") ?? "https://fatalquackers.github.io";
const SITE_URL = Deno.env.get("AH_SITE_URL") ?? "https://fatalquackers.github.io/flare-web-panel/app/";
const CLIENT_ID = Deno.env.get("AH_ROBLOX_CLIENT_ID") ?? "";
const CLIENT_SECRET = Deno.env.get("AH_ROBLOX_CLIENT_SECRET") ?? "";
const FUNCTIONS_URL = `${Deno.env.get("SUPABASE_URL")}/functions/v1`;
const REDIRECT_URI = `${FUNCTIONS_URL}/ah-api/auth/callback`;

const ROLES = ["Trial Moderator", "Moderator", "Admin", "Head Admin", "Owner"];
const power = (r: string | null | undefined) => (r ? ROLES.indexOf(r) + 1 : 0);
// the lowest role that can run each command from the website (the game checks again)
const COMMAND_RANK: Record<string, string> = {
  kick: "Trial Moderator", warn: "Trial Moderator", mute: "Trial Moderator", unmute: "Trial Moderator", notify: "Trial Moderator",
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

async function roleIn(gameId: string, userId: number) {
  const { data: game } = await db.from("ah_games").select("id, owner_id, name, universe_id, key_hint").eq("id", gameId).maybeSingle();
  if (!game) return { game: null, role: null };
  if (Number(game.owner_id) === userId) return { game, role: "Owner" };
  const { data: s } = await db.from("ah_staff").select("role").eq("game_id", gameId).eq("roblox_id", userId).maybeSingle();
  return { game, role: (s?.role as string) ?? null };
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

// ---------- routes ----------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const url = new URL(req.url);
  const path = url.pathname.replace(/^.*\/ah-api/, "").replace(/\/+$/, "") || "/";
  const parts = path.split("/").filter(Boolean);

  try {
    // ----- sign in with Roblox -----
    if (path === "/auth/login" && req.method === "GET") {
      if (!CLIENT_ID) return fail("Roblox sign-in isn't set up yet", 503);
      const ret = url.searchParams.get("return") ?? SITE_URL;
      const returnTo = ret.startsWith(SITE_ORIGIN + "/") ? ret : SITE_URL;
      const state = randomToken(24), verifier = randomToken(48);
      const challenge = b64url(await crypto.subtle.digest("SHA-256", enc.encode(verifier)));
      await db.from("ah_oauth_states").insert({ state, verifier, return_to: returnTo });
      const auth = new URL("https://apis.roblox.com/oauth/v1/authorize");
      auth.search = new URLSearchParams({
        client_id: CLIENT_ID, redirect_uri: REDIRECT_URI, scope: "openid profile", response_type: "code",
        state, code_challenge: challenge, code_challenge_method: "S256",
      }).toString();
      return Response.redirect(auth.toString(), 302);
    }

    if (path === "/auth/callback" && req.method === "GET") {
      const state = url.searchParams.get("state") ?? "", code = url.searchParams.get("code") ?? "";
      const { data: st } = await db.from("ah_oauth_states").select("*").eq("state", state).maybeSingle();
      if (!st) return Response.redirect(`${SITE_URL}#error=signin`, 302);
      await db.from("ah_oauth_states").delete().eq("state", state);
      if (!code) return Response.redirect(`${st.return_to}#error=cancelled`, 302);
      const token = await robloxJson("https://apis.roblox.com/oauth/v1/token", {
        method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, grant_type: "authorization_code", code, code_verifier: st.verifier }),
      });
      if (!token?.access_token) return Response.redirect(`${st.return_to}#error=signin`, 302);
      const me = await robloxJson("https://apis.roblox.com/oauth/v1/userinfo", { headers: { authorization: `Bearer ${token.access_token}` } });
      if (!me?.sub) return Response.redirect(`${st.return_to}#error=signin`, 302);
      const id = Number(me.sub);
      const username = me.preferred_username ?? me.nickname ?? String(id);
      await db.from("ah_users").upsert({ roblox_id: id, username, display_name: me.name ?? username, last_login: new Date().toISOString() });
      // we only needed the Roblox token to learn who you are, so we don't keep it
      fetch("https://apis.roblox.com/oauth/v1/token/revoke", {
        method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token: token.refresh_token ?? token.access_token, client_id: CLIENT_ID, client_secret: CLIENT_SECRET }),
      }).catch(() => {});
      const session = randomToken(32);
      await db.from("ah_sessions").insert({ token_hash: await sha256(session), roblox_id: id });
      return Response.redirect(`${st.return_to}#session=${session}`, 302);
    }

    // everything below needs a signed-in user
    const user = await currentUser(req);
    if (!user) return fail("Please sign in", 401);

    if (path === "/auth/logout" && req.method === "POST") {
      await db.from("ah_sessions").delete().eq("token_hash", await sha256(user.token));
      return json({ ok: true });
    }

    if (path === "/me" && req.method === "GET") {
      const { data: owned } = await db.from("ah_games").select("id, name, universe_id, key_hint").eq("owner_id", user.id);
      const { data: staffRows } = await db.from("ah_staff").select("role, ah_games(id, name, universe_id)").eq("roblox_id", user.id);
      const games = [
        ...(owned ?? []).map((g) => ({ ...g, role: "Owner" })),
        ...(staffRows ?? []).map((s: any) => ({ ...s.ah_games, role: s.role })),
      ];
      return json({ user: { id: user.id, username: user.username, display: user.display }, games });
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
      const { game, role } = await roleIn(parts[1], user.id);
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

      if (sub === "live" && req.method === "GET") {
        const since = new Date(Date.now() - 30_000).toISOString();
        const [servers, reports, flags, logs, staff] = await Promise.all([
          db.from("ah_servers").select("job_id, place_id, players, max_players, uptime, locked, version, last_seen").eq("game_id", gid).gte("last_seen", since).order("job_id"),
          db.from("ah_events").select("id, data, server, t").eq("game_id", gid).eq("kind", "report").eq("resolved", false).order("t", { ascending: false }).limit(50),
          db.from("ah_events").select("id, data, server, t").eq("game_id", gid).eq("kind", "detection").eq("resolved", false).order("t", { ascending: false }).limit(50),
          db.from("ah_logs").select("t, staff, action, target, detail, server, source").eq("game_id", gid).order("t", { ascending: false }).limit(40),
          db.from("ah_staff").select("roblox_id, username, role").eq("game_id", gid).order("role"),
        ]);
        return json({
          game: { id: gid, name: game.name, universeId: game.universe_id, keyHint: game.key_hint, ownerId: game.owner_id },
          role, servers: servers.data ?? [], reports: reports.data ?? [], flags: flags.data ?? [], logs: logs.data ?? [], staff: staff.data ?? [],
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
          return json({ staff: data ?? [] });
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
