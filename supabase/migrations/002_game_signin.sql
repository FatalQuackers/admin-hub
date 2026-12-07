-- Admin Hub: sign in by joining the Admin Hub Verify game (replaces Roblox OAuth, which needs an ID-verified account)

-- codes shown on the website; the Verify game fills in roblox_id when the code is typed in game
create table if not exists ah_login_codes (
  code        text primary key,
  poll_hash   text not null unique,
  roblox_id   bigint,
  created_at  timestamptz not null default now()
);

-- small settings, e.g. the hash of the Verify game's server key (never the key itself)
create table if not exists ah_config (
  key    text primary key,
  value  text not null
);

alter table ah_login_codes enable row level security;
alter table ah_config      enable row level security;

create or replace function ah_tidy()
returns void
language sql
security definer
set search_path = public
as $$
  delete from ah_servers where last_seen < now() - interval '45 seconds';
  update ah_commands set status = 'expired' where status in ('queued','sent') and created_at < now() - interval '2 minutes';
  delete from ah_events where kind = 'chat' and t < now() - interval '7 days';
  delete from ah_sessions where expires_at < now();
  delete from ah_oauth_states where created_at < now() - interval '15 minutes';
  delete from ah_login_codes where created_at < now() - interval '15 minutes';
$$;
revoke all on function ah_tidy() from public, anon, authenticated;
