-- Officers can link a roster entry to an app account by hand (for when someone signs in with a different
-- email than the roster has). Linking also gives office-holders officer rights and fills a vacant seat.
create or replace function public.link_roster_member(p_roster_id uuid, p_profile_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r roster%rowtype;
begin
  if not is_officer() then raise exception 'Officers only'; end if;
  select * into r from roster where id = p_roster_id;
  if r.id is null then raise exception 'Not on the roster'; end if;

  if p_profile_id is null then                              -- unlink
    update officer_seats set profile_id = null where profile_id = r.profile_id and title = r.office;
    update roster set profile_id = null where id = r.id;
    return;
  end if;

  if not exists (select 1 from profiles where id = p_profile_id) then raise exception 'No such app account'; end if;
  if exists (select 1 from roster where profile_id = p_profile_id and id <> r.id) then
    raise exception 'That app account is already linked to someone else on the roster';
  end if;

  update roster set profile_id = p_profile_id where id = r.id;
  update profiles set status = 'active' where id = p_profile_id and status = 'pending';
  if r.office is not null then
    update profiles set role = 'officer' where id = p_profile_id;
  end if;
  perform fill_officer_seats();
end $$;
revoke all on function public.link_roster_member(uuid, uuid) from public, anon;
grant execute on function public.link_roster_member(uuid, uuid) to authenticated;
