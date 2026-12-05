-- Finances: the President, Treasurer and Quartermaster log purchases and income (with a receipt photo or PDF),
-- import the bank's CSV history to match against them, and print the annual report.
-- No one else can see any of it.

create or replace function public.can_manage_finances() returns boolean
language sql stable security definer set search_path = public as $$
  select is_officer() and (
    exists (select 1 from officer_seats where profile_id = auth.uid() and title in ('President', 'Treasurer', 'Quartermaster'))
    or exists (select 1 from profiles where id = auth.uid() and email = 'mn8@redknightsmc.com'));
$$;
revoke all on function public.can_manage_finances() from public, anon;
grant execute on function public.can_manage_finances() to authenticated;

-- ───────── What came in and went out ─────────
create table public.ledger_entries (
  id           uuid primary key default gen_random_uuid(),
  entry_date   date not null default current_date,
  kind         text not null check (kind in ('income', 'expense')),
  category     text not null,
  amount       numeric(10,2) not null check (amount > 0),
  description  text not null default '',
  party        text not null default '',          -- paid to / received from
  receipt_path text,                              -- storage: receipts/<entry id>/<file>
  receipt_name text,
  created_by   uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now()
);
create index ledger_entries_date on public.ledger_entries (entry_date desc);
alter table public.ledger_entries enable row level security;
create policy "finance officers manage ledger" on public.ledger_entries for all to authenticated
  using (public.can_manage_finances()) with check (public.can_manage_finances());
grant select, insert, update, delete on public.ledger_entries to authenticated;
revoke truncate, references, trigger on public.ledger_entries from anon, authenticated;

-- ───────── Bank history, imported from the bank's CSV download ─────────
create table public.bank_lines (
  id          uuid primary key default gen_random_uuid(),
  posted_on   date not null,
  amount      numeric(10,2) not null check (amount <> 0),   -- money in is positive, money out negative
  description text not null default '',
  fingerprint text not null unique,                         -- date|amount|description|n: re-importing adds nothing twice
  entry_id    uuid unique references public.ledger_entries(id) on delete set null,   -- the matched entry
  imported_by uuid references public.profiles(id) on delete set null default auth.uid(),
  imported_at timestamptz not null default now()
);
create index bank_lines_posted on public.bank_lines (posted_on desc);
alter table public.bank_lines enable row level security;
create policy "finance officers manage bank lines" on public.bank_lines for all to authenticated
  using (public.can_manage_finances()) with check (public.can_manage_finances());
grant select, insert, update, delete on public.bank_lines to authenticated;
revoke truncate, references, trigger on public.bank_lines from anon, authenticated;

-- ───────── Receipts (private bucket) ─────────
insert into storage.buckets (id, name, public) values ('receipts', 'receipts', false) on conflict (id) do nothing;
create policy "finance officers read receipts" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and public.can_manage_finances());
create policy "finance officers add receipts" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and public.can_manage_finances());
create policy "finance officers remove receipts" on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and public.can_manage_finances());
