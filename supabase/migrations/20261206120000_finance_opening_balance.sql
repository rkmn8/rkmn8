-- Starting (January 1) balance per year, so Finances can show cash on hand:
-- starting balance + money in − money out. A year without one carries over the previous year's ending balance.
create table public.finance_years (
  year            int primary key check (year between 2000 and 2100),
  opening_balance numeric(12,2) not null,
  updated_by      uuid references public.profiles(id) on delete set null default auth.uid(),
  updated_at      timestamptz not null default now()
);
alter table public.finance_years enable row level security;
create policy "finance officers manage years" on public.finance_years for all to authenticated
  using (public.can_manage_finances()) with check (public.can_manage_finances());
grant select, insert, update, delete on public.finance_years to authenticated;
revoke truncate, references, trigger on public.finance_years from anon, authenticated;
