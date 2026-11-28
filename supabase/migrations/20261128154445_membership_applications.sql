-- Membership applications: officers text a personal link to a prospect, who reads an introduction to the
-- chapter and fills out and e-signs the application on their phone (no account needed). The public page talks
-- only to the `apply` Edge Function; prospects never touch these tables directly.

-- President, Treasurer (and the club account) manage application settings and decide applications.
create or replace function public.can_manage_applications() returns boolean
language sql stable security definer set search_path = public as $$
  select is_officer() and (
    exists (select 1 from officer_seats where profile_id = auth.uid() and title in ('President', 'Treasurer'))
    or exists (select 1 from profiles where id = auth.uid() and email = 'mn8@redknightsmc.com'));
$$;
revoke all on function public.can_manage_applications() from public, anon;
grant execute on function public.can_manage_applications() to authenticated;

-- ───────── Settings: club info shown on the form + the form's fields (single row) ─────────
create table public.application_settings (
  id          int primary key default 1 check (id = 1),
  config      jsonb not null,
  updated_at  timestamptz not null default now(),
  updated_by  uuid references public.profiles(id) on delete set null
);
insert into public.application_settings (config) values ('{"chapter_name": "Red Knights MC · Minnesota Chapter 8", "motto": "Loyal To Our Duty", "intro_title": "Ride with Minnesota Chapter 8", "intro": "The Red Knights International Firefighters Motorcycle Club is an organization of firefighters who ride motorcycles. We promote motorcycle safety, project a positive image of motorcycle enthusiasts, enjoy the Fraternity of Firefighters, and contribute to several charities.\n\nFounded in 1982 in Boylston, Massachusetts and incorporated in 1983, the Red Knights are one of the most elite firefighter clubs in North America. This is an open invitation to firefighters who have a motorcycle license and own or have access to a motorcycle to become a Red Knight with Minnesota Chapter 8.", "dues_first_year": 110, "dues_text": "Dues for the first year are $110.00 per member and include your membership for this year and the required patches. After that, dues are collected each November at a cost set at that time.", "application_fee_active": null, "application_fee_social": null, "payable_to": "Red Knights MN 8", "payment_note": "Bring your dues to a chapter meeting or mail a check. An officer will confirm once your application is approved.", "patch_policy": "The patches worn by all RKMN8 members are owned by MN Chapter 8. If members retire, quit or are asked to leave the chapter, all patches will be returned to the Quartermaster within 24 hours.", "acknowledgement": "By signing below, I acknowledge and accept the Red Knights International Firefighters Motorcycle Club''s rules and regulations, Bylaws, and SOGs, and that all information above is true and correct to the best of my knowledge.", "contact_titles": ["President", "Vice-President"], "links": [{"label": "Red Knights International Bylaws", "url": "https://www.redknightsmc.com/Images/redknightsinternational/By-Laws/2023_International_Bylaws_update_9-9-2023.pdf"}, {"label": "Red Knights International SOGs", "url": "https://www.redknightsmc.com/Images/redknightsinternational/SOG_s/2023_International_SOG_s_Update_9-9-2023.pdf"}], "membership_types": [{"name": "Active", "enabled": true, "description": "Past or present firefighting personnel of an established fire department (career, industrial, military, on call, part paid, volunteer or wildland) who own or have access to a motorcycle and have a current motorcycle endorsement. EMTs and medics employed by an established fire department are also eligible. (Bylaw 2:01)"}, {"name": "Associate", "enabled": true, "description": "Offered to a person proposed in writing who, in the opinion of the Executive Board, has substantially contributed to the club for at least six months. Final approval is by majority vote of the chapter. (Bylaw 2:03)"}, {"name": "FD Associate", "enabled": true, "description": "An employee of a fire department who doesn''t qualify for Active membership. (Bylaw 2:03)"}, {"name": "Social", "enabled": true, "description": "A spouse, partner, child, grandchild, sibling, father or mother of an Active, Associate or Member-at-Large, including of deceased members. Minimum age 16. (Bylaw 2:04S)"}], "sections": [{"id": "applicant", "title": "About you", "fields": [{"key": "membership_type", "label": "Membership type you''re applying for", "type": "membership", "required": true, "enabled": true}, {"key": "first_name", "label": "First name", "type": "text", "required": true, "enabled": true}, {"key": "middle_initial", "label": "Middle initial", "type": "text", "required": false, "enabled": true, "maxlength": 1}, {"key": "last_name", "label": "Last name", "type": "text", "required": true, "enabled": true}, {"key": "address", "label": "Mailing address", "type": "text", "required": true, "enabled": true}, {"key": "city", "label": "City", "type": "text", "required": true, "enabled": true}, {"key": "state", "label": "State", "type": "text", "required": true, "enabled": true, "maxlength": 2, "placeholder": "MN"}, {"key": "zip", "label": "Zip code", "type": "text", "required": true, "enabled": true, "inputmode": "numeric"}, {"key": "country", "label": "Country", "type": "text", "required": true, "enabled": true, "default": "USA"}, {"key": "cell_phone", "label": "Cell phone", "type": "tel", "required": true, "enabled": true}, {"key": "home_phone", "label": "Home phone", "type": "tel", "required": false, "enabled": true}, {"key": "email", "label": "Email", "type": "email", "required": true, "enabled": true}, {"key": "dob", "label": "Date of birth", "type": "date", "required": true, "enabled": true}]}, {"id": "fire", "title": "Fire service", "fields": [{"key": "fire_department", "label": "Fire department affiliation", "type": "text", "required": true, "enabled": true}, {"key": "position", "label": "Fire department position (Social members: sponsor and relationship)", "type": "text", "required": true, "enabled": true}, {"key": "rank", "label": "Rank", "type": "text", "required": false, "enabled": true}, {"key": "dates_of_service", "label": "Dates of service (if applicable)", "type": "text", "required": false, "enabled": true}, {"key": "dept_address", "label": "Department mailing address", "type": "text", "required": false, "enabled": true}, {"key": "dept_city", "label": "Department city", "type": "text", "required": false, "enabled": true}, {"key": "dept_state", "label": "Department state", "type": "text", "required": false, "enabled": true, "maxlength": 2}, {"key": "dept_zip", "label": "Department zip", "type": "text", "required": false, "enabled": true, "inputmode": "numeric"}, {"key": "chief_name", "label": "Chief / supervisor", "type": "text", "required": true, "enabled": true}, {"key": "chief_phone", "label": "Chief / supervisor phone", "type": "tel", "required": true, "enabled": true}]}, {"id": "motorcycle", "title": "Your motorcycle", "fields": [{"key": "moto_make", "label": "Make", "type": "text", "required": false, "enabled": true, "placeholder": "Harley-Davidson"}, {"key": "moto_model", "label": "Model", "type": "text", "required": false, "enabled": true}, {"key": "moto_year", "label": "Year", "type": "number", "required": false, "enabled": true}, {"key": "moto_endorsement", "label": "Do you have a current motorcycle endorsement?", "type": "yesno", "required": false, "enabled": true}]}, {"id": "social", "title": "Add a social member (optional)", "fields": [{"key": "add_social", "label": "Would you like to add a social member, such as your spouse or partner?", "type": "yesno", "required": false, "enabled": true}, {"key": "social_name", "label": "Social member name", "type": "text", "required": true, "enabled": true, "showIf": {"key": "add_social", "equals": "Yes"}}, {"key": "social_dob", "label": "Social member date of birth", "type": "date", "required": true, "enabled": true, "showIf": {"key": "add_social", "equals": "Yes"}}, {"key": "social_address", "label": "Social member address", "type": "text", "required": false, "enabled": true, "showIf": {"key": "add_social", "equals": "Yes"}}, {"key": "social_city", "label": "City", "type": "text", "required": false, "enabled": true, "showIf": {"key": "add_social", "equals": "Yes"}}, {"key": "social_state", "label": "State", "type": "text", "required": false, "enabled": true, "maxlength": 2, "showIf": {"key": "add_social", "equals": "Yes"}}, {"key": "social_zip", "label": "Zip", "type": "text", "required": false, "enabled": true, "inputmode": "numeric", "showIf": {"key": "add_social", "equals": "Yes"}}, {"key": "social_phone", "label": "Social member phone", "type": "tel", "required": false, "enabled": true, "showIf": {"key": "add_social", "equals": "Yes"}}, {"key": "social_email", "label": "Social member email", "type": "email", "required": false, "enabled": true, "showIf": {"key": "add_social", "equals": "Yes"}}]}, {"id": "background", "title": "Background", "fields": [{"key": "convicted", "label": "Have you been convicted of a crime which has not been expunged?", "type": "yesno", "required": true, "enabled": true}, {"key": "convicted_explain", "label": "Please explain", "type": "textarea", "required": true, "enabled": true, "showIf": {"key": "convicted", "equals": "Yes"}}]}]}'::jsonb);
alter table public.application_settings enable row level security;
create policy "officers read application settings" on public.application_settings for select using (is_officer());
create policy "president/treasurer edit application settings" on public.application_settings for update
  using (can_manage_applications()) with check (can_manage_applications());
