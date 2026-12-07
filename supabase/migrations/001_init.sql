-- Admin Hub by RUSHED: database
-- Every table has row level security on with no public policies, so only the
-- Edge Functions (using the service role) can read or write. Browsers never touch tables directly.

create extension if not exists pgcrypto;

-- people who have signed in with Roblox
create table if not exists users (
  roblox_id     bigint primary key,
  username      text not null,
  display_name  text,
  created_at    timestamptz not null default now(),
  last_login    timestamptz not null default now()
);

-- website sessions (we store only a hash of the token)
create table if not exists sessions (
  token_hash  text primary key,
  roblox_id   bigint not null references users(roblox_id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '30 days'
);

-- short-lived sign-in attempts, to block forged sign-in links
create table if not exists oauth_states (
  state       text primary key,
  verifier    text not null,
  return_to   text not null,
  created_at  timestamptz not null default now()
);

-- games connected to Admin Hub
create table if not exists games (
  id           uuid primary key default gen_random_uuid(),
  universe_id  bigint not null unique,
  name         text not null,
  owner_id     bigint not null references users(roblox_id),
  key_hash     text not null unique,
  key_hint     text not null,
  created_at   timestamptz not null default now()
);

-- staff roles set on the website (the game owner is always Owner)
create table if not exists staff (
  game_id    uuid not null references games(id) on delete cascade,
  roblox_id  bigint not null,
  username   text not null,
  role       text not null check (role in ('Trial Moderator','Moderator','Admin','Head Admin')),
  added_by   bigint not null,
  added_at   timestamptz not null default now(),
  primary key (game_id, roblox_id)
);

-- live game servers, updated by each server's check-in
create table if not exists servers (
  game_id      uuid not null references games(id) on delete cascade,
  job_id       text not null,
  place_id     bigint,
  players      jsonb not null default '[]',
  max_players  int,
  uptime       int,
  locked       boolean not null default false,
  version      text,
  last_seen    timestamptz not null default now(),
  primary key (game_id, job_id)
);

-- commands sent from the website, waiting for a server to run them
-- job_id null = whichever server checks in first (used for bans by username)
create table if not exists commands (
  id          bigserial primary key,
  game_id     uuid not null references games(id) on delete cascade,
  job_id      text,
  name        text not null,
  vals        jsonb not null default '{}',
  by_user     jsonb not null,
  status      text not null default 'queued' check (status in ('queued','sent','done','failed','expired')),
  message     text,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  done_at     timestamptz
);
create index if not exists commands_pending on commands (game_id, status, job_id);

-- everything staff do, from the website or in game
create table if not exists logs (
  id       bigserial primary key,
  game_id  uuid not null references games(id) on delete cascade,
  t        timestamptz not null default now(),
  staff    text not null,
  action   text not null,
  target   text,
  detail   text,
  server   text,
  source   text not null default 'game'
);
create index if not exists logs_game_time on logs (game_id, t desc);

-- reports, anti-exploit flags and (only if turned on in the game) filtered chat
create table if not exists events (
  id        bigserial primary key,
  game_id   uuid not null references games(id) on delete cascade,
  kind      text not null check (kind in ('report','detection','chat')),
  data      jsonb not null,
  server    text,
  t         timestamptz not null default now(),
  resolved  boolean not null default false,
  resolved_by text
);
create index if not exists events_game_kind_time on events (game_id, kind, t desc);

alter table users        enable row level security;
alter table sessions     enable row level security;
alter table oauth_states enable row level security;
alter table games        enable row level security;
alter table staff        enable row level security;
alter table servers      enable row level security;
alter table commands     enable row level security;
alter table logs         enable row level security;
alter table events       enable row level security;

-- hand a waiting command to one server, safely, even when many servers check in at once
create or replace function claim_commands(p_game uuid, p_job text, p_limit int default 20)
returns setof commands
language sql
security definer
set search_path = public
as $$
  update commands c
     set status = 'sent', sent_at = now(), job_id = coalesce(c.job_id, p_job)
   where c.id in (
     select id from commands
      where game_id = p_game
        and status = 'queued'
        and (job_id = p_job or job_id is null)
        and created_at > now() - interval '2 minutes'
      order by id
      limit p_limit
      for update skip locked
   )
  returning c.*;
$$;

-- tidy old data: dead servers, stale commands, old chat, expired sessions
create or replace function tidy()
returns void
language sql
security definer
set search_path = public
as $$
  delete from servers where last_seen < now() - interval '45 seconds';
  update commands set status = 'expired' where status in ('queued','sent') and created_at < now() - interval '2 minutes';
  delete from events where kind = 'chat' and t < now() - interval '7 days';
  delete from sessions where expires_at < now();
  delete from oauth_states where created_at < now() - interval '15 minutes';
$$;

revoke all on function claim_commands(uuid, text, int) from public, anon, authenticated;
revoke all on function tidy() from public, anon, authenticated;
