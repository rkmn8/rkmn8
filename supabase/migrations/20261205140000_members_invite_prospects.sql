-- Any active member can text a prospect the application link. Members can't see the prospects list or any
-- application: this function creates the prospect and hands back only what's needed to send the text.
create or replace function public.invite_prospect(p_first_name text, p_last_name text, p_phone text, p_email text)
returns table (token uuid, invite_sms text)
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if not public.is_member() then raise exception 'Only members can invite prospects'; end if;
  if coalesce(trim(p_first_name), '') = '' then raise exception 'Add their first name'; end if;
  if length(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g')) < 10 then
    raise exception 'Add their mobile number to text the link';
  end if;
  insert into prospects (first_name, last_name, phone, email, invited_by)
  values (trim(p_first_name), coalesce(trim(p_last_name), ''), trim(p_phone),
          nullif(lower(trim(coalesce(p_email, ''))), ''), auth.uid())
  returning prospects.token into t;
  return query select t, (select config->>'invite_sms' from application_settings where id = 1);
end $$;
revoke all on function public.invite_prospect(text, text, text, text) from public, anon;
grant execute on function public.invite_prospect(text, text, text, text) to authenticated;
