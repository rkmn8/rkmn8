-- Documents split: "Club information" (all members) and "Officer documents" (officers only).
alter table public.documents
  add column audience text not null default 'members' check (audience in ('members', 'officers')),
  add column prospect_id uuid references public.prospects(id) on delete set null;

drop policy "members read docs" on public.documents;
create policy "members read club info; officers read all" on public.documents for select
  using (is_member() and (audience = 'members' or is_officer()));

-- Files: officer documents live under docs/officers/... and only officers can open them.
drop policy "members read club files" on storage.objects;
create policy "members read club files" on storage.objects for select using (
  public.is_member() and (
    bucket_id in ('photos', 'avatars')
    or (bucket_id = 'docs' and ((storage.foldername(name))[1] is distinct from 'officers' or public.is_officer()))
  ));
