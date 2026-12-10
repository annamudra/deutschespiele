-- Таблиця для збереження прогресу DeutschArena по акаунтах
create table if not exists public.deutschespiele_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  level text not null default 'B1',
  sprachkraft jsonb not null default '{}'::jsonb,
  mistakes jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.deutschespiele_progress enable row level security;

grant select, insert, update on public.deutschespiele_progress to authenticated;

create policy "Users can read own deutschespiele progress"
  on public.deutschespiele_progress
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert own deutschespiele progress"
  on public.deutschespiele_progress
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update own deutschespiele progress"
  on public.deutschespiele_progress
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
