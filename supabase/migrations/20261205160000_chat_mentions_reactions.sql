-- Chat: tag members (@Name) and react to posts and replies.

-- 1) Tagged members on each post or reply. The app fills this from the @names in the text;
--    send-push alerts them directly ("… tagged you"), even if they've muted chat.
alter table public.posts add column mentions uuid[] not null default '{}';

-- 2) Reactions: one per member per post or reply; tapping another one changes it.
create table public.post_reactions (
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  kind       text not null check (kind in ('like', 'care', 'sad', 'laugh', 'fire', 'ride')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.post_reactions enable row level security;
create policy "members read reactions"  on public.post_reactions for select to authenticated using (public.is_member());
create policy "members add own reaction" on public.post_reactions for insert to authenticated
  with check (public.is_member() and user_id = auth.uid());
create policy "members change own reaction" on public.post_reactions for update to authenticated
  using (user_id = auth.uid()) with check (public.is_member() and user_id = auth.uid());
create policy "members remove own reaction" on public.post_reactions for delete to authenticated
  using (user_id = auth.uid());
grant select, insert, update, delete on public.post_reactions to authenticated;
revoke truncate, references, trigger on public.post_reactions from anon, authenticated;

alter publication supabase_realtime add table public.post_reactions;
