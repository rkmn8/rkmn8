-- Applied directly in Supabase as "add_roster"; recreated here from supabase_migrations.schema_migrations.
create table public.roster (
  id uuid primary key default gen_random_uuid(),
  first_name text not null,
  last_name text not null,
  email text,
  phone text,
  address text,
  city text,
  state text,
  zip text,
  category text,
  office text,
  member_since date,
  active boolean not null default true,
  profile_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index roster_email_idx on public.roster (lower(email));
alter table public.roster enable row level security;
create policy "officers manage roster" on public.roster for all to authenticated
  using (public.is_officer()) with check (public.is_officer());

-- Directory for active members: no home addresses
create or replace function public.get_roster_directory()
returns table (id uuid, first_name text, last_name text, email text, phone text, city text,
               category text, office text, member_since date, profile_id uuid, has_account boolean)
language sql stable security definer set search_path = public as $$
  select r.id, r.first_name, r.last_name, r.email, r.phone, r.city, r.category, r.office,
         r.member_since, r.profile_id, r.profile_id is not null
  from roster r
  where r.active and public.is_member()
  order by r.last_name, r.first_name;
$$;
revoke all on function public.get_roster_directory() from public, anon;
grant execute on function public.get_roster_directory() to authenticated;

-- Roster emails are pre-approved on sign-up; listed office holders become officers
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
