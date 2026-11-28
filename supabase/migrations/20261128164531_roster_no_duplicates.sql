-- The same person (name + email) can't be on the roster twice. Couples who share an email are still fine.
create unique index roster_unique_person
  on public.roster (lower(first_name), lower(last_name), lower(coalesce(email, '')));
