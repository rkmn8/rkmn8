revoke execute on function public.is_member() from public, anon;
revoke execute on function public.is_officer() from public, anon;
grant execute on function public.is_member() to authenticated;
grant execute on function public.is_officer() to authenticated;
