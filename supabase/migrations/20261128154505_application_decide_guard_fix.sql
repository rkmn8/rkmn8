-- decide_application() updates prospects itself, so the guard must let it through. It sets a transaction-local
-- flag that the guard recognizes (app users can't set server settings through the API).
create or replace function public.guard_prospect_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('rkmn8.deciding', true), '') = 'on' then return new; end if;
  if coalesce(auth.role(), '') = 'authenticated' and pg_trigger_depth() = 1 and (
       new.status in ('accepted','rejected') and new.status is distinct from old.status
       or new.decided_by is distinct from old.decided_by or new.decided_at is distinct from old.decided_at
       or new.submitted_at is distinct from old.submitted_at or new.token is distinct from old.token and old.status <> 'invited') then
    raise exception 'Use the application review to accept or reject';
  end if;
  return new;
end $$;
revoke execute on function public.guard_prospect_update() from public, anon, authenticated;

create or replace function public.decide_application(p_prospect_id uuid, p_decision text, p_membership_type text, p_note text)
returns uuid language plpgsql security definer set search_path = public as $$
declare pr prospects%rowtype; a applications%rowtype; rid uuid; em text;
begin
  if not can_manage_applications() then raise exception 'Only the President or Treasurer can decide applications'; end if;
  if p_decision not in ('accepted','rejected') then raise exception 'Bad decision'; end if;
  select * into pr from prospects where id = p_prospect_id for update;
  if pr.id is null then raise exception 'Not found'; end if;
  if pr.status <> 'submitted' then raise exception 'Only submitted applications can be decided'; end if;

  if p_decision = 'accepted' then
    select * into a from applications where prospect_id = pr.id;
    em := lower(nullif(trim(a.answers->>'email'), ''));
    select id into rid from roster where em is not null and lower(email) = em limit 1;
    if rid is null then
      insert into roster (first_name, last_name, email, phone, address, city, state, zip, category, member_since, active)
      values (coalesce(nullif(a.answers->>'first_name',''), pr.first_name), coalesce(nullif(a.answers->>'last_name',''), pr.last_name),
              em, nullif(a.answers->>'cell_phone',''), nullif(a.answers->>'address',''), nullif(a.answers->>'city',''),
              upper(nullif(a.answers->>'state','')), nullif(a.answers->>'zip',''), p_membership_type, current_date, true)
      returning id into rid;
    else
      update roster set active = true, category = coalesce(p_membership_type, category) where id = rid;
    end if;
  end if;

  perform set_config('rkmn8.deciding', 'on', true);
  update prospects set status = p_decision, membership_type = p_membership_type, decision_note = nullif(p_note, ''),
         decided_by = auth.uid(), decided_at = now(), roster_id = rid
  where id = pr.id;
  perform set_config('rkmn8.deciding', '', true);
  return rid;
end $$;
revoke all on function public.decide_application(uuid, text, text, text) from public, anon;
grant execute on function public.decide_application(uuid, text, text, text) to authenticated;
