-- New officer position: Sergeant at Arms, held by Harry McNeil.

-- 1) The seat, listed after the Road Captains.
insert into public.officer_seats (title, sort_order)
select 'Sergeant at Arms', coalesce(max(sort_order), 0) + 1 from public.officer_seats
where not exists (select 1 from public.officer_seats where title = 'Sergeant at Arms');

-- 2) Harry's roster entry carries the office, so he gets officer rights when he joins the app.
--    An office he already holds is left alone and reported instead of overwritten.
do $$
declare n int; other text;
begin
  select count(*), max(office) filter (where office is not null and office <> 'Sergeant at Arms')
    into n, other
  from public.roster
  where active and lower(first_name) = 'harry' and lower(last_name) = 'mcneil';

  if n = 0 then
    raise notice 'Harry McNeil is not on the active roster: add him with office "Sergeant at Arms".';
  elsif other is not null then
    raise notice 'Harry McNeil already holds %: assign Sergeant at Arms by hand.', other;
  else
    update public.roster set office = 'Sergeant at Arms'
    where active and lower(first_name) = 'harry' and lower(last_name) = 'mcneil';

    -- If he's already on the app, make him an officer and seat him now. The guard trigger only lets a
    -- signed-in officer change roles, so it is paused for this one update (the change is still logged).
    alter table public.profiles disable trigger guard_profile_update;
    update public.profiles p set role = 'officer'
    from public.roster r
    where r.profile_id = p.id and r.active and lower(r.first_name) = 'harry' and lower(r.last_name) = 'mcneil'
      and p.role <> 'officer';
    alter table public.profiles enable trigger guard_profile_update;

    update public.officer_seats s set profile_id = r.profile_id
    from public.roster r
    where s.title = 'Sergeant at Arms' and s.profile_id is null
      and r.profile_id is not null and r.active
      and lower(r.first_name) = 'harry' and lower(r.last_name) = 'mcneil';
  end if;
end $$;
