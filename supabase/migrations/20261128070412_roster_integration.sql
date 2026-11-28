-- Roster is the invite list. Fixes and wiring on top of add_roster.

-- 1) Restore roster pre-approval in handle_new_user (invites_and_push had replaced it). Same logic as add_roster.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare r roster%rowtype;
begin
  select * into r from roster where active and lower(email) = lower(new.email)
    order by created_at limit 1;
  insert into profiles (id, email, full_name, phone, role, status)
  values (
    new.id, lower(new.email),
    coalesce(nullif(trim(coalesce(r.first_name,'') || ' ' || coalesce(r.last_name,'')), ''), ''),
    coalesce(r.phone, ''),
    case when lower(new.email) = 'mn8@redknightsmc.com' or r.office is not null then 'officer' else 'member' end,
    case when lower(new.email) = 'mn8@redknightsmc.com' or r.id is not null then 'active' else 'pending' end
  );
  if r.id is not null then
    update roster set profile_id = new.id where id = r.id;
  end if;
  return new;
end $function$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- 2) The separate invites table is not used (it was empty).
drop table public.invites;

-- 3) Roster: officers need table privileges for the app (RLS still limits it to officers); no TRUNCATE for API roles.
alter table public.roster add column invited_at timestamptz;   -- last email/text invite sent from the app
grant select, insert, update, delete on public.roster to authenticated;
revoke truncate, references, trigger on public.roster from anon, authenticated;

-- 4) Officer seats: fill vacant seats from roster.office for members who have signed in.
create or replace function public.fill_officer_seats() returns void
language plpgsql security definer set search_path = public as $$
declare r record; seat uuid;
begin
  for r in
    select ro.office, ro.profile_id from roster ro
    join profiles p on p.id = ro.profile_id
    where ro.active and ro.office is not null and p.joined_at is not null
      and not exists (select 1 from officer_seats s where s.profile_id = ro.profile_id and s.title = ro.office)
    order by ro.last_name, ro.first_name
  loop
    select id into seat from officer_seats
      where title = r.office and profile_id is null order by sort_order limit 1;
    if seat is not null then
      update officer_seats set profile_id = r.profile_id where id = seat;
    end if;
  end loop;
end $$;
revoke execute on function public.fill_officer_seats() from public, anon, authenticated;

delete from public.officer_seats;
insert into public.officer_seats (title, sort_order) values
  ('President', 1), ('Vice-President', 2), ('Vice-President', 3), ('Secretary', 4),
  ('Treasurer', 5), ('Quartermaster', 6), ('Road Captain', 7), ('Road Captain', 8);
select public.fill_officer_seats();

-- 5) First sign-in: mark joined, then fill any vacant seat for their office.
create or replace function public.handle_first_sign_in() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.last_sign_in_at is null and new.last_sign_in_at is not null then
    update profiles set joined_at = new.last_sign_in_at where id = new.id and joined_at is null;
    perform fill_officer_seats();
  end if;
  return new;
end $$;
revoke execute on function public.handle_first_sign_in() from public, anon, authenticated;

-- 6) Directory: has_account = has actually signed in (an email invite links the account before first sign-in).
create or replace function public.get_roster_directory()
returns table (id uuid, first_name text, last_name text, email text, phone text, city text,
               category text, office text, member_since date, profile_id uuid, has_account boolean)
language sql stable security definer set search_path = public as $$
  select r.id, r.first_name, r.last_name, r.email, r.phone, r.city, r.category, r.office,
         r.member_since, r.profile_id, coalesce(p.joined_at is not null, false)
  from roster r
  left join profiles p on p.id = r.profile_id
  where r.active and public.is_member()
  order by r.last_name, r.first_name;
$$;
revoke all on function public.get_roster_directory() from public, anon;
grant execute on function public.get_roster_directory() to authenticated;
