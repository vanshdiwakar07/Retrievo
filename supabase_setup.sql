-- Run this once in Supabase Dashboard > SQL Editor > New query.
-- It adds the two contact fields used by the website and aligns item policies.

alter table public.items
  add column if not exists reporter_name text,
  add column if not exists contact_email text;

alter table public.items alter column status set default 'active';

-- Keep item records visible to signed-in users, while only the owner can
-- create, edit, or delete their own report.
alter table public.items enable row level security;

drop policy if exists items_select_authenticated on public.items;
create policy items_select_authenticated
  on public.items for select
  to authenticated
  using (true);

drop policy if exists items_insert_own on public.items;
create policy items_insert_own
  on public.items for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists items_update_own on public.items;
create policy items_update_own
  on public.items for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists items_delete_own on public.items;
create policy items_delete_own
  on public.items for delete
  to authenticated
  using (auth.uid() = user_id);

-- profiles rows are created by the existing on_auth_user_created trigger.
-- Users can read/update only their own profile.
alter table public.profiles enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);


-- In-app notification inbox. Edge Functions insert notifications using the
-- service role; signed-in users can only read/update their own rows.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text not null,
  item_id text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;

drop policy if exists notifications_select_own on public.notifications;
create policy notifications_select_own
  on public.notifications for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists notifications_update_own on public.notifications;
create policy notifications_update_own
  on public.notifications for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
