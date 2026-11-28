-- Server-managed profile fields stay blocked for app users, but updates made by our own triggers
-- (pg_trigger_depth() > 1, e.g. handle_first_sign_in during sign-in) are allowed.
create or replace function public.guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.role is distinct from old.role or new.status is distinct from old.status
      or new.email is distinct from old.email) and not is_officer() then
    raise exception 'Only officers can change membership status or role';
  end if;
  if coalesce(auth.role(), '') in ('authenticated', 'anon') and pg_trigger_depth() = 1 and (
       new.joined_at is distinct from old.joined_at
       or new.signup_alert_sent_at is distinct from old.signup_alert_sent_at) then
    raise exception 'That field is managed by the server';
  end if;
  return new;
end $$;
revoke execute on function public.guard_profile_update() from public, anon, authenticated;
