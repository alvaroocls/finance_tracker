-- Allow paycheck periods (start date) in addition to legacy YYYY-MM periods.

alter table public.budgets drop constraint if exists budgets_period_check;
alter table public.budgets
  add constraint budgets_period_check
  check (period ~ '^[0-9]{4}-[0-9]{2}(-[0-9]{2})?$');
