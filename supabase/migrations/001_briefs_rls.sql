-- BriefReady: Opt-In Saved Brief History with Strict Row-Level Security (RLS)
-- Guest Mode requires zero database access; only signed-in users persist records here.

create extension if not exists pgcrypto;

create table if not exists public.briefs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  raw_text text not null check (char_length(raw_text) between 1 and 10000),
  analysis_json jsonb not null,
  editable_brief_json jsonb not null,
  deliverables_json jsonb not null,
  questions_json jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_briefs_user_updated
  on public.briefs (user_id, updated_at desc);

create or replace function public.set_briefs_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_briefs_updated_at on public.briefs;
create trigger trg_briefs_updated_at
  before update on public.briefs
  for each row
  execute function public.set_briefs_updated_at();

alter table public.briefs enable row level security;

drop policy if exists "Users can view their own briefs" on public.briefs;
create policy "Users can view their own briefs"
  on public.briefs
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own briefs" on public.briefs;
create policy "Users can insert their own briefs"
  on public.briefs
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own briefs" on public.briefs;
create policy "Users can update their own briefs"
  on public.briefs
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own briefs" on public.briefs;
create policy "Users can delete their own briefs"
  on public.briefs
  for delete
  using (auth.uid() = user_id);
