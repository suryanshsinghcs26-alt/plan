-- Study Manager App — Supabase PostgreSQL Schema & Storage Policies
-- Run this migration in your Supabase SQL Editor to enable cloud sync.

-- 1. Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
create policy "profiles_select_own" on public.profiles for select using (auth.uid() = id);
create policy "profiles_insert_own" on public.profiles for insert with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id);
grant select, insert, update on public.profiles to authenticated;

-- 2. Subjects
create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  emoji text not null default '📚',
  target_percentage numeric(5,2) not null default 75 check (target_percentage >= 1 and target_percentage <= 100),
  color text not null default '#2F6B55',
  created_at timestamptz not null default now()
);

alter table public.subjects enable row level security;
create policy "subjects_own_all" on public.subjects
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.subjects to authenticated;

-- 3. Timetable Slots (weekday: 0=Sunday..6=Saturday, period: 1..8)
create table if not exists public.timetable_slots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  weekday smallint not null check (weekday >= 0 and weekday <= 6),
  period smallint not null check (period >= 1 and period <= 8),
  created_at timestamptz not null default now(),
  unique (user_id, weekday, period)
);

alter table public.timetable_slots enable row level security;
create policy "timetable_slots_own_all" on public.timetable_slots
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.timetable_slots to authenticated;

-- 4. Attendance Records (unique per user+subject+date+period so editing overwrites)
create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  date date not null,
  period smallint not null default 1 check (period >= 1 and period <= 8),
  status text not null check (status in ('present', 'absent', 'cancelled')),
  updated_at timestamptz not null default now(),
  unique (user_id, subject_id, date, period)
);

alter table public.attendance_records enable row level security;
create policy "attendance_records_own_all" on public.attendance_records
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.attendance_records to authenticated;

-- 5. Daily Tasks
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  date date not null,
  done boolean not null default false,
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  subject_id uuid references public.subjects(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.tasks enable row level security;
create policy "tasks_own_all" on public.tasks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.tasks to authenticated;

-- 6. Study Sessions
create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  started_at timestamptz not null,
  duration_seconds integer not null check (duration_seconds > 0),
  date date not null,
  mode text not null default 'stopwatch' check (mode in ('stopwatch', 'pomodoro', 'custom')),
  created_at timestamptz not null default now()
);

alter table public.study_sessions enable row level security;
create policy "study_sessions_own_all" on public.study_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.study_sessions to authenticated;

-- 7. Daily Quotes (cached 1 per user per day)
create table if not exists public.daily_quotes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  text text not null,
  emoji text not null default '✨',
  source text not null default 'builtin',
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

alter table public.daily_quotes enable row level security;
create policy "daily_quotes_own_all" on public.daily_quotes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.daily_quotes to authenticated;

-- 8. Coding Topics (built-in defaults seeded client-side + user-created topics)
create table if not exists public.coding_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

alter table public.coding_topics enable row level security;
create policy "coding_topics_own_all" on public.coding_topics
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.coding_topics to authenticated;

-- 9. Coding Solutions
create table if not exists public.coding_solutions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  topic_name text not null,
  problem_name text not null,
  solved_date date not null,
  difficulty text not null default 'Medium' check (difficulty in ('Easy', 'Medium', 'Hard')),
  language text not null default 'C++',
  problem_url text,
  notes text,
  code text,
  screenshot_path text,
  order_index integer not null default 1,
  created_at timestamptz not null default now()
);

alter table public.coding_solutions enable row level security;
create policy "coding_solutions_own_all" on public.coding_solutions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.coding_solutions to authenticated;

-- 10. Private Storage Bucket for VS Code Screenshots
insert into storage.buckets (id, name, public)
values ('coding-screenshots', 'coding-screenshots', false)
on conflict (id) do nothing;

create policy "coding_screenshots_select_own"
on storage.objects for select to authenticated
using (
  bucket_id = 'coding-screenshots'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "coding_screenshots_insert_own"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'coding-screenshots'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "coding_screenshots_update_own"
on storage.objects for update to authenticated
using (
  bucket_id = 'coding-screenshots'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy "coding_screenshots_delete_own"
on storage.objects for delete to authenticated
using (
  bucket_id = 'coding-screenshots'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- 11. Habit Tracker Definitions
create table if not exists public.habits (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  area text not null check (area in ('Mind', 'Body', 'Career', 'AI')),
  frequency text not null default 'weekly' check (frequency in ('weekly', 'monthly')),
  target integer not null default 5 check (target >= 1 and target <= 31),
  allow_over_100 boolean not null default false,
  note text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.habits enable row level security;
create policy "habits_own_all" on public.habits
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.habits to authenticated;

-- 12. Daily Habit Logs & Notes
create table if not exists public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  habit_id text not null,
  date date not null,
  completed boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (user_id, habit_id, date)
);

alter table public.habit_logs enable row level security;
create policy "habit_logs_own_all" on public.habit_logs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.habit_logs to authenticated;

create table if not exists public.habit_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  note text not null default '',
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);

alter table public.habit_notes enable row level security;
create policy "habit_notes_own_all" on public.habit_notes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update, delete on public.habit_notes to authenticated;
