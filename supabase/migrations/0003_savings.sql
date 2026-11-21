create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  target_amount numeric(16, 2) not null check (target_amount > 0),
  target_date date,
  account_id uuid references public.accounts (id) on delete set null,
  color text not null default '#14b8a6',
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.savings_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goal_id uuid not null references public.savings_goals (id) on delete cascade,
  amount numeric(16, 2) not null check (amount <> 0),
  date date not null default current_date,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists savings_goals_user_idx
  on public.savings_goals (user_id, archived);

create index if not exists savings_contributions_user_goal_idx
  on public.savings_contributions (user_id, goal_id, date desc);

alter table public.savings_goals enable row level security;
alter table public.savings_contributions enable row level security;

drop policy if exists "savings_goals_all_own" on public.savings_goals;
create policy "savings_goals_all_own" on public.savings_goals
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "savings_contributions_all_own" on public.savings_contributions;
create policy "savings_contributions_all_own" on public.savings_contributions
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.savings_goals to authenticated;
grant select, insert, update, delete on public.savings_contributions to authenticated;
