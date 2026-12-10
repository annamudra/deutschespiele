-- Таблиця для збереження прогресу DeutschArena по акаунтах
create table if not exists public.user_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  level text not null default 'B1',
  sprachkraft jsonb not null default '{}'::jsonb,
  mistakes jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_progress enable row level security;

-- Користувач може читати лише свій прогрес
create policy "Users can read own progress"
  on public.user_progress
  for select
  using (auth.uid() = user_id);

-- Користувач може створювати лише свій прогрес
create policy "Users can insert own progress"
  on public.user_progress
  for insert
  with check (auth.uid() = user_id);

-- Користувач може оновлювати лише свій прогрес
create policy "Users can update own progress"
  on public.user_progress
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
