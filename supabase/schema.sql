-- Musicify Supabase Schema
-- Run this entire script in your Supabase Dashboard -> SQL Editor

-- 1. User Profiles & Credit Balance (starts every new user with 10 credits)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  email text not null default '',
  credits integer not null default 10 check (credits >= 0),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can view own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

create policy "Users can update own profile name"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- 2. Stored AI Generations (Prompts & Lyrics)
create table if not exists public.generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  track_id text not null,
  kind text not null check (kind in ('lyrics', 'prompt')),
  title text,
  prompt text not null default '',
  lyrics text,
  genre text not null,
  mood text not null,
  musical_key text not null,
  bpm integer not null,
  credits_used integer not null check (credits_used in (2, 5)),
  created_at timestamptz not null default now()
);

create index if not exists generations_user_created_idx
  on public.generations (user_id, created_at desc);

alter table public.generations enable row level security;

create policy "Users can view own generations"
  on public.generations
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert own generations"
  on public.generations
  for insert
  to authenticated
  with check (auth.uid() = user_id);

-- 3. Automatically create profile with 10 credits on user signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, email, credits)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', split_part(coalesce(new.email, ''), '@', 1), 'Creator'),
    coalesce(new.email, ''),
    10
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4. Atomic credit deduction (returns new balance, or -1 if insufficient credits)
create or replace function public.deduct_user_credits(p_user_id uuid, p_amount integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new_credits integer;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    raise exception 'Unauthorized credit operation';
  end if;

  update public.profiles
  set credits = credits - p_amount
  where id = p_user_id
    and credits >= p_amount
  returning credits into v_new_credits;

  if v_new_credits is null then
    return -1;
  end if;

  return v_new_credits;
end;
$$;

-- 5. Grant schema, table, and function privileges to authenticated users
grant usage on schema public to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert on public.generations to authenticated;
grant execute on function public.deduct_user_credits(uuid, integer) to authenticated;
