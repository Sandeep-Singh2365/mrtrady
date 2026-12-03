-- Two-step sign-in (TOTP factors), session assurance level and rate limiting.
-- Platform objects, not app schema: idempotent, re-run by db/migrate.mjs whenever this file changes.

-- TOTP authenticator apps. Same shape as Supabase's auth.mfa_factors so exported data maps 1:1.
create table if not exists auth.mfa_factors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  friendly_name text,
  factor_type text not null default 'totp' check (factor_type in ('totp')),
  status text not null default 'unverified' check (status in ('unverified', 'verified')),
  secret text not null,                    -- base32 TOTP secret; auth schema is not exposed through the data API
  last_used_step bigint,                   -- 30-second step of the last accepted code (blocks replaying a code)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mfa_factors_user_idx on auth.mfa_factors (user_id);
alter table auth.mfa_factors enable row level security;

-- A session's assurance level: aal1 = password/link/Google, aal2 = also passed a two-step code.
alter table auth.refresh_tokens add column if not exists aal text not null default 'aal1';
-- Set when a token was swapped for a new one (refresh/upgrade), as opposed to signed out.
alter table auth.refresh_tokens add column if not exists replaced_at timestamptz;
create index if not exists refresh_tokens_user_idx on auth.refresh_tokens (user_id) where revoked_at is null;

-- Fixed-window counters. key = "<rule>:<subject>", e.g. "login:ip:1.2.3.4".
create table if not exists auth.rate_limits (
  key text primary key,
  window_start timestamptz not null,
  hits integer not null
);
alter table auth.rate_limits enable row level security;

-- Counts one hit and returns the total in the current window (atomic, safe across many API instances).
create or replace function auth.rate_limit_hit(_key text, _window_seconds integer)
returns table (hits integer, reset_at timestamptz)
language sql volatile as $$
  insert into auth.rate_limits as r (key, window_start, hits) values (_key, now(), 1)
  on conflict (key) do update set
    hits = case when r.window_start <= now() - make_interval(secs => _window_seconds) then 1 else r.hits + 1 end,
    window_start = case when r.window_start <= now() - make_interval(secs => _window_seconds) then now() else r.window_start end
  returning r.hits, r.window_start + make_interval(secs => _window_seconds)
$$;
revoke all on function auth.rate_limit_hit(text, integer) from public, anon, authenticated;

grant all on all tables in schema auth to service_role;

-- Old counters and used/expired one-time tokens are cleared daily.
select cron.schedule('auth-housekeeping', '35 18 * * *', $$
  delete from auth.rate_limits where window_start < now() - interval '1 day';
  delete from auth.one_time_tokens where expires_at < now() - interval '7 days';
  delete from auth.refresh_tokens where (revoked_at is not null and revoked_at < now() - interval '30 days') or expires_at < now() - interval '30 days';
$$);
