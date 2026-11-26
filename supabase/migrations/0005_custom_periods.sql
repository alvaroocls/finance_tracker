-- Custom & overridden pay periods (start date, end date, optional label).

create table if not exists public.custom_periods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source_key text,
  start_date date not null,
  end_date date not null,
  label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint custom_periods_valid_range check (end_date >= start_date)
);

create unique index if not exists custom_periods_user_start_idx
  on public.custom_periods (user_id, start_date);

create unique index if not exists custom_periods_user_source_key_idx
  on public.custom_periods (user_id, source_key)
  where source_key is not null;

create index if not exists custom_periods_user_dates_idx
  on public.custom_periods (user_id, start_date desc);

drop trigger if exists custom_periods_set_updated_at on public.custom_periods;
create trigger custom_periods_set_updated_at
before update on public.custom_periods
for each row execute function public.set_updated_at();

alter table public.custom_periods enable row level security;

drop policy if exists "custom_periods_all_own" on public.custom_periods;
create policy "custom_periods_all_own" on public.custom_periods
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.custom_periods to authenticated;
