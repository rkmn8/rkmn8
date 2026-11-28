-- Round 2: member invites, sign-up alerts, chat mute, push via Edge Function secrets.

-- ───────── Profiles: join tracking, chat mute, one-time sign-up alert ─────────
alter table public.profiles
  add column joined_at            timestamptz,   -- first successful sign-in (code verified)
  add column mute_chat            boolean not null default false,
  add column signup_alert_sent_at timestamptz;   -- officers were alerted about this pending sign-up

update public.profiles p set joined_at = u.last_sign_in_at
from auth.users u where u.id = p.id and u.last_sign_in_at is not null;

-- ───────── Invites (officers only) ─────────
create table public.invites (
  id           uuid primary key default gen_random_uuid(),
  email        text check (email is null or email = lower(trim(email))),
  phone        text,
  name         text not null default '',
  invited_by   uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  last_sent_at timestamptz,
  accepted_at  timestamptz,
  check (email is not null or phone is not null)
);
-- one open invite per email
create unique index invites_open_email on public.invites (email) where accepted_at is null and email is not null;

alter table public.invites enable row level security;
create policy "officers read invites"   on public.invites for select using (is_officer());
create policy "officers create invites" on public.invites for insert with check (is_officer());
create policy "officers update invites" on public.invites for update using (is_officer()) with check (is_officer());
create policy "officers delete invites" on public.invites for delete using (is_officer());
grant select, insert, update, delete on public.invites to authenticated;

-- ───────── New users: invited emails are pre-approved ─────────
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  inv invites%rowtype;
  em  text := lower(new.email);
begin
  select * into inv from invites where email = em and accepted_at is null order by created_at desc limit 1;
  insert into profiles (id, email, full_name, phone, role, status)
  values (
    new.id, em,
    coalesce(inv.name, ''),
    coalesce(inv.phone, ''),
    case when em = 'mn8@redknightsmc.com' then 'officer' else 'member' end,
    case when em = 'mn8@redknightsmc.com' or inv.id is not null then 'active' else 'pending' end
  );
  return new;
end $$;

-- ───────── First sign-in: mark joined, accept any open invite ─────────
-- (An email invite creates the account before the person ever signs in, so "accepted" means they actually signed in.)
create or replace function public.handle_first_sign_in() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.last_sign_in_at is null and new.last_sign_in_at is not null then
    update profiles set joined_at = new.last_sign_in_at where id = new.id and joined_at is null;
    update invites set accepted_at = now() where email = lower(new.email) and accepted_at is null;
  end if;
  return new;
end $$;

create trigger on_auth_user_signed_in after update of last_sign_in_at on auth.users
  for each row execute function public.handle_first_sign_in();

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_first_sign_in() from public, anon, authenticated;

-- Members may set mute_chat on themselves; signup_alert_sent_at and joined_at are server-managed.
create or replace function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.status is distinct from old.status
      or new.email is distinct from old.email) and not is_officer() then
    raise exception 'Only officers can change membership status or role';
  end if;
  -- auth.role() is the caller's API role (null for the auth server / SQL editor, 'service_role' for Edge Functions)
  if coalesce(auth.role(), '') in ('authenticated', 'anon') and (
       new.joined_at is distinct from old.joined_at
       or new.signup_alert_sent_at is distinct from old.signup_alert_sent_at) then
    raise exception 'That field is managed by the server';
  end if;
  return new;
end $$;
revoke execute on function public.guard_profile_update() from public, anon, authenticated;

-- ───────── Push: keys now live in Edge Function secrets; the old table was never used ─────────
drop table public.push_keys;
