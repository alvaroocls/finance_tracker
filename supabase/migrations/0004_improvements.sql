-- Additive improvements: pay-cycle preferences, linked savings transfers, and recurring templates.

-- 1. Pay-cycle preferences on profiles
alter table public.profiles
  add column if not exists cycle_mode text not null default 'auto',
  add column if not exists payday integer;

alter table public.profiles drop constraint if exists profiles_cycle_mode_check;
alter table public.profiles
  add constraint profiles_cycle_mode_check
  check (cycle_mode in ('auto', 'fixed_day', 'calendar'));

alter table public.profiles drop constraint if exists profiles_payday_check;
alter table public.profiles
  add constraint profiles_payday_check
  check (payday is null or (payday between 1 and 28));

-- 2. Optional linked transfer transaction on savings contributions
alter table public.savings_contributions
  add column if not exists transaction_id uuid references public.transactions (id) on delete set null;

create index if not exists savings_contributions_user_date_idx
  on public.savings_contributions (user_id, date desc);

-- 3. Recurring bills & income templates
create table if not exists public.recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  type public.transaction_type not null,
  amount numeric(16, 2) not null check (amount > 0),
  account_id uuid not null references public.accounts (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  transfer_account_id uuid references public.accounts (id) on delete set null,
  day_of_month integer not null default 1 check (day_of_month between 1 and 31),
  note text,
  active boolean not null default true,
  last_logged_period text,
  created_at timestamptz not null default now(),
  constraint recurring_transfer_requires_destination check (
    type <> 'transfer' or transfer_account_id is not null
  )
);

create index if not exists recurring_transactions_user_active_idx
  on public.recurring_transactions (user_id, active);

alter table public.recurring_transactions enable row level security;

drop policy if exists "recurring_transactions_all_own" on public.recurring_transactions;
create policy "recurring_transactions_all_own" on public.recurring_transactions
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.recurring_transactions to authenticated;
