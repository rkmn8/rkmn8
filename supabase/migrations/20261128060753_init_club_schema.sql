-- MN Red Knights Chapter 8 app: database schema
-- Members sign in with an emailed code. New sign-ups are "pending" until an officer approves them.
-- Only active members can see club content. Officers manage events, headlines, photos, bylaws and seats.

-- gen_random_uuid() is built into Postgres; no extensions needed.

-- ───────────────────────── Profiles ─────────────────────────
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text not null,
  full_name   text not null default '',
  road_name   text not null default '',
  phone       text not null default '',
  photo_path  text,
  role        text not null default 'member'  check (role in ('member','officer')),
  status      text not null default 'pending' check (status in ('pending','active','inactive')),
  show_phone  boolean not null default true,
  show_email  boolean not null default true,
  created_at  timestamptz not null default now()
);

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and status = 'active');
$$;

create or replace function public.is_officer() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and status = 'active' and role = 'officer');
$$;

-- Create a profile row when someone signs in for the first time.
-- The club email (mn8@redknightsmc.com) becomes an active officer automatically so there is always an admin.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, role, status)
  values (
    new.id, lower(new.email),
    case when lower(new.email) = 'mn8@redknightsmc.com' then 'officer' else 'member' end,
    case when lower(new.email) = 'mn8@redknightsmc.com' then 'active'  else 'pending' end
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Members may edit their own name/phone/photo, but only officers may change role or status.
create or replace function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.status is distinct from old.status
      or new.email is distinct from old.email) and not is_officer() then
    raise exception 'Only officers can change membership status or role';
  end if;
  return new;
end $$;

create trigger guard_profile_update before update on public.profiles
  for each row execute function public.guard_profile_update();

alter table public.profiles enable row level security;
create policy "read own profile"      on profiles for select using (id = auth.uid());
create policy "members read profiles" on profiles for select using (is_member());
create policy "update own profile"    on profiles for update using (id = auth.uid());
create policy "officers update"       on profiles for update using (is_officer());
create policy "officers delete"       on profiles for delete using (is_officer() and id <> auth.uid());

-- ───────────────────────── Officer seats ─────────────────────────
create table public.officer_seats (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  sort_order  int  not null default 0,
  profile_id  uuid references profiles(id) on delete set null
);
insert into officer_seats (title, sort_order) values
  ('President', 1), ('Vice President', 2), ('Treasurer', 3), ('Road Captain', 4), ('Road Captain', 5);

alter table officer_seats enable row level security;
create policy "members read seats"   on officer_seats for select using (is_member());
create policy "officers write seats" on officer_seats for all using (is_officer()) with check (is_officer());

-- ───────────────────────── Calendar ─────────────────────────
create table public.events (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  category      text not null default 'other'
                check (category in ('our_ride','meeting','chapter_ride','other')),
  starts_at     timestamptz not null,
  ends_at       timestamptz,
  all_day       boolean not null default false,
  location_name text not null default '',
  address       text not null default '',
  details       text not null default '',
  created_by    uuid references profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index events_starts_at on events (starts_at);

alter table events enable row level security;
create policy "members read events"   on events for select using (is_member());
create policy "officers write events" on events for all using (is_officer()) with check (is_officer());

-- ───────────────────────── Headlines (officer announcements → push) ─────────────────────────
create table public.headlines (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  body        text not null default '',
  created_by  uuid references profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

alter table headlines enable row level security;
create policy "members read headlines"   on headlines for select using (is_member());
create policy "officers write headlines" on headlines for all using (is_officer()) with check (is_officer());

-- ───────────────────────── Feed (everyone posts and replies) ─────────────────────────
create table public.posts (
  id          uuid primary key default gen_random_uuid(),
  body        text not null check (length(body) between 1 and 4000),
  parent_id   uuid references posts(id) on delete cascade,
  created_by  uuid references profiles(id) on delete cascade default auth.uid(),
  created_at  timestamptz not null default now()
);
create index posts_parent on posts (parent_id);

alter table posts enable row level security;
create policy "members read posts"  on posts for select using (is_member());
create policy "members write posts" on posts for insert with check (is_member() and created_by = auth.uid());
create policy "delete own or officer" on posts for delete using (created_by = auth.uid() or is_officer());

-- ───────────────────────── Photos (approval required) ─────────────────────────
create table public.photos (
  id            uuid primary key default gen_random_uuid(),
  storage_path  text not null,
  caption       text not null default '',
  status        text not null default 'pending' check (status in ('pending','approved')),
  uploaded_by   uuid references profiles(id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now()
);

alter table photos enable row level security;
create policy "members see approved + own" on photos for select
  using (is_member() and (status = 'approved' or uploaded_by = auth.uid() or is_officer()));
create policy "members upload" on photos for insert
  with check (is_member() and uploaded_by = auth.uid() and status = 'pending');
create policy "officers review" on photos for update using (is_officer()) with check (is_officer());
create policy "delete own or officer" on photos for delete using (uploaded_by = auth.uid() or is_officer());

-- ───────────────────────── Documents (bylaws etc.) ─────────────────────────
create table public.documents (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  storage_path  text not null,
  updated_at    timestamptz not null default now()
);

alter table documents enable row level security;
create policy "members read docs"   on documents for select using (is_member());
create policy "officers write docs" on documents for all using (is_officer()) with check (is_officer());

-- ───────────────────────── Push subscriptions ─────────────────────────
create table public.push_subscriptions (
  endpoint    text primary key,
  user_id     uuid not null references profiles(id) on delete cascade default auth.uid(),
  p256dh      text not null,
  auth        text not null,
  created_at  timestamptz not null default now()
);

alter table push_subscriptions enable row level security;
create policy "own subscriptions" on push_subscriptions for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ───────────────────────── Club settings (private calendar feed token) ─────────────────────────
create table public.club_settings (
  id              int primary key default 1 check (id = 1),
  calendar_token  text not null default replace(gen_random_uuid()::text, '-', '')
);
insert into club_settings default values;

alter table club_settings enable row level security;
create policy "members read settings" on club_settings for select using (is_member());
create policy "officers update settings" on club_settings for update using (is_officer());

-- ───────────────────────── Storage ─────────────────────────
insert into storage.buckets (id, name, public) values
  ('photos', 'photos', false), ('docs', 'docs', false), ('avatars', 'avatars', false)
on conflict (id) do nothing;

create policy "members read club files" on storage.objects for select
  using (bucket_id in ('photos','docs','avatars') and public.is_member());
create policy "members upload own photos/avatars" on storage.objects for insert
  with check (bucket_id in ('photos','avatars') and public.is_member()
              and (storage.foldername(name))[1] = auth.uid()::text);
create policy "officers manage docs" on storage.objects for insert
  with check (bucket_id = 'docs' and public.is_officer());
create policy "owner or officer deletes" on storage.objects for delete
  using (bucket_id in ('photos','docs','avatars')
         and ((storage.foldername(name))[1] = auth.uid()::text or public.is_officer()));
create policy "owner updates avatar" on storage.objects for update
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- ───────────────────────── Realtime ─────────────────────────
alter publication supabase_realtime add table posts, headlines, events;

-- Trigger functions are not meant to be called directly.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.guard_profile_update() from public, anon, authenticated;
