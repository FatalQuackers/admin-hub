// Admin Hub by RUSHED: game server endpoint
// Roblox game servers call this every few seconds (POST /hub/heartbeat) with their game key.
// It records the server and its players, stores activity, reports and flags,
// saves the results of earlier commands, and hands back any waiting commands.
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const str = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

let lastTidy = 0;
const lastStaff = new Map<string, string>();
const lastBridge = new Map<string, string>(); // game id -> last list of the game's own admin commands // game id -> last staff setup saved, so we only write changes

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const path = new URL(req.url).pathname.replace(/\/+$/, "");
  const key = req.headers.get("x-hub-key") ?? "";
  if (!/^ah_live_[A-Za-z0-9]{24,64}$/.test(key)) return json({ error: "Missing or malformed game key" }, 401);

  const { data: game } = await db.from("ah_games").select("id, universe_id").eq("key_hash", await sha256(key)).maybeSingle();
  if (!game) return json({ error: "Unknown game key" }, 401);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Body must be JSON" }, 400);
  }
  const jobId = str(body.jobId, 100);
  if (!jobId) return json({ error: "Missing jobId" }, 400);

  // the key only works for the game it was made for
  if (num(body.universeId) && body.universeId !== game.universe_id) return json({ error: "This key belongs to another game" }, 403);

  if (path.endsWith("/goodbye")) {
    await db.from("ah_servers").delete().eq("game_id", game.id).eq("job_id", jobId);
    return json({ ok: true });
  }
  if (!path.endsWith("/heartbeat")) return json({ error: "Unknown route" }, 404);

  // 1. the server and its players
  const players = (Array.isArray(body.players) ? body.players : []).slice(0, 200).map((p: any) => ({
    userId: num(p?.userId), name: str(p?.name, 40), display: str(p?.display, 40), role: str(p?.role, 30) || null,
    x: num(p?.x), z: num(p?.z), speed: num(p?.speed),
  }));
  await db.from("ah_servers").upsert({
    game_id: game.id, job_id: jobId, place_id: num(body.placeId), players, max_players: num(body.maxPlayers),
    uptime: num(body.uptime), locked: body.locked === true, version: str(body.version, 20), last_seen: new Date().toISOString(),
    info: {
      chat: (body.info as any)?.chat === true, prefix: str((body.info as any)?.prefix, 5), announce: str((body.info as any)?.announce, 20),
      studio: body.studio === true,
    },
  });

  // 1b. staff set up in the game (plugin Staff tab), so the website can list them and let them sign in
  const sc = body.staffConfig as any;
  if (sc && typeof sc === "object") {
    const roles = ["Trial Moderator", "Moderator", "Admin", "Head Admin", "Owner"];
    const users = (Array.isArray(sc.users) ? sc.users : []).slice(0, 200)
      .filter((u: any) => num(u?.userId) && roles.includes(u?.role))
      .map((u: any) => ({ userId: u.userId, role: u.role }));
    const ranks: Record<string, number> = {};
    for (const r of roles) { const v = num(sc.groupRanks?.[r]); if (v !== null && v >= 0 && v <= 255) ranks[r] = v; }
    const clean = JSON.stringify({ ownerId: num(sc.ownerId), groupId: num(sc.groupId) || 0, groupRanks: ranks, users });
    if (lastStaff.get(game.id) !== clean) {
      const { error } = await db.from("ah_config").upsert({ key: `staff:${game.id}`, value: clean });
      if (!error) lastStaff.set(game.id, clean);
    }
  }

  // 1c. commands from the game's own admin system (Admin Hub's Bridge), shown on the website
  if (Array.isArray(body.bridge)) {
    const roles = ["Trial Moderator", "Moderator", "Admin", "Head Admin", "Owner"];
    const kinds = ["players", "text", "number", "bool", "choice"];
    const cmds = (body.bridge as any[]).slice(0, 150).filter((c) => /^[A-Za-z0-9_]{1,40}$/.test(c?.name ?? "")).map((c) => ({
      name: c.name, label: str(c.label, 60) || c.name, system: str(c.system, 40) || "Your game", help: str(c.help, 200),
      rank: roles.includes(c.rank) ? c.rank : "Admin",
      params: (Array.isArray(c.params) ? c.params : []).slice(0, 8).filter((p: any) => /^[A-Za-z0-9_]{1,30}$/.test(p?.key ?? "") && kinds.includes(p?.kind)).map((p: any) => ({
        key: p.key, kind: p.kind, label: str(p.label, 40) || p.key, min: num(p.min), max: num(p.max),
        default: typeof p.default === "boolean" ? p.default : num(p.default) ?? (typeof p.default === "string" ? str(p.default, 60) : null),
        options: Array.isArray(p.options) ? p.options.slice(0, 60).map((o: unknown) => str(o, 40)).filter(Boolean) : null,
        placeholder: str(p.placeholder, 60),
      })),
    }));
    const clean = JSON.stringify(cmds);
    if (lastBridge.get(game.id) !== clean) {
      const { error } = await db.from("ah_config").upsert({ key: `commands:${game.id}`, value: clean });
      if (!error) lastBridge.set(game.id, clean);
    }
  }

  // 2. activity from in-game commands
  const logs = (Array.isArray(body.logs) ? body.logs : []).slice(0, 200).map((l: any) => ({
    game_id: game.id, t: num(l?.t) ? new Date(l.t * 1000).toISOString() : new Date().toISOString(),
    staff: str(l?.staff, 40) || "Unknown", action: str(l?.action, 40) || "action", target: str(l?.target, 200), detail: str(l?.detail, 300),
    server: jobId, source: "game",
  }));
  if (logs.length) await db.from("ah_logs").insert(logs);

  // 3. reports, flags and filtered chat
  const kinds = new Set(["report", "detection", "chat"]);
  const events = (Array.isArray(body.events) ? body.events : []).slice(0, 300)
    .filter((e: any) => kinds.has(e?.kind))
    .map((e: any) => {
      const { kind, t, ...data } = e;
      for (const k of Object.keys(data)) if (typeof data[k] === "string") data[k] = data[k].slice(0, 300);
      return { game_id: game.id, kind, data, server: jobId, t: num(t) ? new Date(t * 1000).toISOString() : new Date().toISOString() };
    });
  if (events.length) await db.from("ah_events").insert(events);

  // 4. results of commands this server ran
  for (const r of (Array.isArray(body.results) ? body.results : []).slice(0, 50)) {
    if (!num((r as any)?.id)) continue;
    await db.from("ah_commands").update({
      status: (r as any).ok ? "done" : "failed", message: str((r as any).message, 300), done_at: new Date().toISOString(),
    }).eq("id", (r as any).id).eq("game_id", game.id);
  }

  // 5. commands waiting for this server (or for any server)
  const { data: cmds } = await db.rpc("ah_claim_commands", { p_game: game.id, p_job: jobId, p_limit: 20 });

  // tidy up now and then
  if (Date.now() - lastTidy > 30_000) {
    lastTidy = Date.now();
    await db.rpc("ah_tidy");
  }

  const { data: staff } = await db.from("ah_staff").select("roblox_id, role").eq("game_id", game.id);

  return json({
    commands: (cmds ?? []).map((c: any) => ({ id: c.id, name: c.name, values: c.vals, by: c.by_user })),
    staff: (staff ?? []).map((s: any) => ({ userId: Number(s.roblox_id), role: s.role })),
  });
});