grant select, update on public.application_settings to authenticated;

-- ───────── Prospects (one per invitation) ─────────
create table public.prospects (
  id              uuid primary key default gen_random_uuid(),
  first_name      text not null default '',
  last_name       text not null default '',
  phone           text,
  email           text,
  token           uuid not null unique default gen_random_uuid(),   -- the secret in their link
  status          text not null default 'invited' check (status in ('invited','submitted','accepted','rejected','withdrawn')),
  invited_by      uuid references public.profiles(id) on delete set null default auth.uid(),
  invited_at      timestamptz not null default now(),
  submitted_at    timestamptz,
  membership_type text,
  decided_by      uuid references public.profiles(id) on delete set null,
  decided_at      timestamptz,
  decision_note   text,
  roster_id       uuid references public.roster(id) on delete set null,
  notes           text,
  created_at      timestamptz not null default now()
);
alter table public.prospects enable row level security;
create policy "officers read prospects"   on public.prospects for select using (is_officer());
create policy "officers add prospects"    on public.prospects for insert with check (is_officer());
create policy "officers update prospects" on public.prospects for update using (is_officer()) with check (is_officer());
create policy "officers delete prospects" on public.prospects for delete using (is_officer());
grant select, insert, update, delete on public.prospects to authenticated;

-- Decisions go through decide_application(); stop plain updates from setting them.
create or replace function public.guard_prospect_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') = 'authenticated' and pg_trigger_depth() = 1 and (
       new.status in ('accepted','rejected') and new.status is distinct from old.status
       or new.decided_by is distinct from old.decided_by or new.decided_at is distinct from old.decided_at
       or new.submitted_at is distinct from old.submitted_at or new.token is distinct from old.token and old.status <> 'invited') then
    raise exception 'Use the application review to accept or reject';
  end if;
  return new;
