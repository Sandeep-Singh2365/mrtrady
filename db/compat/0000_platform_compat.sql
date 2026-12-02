-- Platform compatibility layer.
-- The business migrations in db/migrations were written for Supabase. This file provides the small set of
-- platform objects they reference, so those migrations run UNCHANGED on any PostgreSQL 15+ (Neon, local Docker).
--   roles      : anon, authenticated, service_role   (PostgREST switches to these per request)
--   auth       : users table, uid(), jwt(), role()    (identity comes from the JWT that PostgREST validated)
--   storage    : buckets/objects tables               (files live in S3/R2; rows here keep the same access rules)
--   cron       : schedule()/unschedule() + job table  (the NestJS scheduler runs these jobs; no pg_cron needed)
-- Idempotent: safe to run on every deploy.

-- ---------- roles ----------
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin noinherit bypassrls; end if;
  -- PostgREST logs in as the "authenticator" role and switches to anon/authenticated/service_role per request.
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then create role authenticator login noinherit; end if;
end $$;
grant anon, authenticated, service_role to authenticator;
-- the migration owner (current_user) must be able to grant to these roles
do $$ begin execute format('grant anon, authenticated, service_role to %I', current_user); exception when others then null; end $$;

grant usage on schema public to anon, authenticated, service_role;
-- Same default privileges as Supabase: table access is granted, RLS policies decide row access.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

create extension if not exists pgcrypto;   -- gen_random_bytes()

-- ---------- auth ----------
create schema if not exists auth;
grant usage on schema auth to anon, authenticated, service_role;

create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  encrypted_password text,                -- bcrypt ($2a$/$2b$), compatible with the Lovable export
  email_confirmed_at timestamptz,
  phone text,
  raw_app_meta_data jsonb not null default '{}'::jsonb,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  last_sign_in_at timestamptz,
  banned_until timestamptz,
  is_anonymous boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create table if not exists auth.identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,                 -- 'email' | 'google'
  provider_id text not null,
  identity_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_id)
);
create table if not exists auth.refresh_tokens (
  id bigserial primary key,
  token_hash text not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  user_agent text,
  ip text
);
create table if not exists auth.one_time_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  purpose text not null,                  -- 'recovery' | 'confirm'
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
-- only the API (table owner) and service_role touch auth tables; RLS stays default-deny for others
alter table auth.users enable row level security;
alter table auth.identities enable row level security;
alter table auth.refresh_tokens enable row level security;
alter table auth.one_time_tokens enable row level security;
grant all on all tables in schema auth to service_role;

-- Same semantics as Supabase: claims come from the JWT that PostgREST verified (request.jwt.claims).
-- Direct API connections set them with set_config('request.jwt.claims', ..., true) inside a transaction.
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt() ->> 'sub', '')::uuid
$$;
create or replace function auth.role() returns text language sql stable as $$
  select coalesce(auth.jwt() ->> 'role', 'anon')
$$;
grant execute on function auth.jwt(), auth.uid(), auth.role() to anon, authenticated, service_role;

-- ---------- storage ----------
create schema if not exists storage;
grant usage on schema storage to anon, authenticated, service_role;
create table if not exists storage.buckets (
  id text primary key,
  name text not null unique,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null references storage.buckets(id),
  name text not null,                     -- object key inside the bucket (same paths as before)
  owner uuid,
  metadata jsonb not null default '{}'::jsonb,   -- size, mimetype, etag
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bucket_id, name)
);
alter table storage.objects enable row level security;
alter table storage.buckets enable row level security;
grant select, insert, update, delete on storage.objects to authenticated;
grant select on storage.buckets to anon, authenticated;
grant all on storage.objects, storage.buckets to service_role;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname='storage' and tablename='buckets' and policyname='buckets readable') then
    create policy "buckets readable" on storage.buckets for select to anon, authenticated using (true);
  end if;
end $$;
insert into storage.buckets (id, name, public) values ('job-files','job-files',false), ('branding','branding',true)
on conflict (id) do nothing;

-- ---------- cron ----------
create schema if not exists cron;
create table if not exists cron.job (
  jobid bigserial primary key,
  jobname text unique,
  schedule text not null,                 -- standard 5-field cron, UTC
  command text not null,                  -- SQL executed by the API scheduler (as the table owner)
  active boolean not null default true,
  last_run_at timestamptz,
  last_status text,
  last_error text
);
create or replace function cron.schedule(job_name text, schedule text, command text) returns bigint
language plpgsql as $$
declare _id bigint;
begin
  insert into cron.job (jobname, schedule, command) values (job_name, schedule, command)
  on conflict (jobname) do update set schedule = excluded.schedule, command = excluded.command, active = true
  returning jobid into _id;
  return _id;
end $$;
create or replace function cron.unschedule(job_name text) returns boolean language sql as $$
  with d as (delete from cron.job where jobname = job_name returning 1) select exists (select 1 from d)
$$;

-- ---------- migration bookkeeping ----------
create schema if not exists meta;   -- not exposed through the data API
create table if not exists meta.schema_migrations (
  filename text primary key,
  checksum text not null,
  applied_at timestamptz not null default now()
);
