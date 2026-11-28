-- This project does not auto-grant table privileges to API roles. Signed-in users get table access here;
-- row-level security policies still decide which rows each person can see or change.
-- anon gets nothing. push_keys stays server-only.
grant select, insert, update, delete on
  public.profiles, public.officer_seats, public.events, public.headlines, public.posts,
  public.photos, public.documents, public.push_subscriptions, public.club_settings
to authenticated;

-- Default privileges included TRUNCATE, which bypasses row-level security. Remove it (and the other unused ones).
revoke truncate, references, trigger on
  public.profiles, public.officer_seats, public.events, public.headlines, public.posts,
  public.photos, public.documents, public.push_subscriptions, public.club_settings, public.push_keys
from anon, authenticated;