end $$;
revoke execute on function public.guard_prospect_update() from public, anon, authenticated;
create trigger guard_prospect_update before update on public.prospects
  for each row execute function public.guard_prospect_update();

-- ───────── Submitted applications (written only by the apply Edge Function) ─────────
create table public.applications (
  id              uuid primary key default gen_random_uuid(),
  prospect_id     uuid not null unique references public.prospects(id) on delete cascade,
  answers         jsonb not null,
  signature_path  text not null,          -- storage: applications/<prospect_id>/signature.png
  signed_name     text not null,
  signed_at       timestamptz not null default now(),
  form_snapshot   jsonb not null,         -- club terms, fees and fields exactly as the applicant saw them
  user_agent      text,
  ip              text
);
alter table public.applications enable row level security;
create policy "officers read applications" on public.applications for select using (is_officer());
grant select on public.applications to authenticated;

-- Signatures: private bucket, officers can view.
insert into storage.buckets (id, name, public) values ('applications', 'applications', false) on conflict (id) do nothing;
create policy "officers read application files" on storage.objects for select
  using (bucket_id = 'applications' and public.is_officer());

-- ───────── Decide: accept adds them to the roster (so they're pre-approved in the app) ─────────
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

  update prospects set status = p_decision, membership_type = p_membership_type, decision_note = nullif(p_note, ''),
         decided_by = auth.uid(), decided_at = now(), roster_id = rid
  where id = pr.id;
  return rid;
end $$;
revoke all on function public.decide_application(uuid, text, text, text) from public, anon;
grant execute on function public.decide_application(uuid, text, text, text) to authenticated;
