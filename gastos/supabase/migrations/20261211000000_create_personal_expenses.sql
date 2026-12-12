create table if not exists public.personal_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  description text not null check (
    char_length(btrim(description)) between 1 and 120 and char_length(description) <= 120
  ),
  amount numeric(12, 2) not null check (amount > 0),
  category text not null check (
    category in ('food', 'transport', 'home', 'health', 'leisure', 'bills', 'other')
  ),
  occurred_on date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists personal_expenses_user_occurred_on_idx
  on public.personal_expenses (user_id, occurred_on desc, created_at desc);

alter table public.personal_expenses enable row level security;

revoke all on table public.personal_expenses from anon, public;
grant select, insert, delete on table public.personal_expenses to authenticated;

drop policy if exists "Users read their own personal expenses" on public.personal_expenses;
create policy "Users read their own personal expenses"
  on public.personal_expenses
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users add their own personal expenses" on public.personal_expenses;
create policy "Users add their own personal expenses"
  on public.personal_expenses
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Users delete their own personal expenses" on public.personal_expenses;
create policy "Users delete their own personal expenses"
  on public.personal_expenses
  for delete
  to authenticated
  using (user_id = (select auth.uid()));
