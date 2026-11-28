-- This project does not auto-grant table privileges, so Edge Functions using the service role key could not
-- read any table: the calendar feed returned 404, and send-push / invite-member failed at their first query.
-- service_role bypasses RLS by design; it is only ever used server-side inside Edge Functions.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
