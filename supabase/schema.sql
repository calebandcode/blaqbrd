-- =============================================================================
-- blaqbrd — Supabase Postgres + Storage Schema
-- Run this once in your Supabase Dashboard -> SQL Editor
-- =============================================================================

-- 1. Profiles (1-to-1 with auth.users, auto-created on signup)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  voice text not null default 'Kore',
  persona text not null default 'step-by-step',
  monthly_live_seconds_used integer not null default 0,
  usage_reset_at timestamptz not null default (date_trunc('month', now()) + interval '1 month'),
  billing_provider text check (billing_provider in ('polar', 'paystack')),
  billing_customer_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

create policy "Users can update own profile preferences"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Prevent client-side users from tampering with billing or usage columns
create or replace function public.protect_profile_billing_columns()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if new.plan is distinct from old.plan
       or new.monthly_live_seconds_used is distinct from old.monthly_live_seconds_used
       or new.usage_reset_at is distinct from old.usage_reset_at
       or new.billing_provider is distinct from old.billing_provider
       or new.billing_customer_id is distinct from old.billing_customer_id
    then
      raise exception 'Billing and usage fields cannot be modified directly by clients.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_billing_columns_trigger on public.profiles;
create trigger protect_profile_billing_columns_trigger
  before update on public.profiles
  for each row execute procedure public.protect_profile_billing_columns();

-- Auto-create profile whenever a new user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Atomic monthly usage incrementer (auto-resets if past usage_reset_at)
create or replace function public.increment_live_usage(seconds_delta integer)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  updated_row public.profiles;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;

  update public.profiles
  set
    monthly_live_seconds_used = case
      when now() >= usage_reset_at then greatest(0, seconds_delta)
      else monthly_live_seconds_used + greatest(0, seconds_delta)
    end,
    usage_reset_at = case
      when now() >= usage_reset_at then date_trunc('month', now()) + interval '1 month'
      else usage_reset_at
    end,
    updated_at = now()
  where id = uid
  returning * into updated_row;

  return updated_row;
end;
$$;

-- 2. Worksheet Notebooks
create table if not exists public.notebooks (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  source_name text not null,
  problems jsonb not null default '[]'::jsonb,
  created_at bigint not null
);

create index if not exists idx_notebooks_user_created
  on public.notebooks (user_id, created_at desc);

alter table public.notebooks enable row level security;

create policy "Users can manage own notebooks"
  on public.notebooks for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 3. Saved Lessons (semantic steps + optional recorded Gemini audio path)
create table if not exists public.saved_lessons (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  notebook_id text,
  title text not null,
  problem text not null,
  topic text not null default 'Saved Live Session',
  layout text not null default 'single',
  steps jsonb not null default '[]'::jsonb,
  audio_path text,
  audio_duration_ms integer,
  is_public boolean not null default false,
  share_slug text unique,
  saved_at bigint not null
);

-- Safe migration for existing databases:
alter table public.saved_lessons
  add column if not exists is_public boolean not null default false;
alter table public.saved_lessons
  add column if not exists share_slug text unique;

create index if not exists idx_saved_lessons_user_saved
  on public.saved_lessons (user_id, saved_at desc);

create index if not exists idx_saved_lessons_share_slug
  on public.saved_lessons (share_slug)
  where is_public = true;

alter table public.saved_lessons enable row level security;

create policy "Users can manage own saved lessons"
  on public.saved_lessons for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update, delete on public.saved_lessons to authenticated;
grant select, insert, update, delete on public.notebooks to authenticated;
grant select, update on public.profiles to authenticated;

-- 4. Private Storage Bucket for Recorded Gemini Voice Replays (.webm Opus)
insert into storage.buckets (id, name, public)
values ('lesson-audio', 'lesson-audio', false)
on conflict (id) do nothing;

create policy "Users can read own lesson audio"
  on storage.objects for select
  using (
    bucket_id = 'lesson-audio'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users can upload own lesson audio"
  on storage.objects for insert
  with check (
    bucket_id = 'lesson-audio'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users can update own lesson audio"
  on storage.objects for update
  using (
    bucket_id = 'lesson-audio'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create policy "Users can delete own lesson audio"
  on storage.objects for delete
  using (
    bucket_id = 'lesson-audio'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

-- 5. Server-only Guest IP Rate Limits (SHA-256 hashed IPs, zero client access)
create table if not exists public.guest_rate_limits (
  ip_hash text not null,
  bucket text not null,
  day date not null default current_date,
  hit_count integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (ip_hash, bucket, day)
);

alter table public.guest_rate_limits enable row level security;
revoke all on table public.guest_rate_limits from anon, authenticated;
grant all on table public.guest_rate_limits to service_role;

create or replace function public.consume_guest_rate_limit(
  p_ip_hash text,
  p_bucket text,
  p_limit integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  new_count integer;
begin
  insert into public.guest_rate_limits (ip_hash, bucket, day, hit_count, updated_at)
  values (p_ip_hash, p_bucket, current_date, 1, now())
  on conflict (ip_hash, bucket, day)
  do update set
    hit_count = public.guest_rate_limits.hit_count + 1,
    updated_at = now()
  where public.guest_rate_limits.hit_count < p_limit
  returning hit_count into new_count;

  return new_count is not null;
end;
$$;

revoke all on function public.consume_guest_rate_limit(text, text, integer) from public, anon, authenticated;
grant execute on function public.consume_guest_rate_limit(text, text, integer) to service_role;
