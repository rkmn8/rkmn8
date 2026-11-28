-- Safeguards after duplicate roster rows and an accidental deactivation.

-- 1) History of every access / officer-rights change: who, when, from what to what.
create table public.member_status_log (
  id          bigint generated always as identity primary key,
  profile_id  uuid not null references public.profiles(id) on delete cascade,
  old_status  text, new_status text,
  old_role    text, new_role   text,
  changed_by  uuid references public.profiles(id) on delete set null,
  changed_at  timestamptz not null default now()
);
alter table public.member_status_log enable row level security;
create policy "officers read status history" on public.member_status_log for select using (is_officer());
grant select on public.member_status_log to authenticated;

create or replace function public.log_member_status() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status or new.role is distinct from old.role then
    insert into member_status_log (profile_id, old_status, new_status, old_role, new_role, changed_by)
    values (new.id, old.status, new.status, old.role, new.role, auth.uid());
  end if;
  return new;
end $$;
revoke execute on function public.log_member_status() from public, anon, authenticated;
create trigger log_member_status after update of status, role on public.profiles
  for each row execute function public.log_member_status();

-- 2) Roster entries link themselves to an existing app account with the same email
--    (covers people who signed in before they were added to the roster).
create or replace function public.roster_autolink() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if new.profile_id is null and new.active and nullif(trim(new.email), '') is not null then
    select p.id into pid from profiles p
    where p.email = lower(trim(new.email))
      and not exists (select 1 from roster r where r.profile_id = p.id and r.id is distinct from new.id)
    limit 1;
    new.profile_id := pid;
  end if;
  return new;
end $$;
revoke execute on function public.roster_autolink() from public, anon, authenticated;
create trigger roster_autolink before insert or update of email, active on public.roster
  for each row execute function public.roster_autolink();

-- After a link: approve a pending account, give office-holders officer rights, fill their seat.
create or replace function public.roster_after_link() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.profile_id is not null and (tg_op = 'INSERT' or old.profile_id is distinct from new.profile_id) then
    update profiles set status = 'active' where id = new.profile_id and status = 'pending';
    if new.office is not null then
      update profiles set role = 'officer' where id = new.profile_id and role <> 'officer';
    end if;
    perform fill_officer_seats();
  end if;
  return new;
end $$;
revoke execute on function public.roster_after_link() from public, anon, authenticated;
create trigger roster_after_link after insert or update of profile_id on public.roster
  for each row execute function public.roster_after_link();
