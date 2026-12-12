-- My Life OS: run this once in Supabase → SQL Editor → New query → Run.

-- 1) One row per document. The app stores each section/year as one JSON document.
create table if not exists public.docs (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  path       text not null,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, path)
);

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists docs_touch on public.docs;
create trigger docs_touch before update on public.docs
  for each row execute function public.touch_updated_at();

-- 2) Row Level Security: you can only ever read or write your own rows.
alter table public.docs enable row level security;
drop policy if exists "own docs select" on public.docs;
drop policy if exists "own docs insert" on public.docs;
drop policy if exists "own docs update" on public.docs;
drop policy if exists "own docs delete" on public.docs;
create policy "own docs select" on public.docs for select to authenticated using (auth.uid() = user_id);
create policy "own docs insert" on public.docs for insert to authenticated with check (auth.uid() = user_id);
create policy "own docs update" on public.docs for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own docs delete" on public.docs for delete to authenticated using (auth.uid() = user_id);

-- 3) Push-notification subscriptions (optional feature, README step 11)
create table if not exists public.push_subs (
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint    text not null,
  sub         jsonb not null,
  lead_min    int  not null default 15,
  digest_hour int  not null default 7,
  tz          text not null default 'America/Puerto_Rico',
  created_at  timestamptz not null default now(),
  primary key (user_id, endpoint)
);
alter table public.push_subs enable row level security;
drop policy if exists "own subs all" on public.push_subs;
create policy "own subs all" on public.push_subs for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 4) Log used to avoid sending the same reminder twice (server only; no client access)
create table if not exists public.push_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  key     text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.push_log enable row level security;   -- no policies: only the service role can use it
