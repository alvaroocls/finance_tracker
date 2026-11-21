do $$
declare
  v_user_id uuid;
  v_email text := 'REPLACE_WITH_YOUR_LOGIN_EMAIL';
  v_checking uuid;
  v_savings uuid;
  v_cash uuid;
  v_salary uuid;
  v_other_income uuid;
  v_food uuid;
  v_transport uuid;
  v_laundry uuid;
  v_bills uuid;
  v_fun uuid;
  v_goal_emergency uuid;
  v_goal_laptop uuid;
  v_contribution_date date;
  v_today date := current_date;
  v_salary_day int := 25;
  v_salary_date date;
  v_next_salary date;
  v_expense_date date;
  v_current_period_start date;
  v_budget_start date;
  v_i int;
  v_day int;
  v_offset int;
  v_category_ids uuid[];
begin
  if v_email = 'REPLACE_WITH_YOUR_LOGIN_EMAIL' then
    select id into v_user_id from auth.users order by created_at limit 1;
  else
    select id into v_user_id from auth.users where email = v_email;
  end if;

  if v_user_id is null then
    raise exception 'No auth user found for %', v_email;
  end if;

  insert into public.profiles (id, email, display_name)
  select v_user_id, email, 'Demo User' from auth.users where id = v_user_id
  on conflict (id) do nothing;

  delete from public.budgets
  where user_id = v_user_id
    and period in (
      select to_char(
        date_trunc('month', v_today + format('%s months', g)::interval)::date + (v_salary_day - 1),
        'YYYY-MM-DD'
      )
      from generate_series(-4, 1) g
    );

  delete from public.savings_goals where user_id = v_user_id and name like 'Demo %';

  delete from public.accounts where user_id = v_user_id and name like 'Demo %';

  insert into public.accounts (user_id, name, type, opening_balance, color)
  values (v_user_id, 'Demo Checking', 'bank', 5000000, '#3b82f6')
  returning id into v_checking;

  insert into public.accounts (user_id, name, type, opening_balance, color)
  values (v_user_id, 'Demo Savings', 'bank', 10000000, '#10b981')
  returning id into v_savings;

  insert into public.accounts (user_id, name, type, opening_balance, color)
  values (v_user_id, 'Demo Cash', 'cash', 750000, '#f59e0b')
  returning id into v_cash;

  insert into public.savings_goals
    (user_id, name, target_amount, target_date, account_id, color, archived)
  values
    (v_user_id, 'Demo Emergency Fund', 30000000,
     (v_today + interval '6 months')::date, v_savings, '#14b8a6', false)
  returning id into v_goal_emergency;

  insert into public.savings_goals
    (user_id, name, target_amount, target_date, account_id, color, archived)
  values
    (v_user_id, 'Demo New Laptop', 12000000,
     (v_today + interval '10 months')::date, v_checking, '#0ea5e9', false)
  returning id into v_goal_laptop;

  select id into v_salary from public.categories
  where user_id = v_user_id and lower(name) = 'salary' limit 1;
  if v_salary is null then
    insert into public.categories (user_id, name, type, color, is_default)
    values (v_user_id, 'Salary', 'income', '#10b981', false)
    returning id into v_salary;
  end if;

  select id into v_other_income from public.categories
  where user_id = v_user_id and lower(name) like 'other%income%' and type = 'income' limit 1;
  if v_other_income is null then
    insert into public.categories (user_id, name, type, color, is_default)
    values (v_user_id, 'Other Income', 'income', '#84cc16', false)
    returning id into v_other_income;
  end if;

  select id into v_food from public.categories
  where user_id = v_user_id and lower(name) like 'food%' and type = 'expense' limit 1;
  if v_food is null then
    insert into public.categories (user_id, name, type, color, is_default)
    values (v_user_id, 'Food', 'expense', '#f97316', false)
    returning id into v_food;
  end if;

  select id into v_transport from public.categories
  where user_id = v_user_id and lower(name) like 'transport%' and type = 'expense' limit 1;
  if v_transport is null then
    insert into public.categories (user_id, name, type, color, is_default)
    values (v_user_id, 'Transport', 'expense', '#3b82f6', false)
    returning id into v_transport;
  end if;

  select id into v_laundry from public.categories
  where user_id = v_user_id and lower(name) = 'laundry' and type = 'expense' limit 1;
  if v_laundry is null then
    insert into public.categories (user_id, name, type, color, is_default)
    values (v_user_id, 'Laundry', 'expense', '#2563eb', false)
    returning id into v_laundry;
  end if;

  select id into v_bills from public.categories
  where user_id = v_user_id and lower(name) like 'bill%' and type = 'expense' limit 1;
  if v_bills is null then
    insert into public.categories (user_id, name, type, color, is_default)
    values (v_user_id, 'Bills & Utilities', 'expense', '#0ea5e9', false)
    returning id into v_bills;
  end if;

  select id into v_fun from public.categories
  where user_id = v_user_id and lower(name) like 'entertain%' and type = 'expense' limit 1;
  if v_fun is null then
    insert into public.categories (user_id, name, type, color, is_default)
    values (v_user_id, 'Entertainment', 'expense', '#f43f5e', false)
    returning id into v_fun;
  end if;

  v_category_ids := array[v_food, v_transport, v_laundry, v_bills, v_fun];

  for v_i in -4..1 loop
    v_salary_date := date_trunc(
      'month',
      v_today + format('%s months', v_i)::interval
    )::date + (v_salary_day - 1);

    insert into public.transactions
      (user_id, account_id, category_id, type, amount, date, note)
    values
      (v_user_id, v_checking, v_salary, 'income', 12500000 + (v_i * 250000), v_salary_date,
       '[DEMO] Salary ' || to_char(v_salary_date, 'YYYY-MM'));
  end loop;

  for v_i in -4..0 loop
    v_salary_date := date_trunc(
      'month',
      v_today + format('%s months', v_i)::interval
    )::date + (v_salary_day - 1);
    v_next_salary := (v_salary_date + interval '1 month')::date;

    if v_salary_date > v_today then
      continue;
    end if;

    if v_current_period_start is null or v_salary_date > v_current_period_start then
      v_current_period_start := v_salary_date;
    end if;

    for v_day in 1..28 loop
      v_expense_date := v_salary_date + v_day;
      exit when v_expense_date > v_today or v_expense_date >= v_next_salary;

      v_offset := extract(day from v_expense_date)::int + (v_i * 3);

      insert into public.transactions
        (user_id, account_id, category_id, type, amount, date, note)
      values
        (v_user_id, v_checking, v_category_ids[((((v_offset % 5) + 5) % 5) + 1)], 'expense',
         40000 + ((((v_offset * 7319) % 175000) + 175000) % 175000), v_expense_date,
         '[DEMO] Daily spending ' || to_char(v_expense_date, 'YYYY-MM-DD'));

      if v_offset % 3 = 0 then
        insert into public.transactions
          (user_id, account_id, category_id, type, amount, date, note)
        values
          (v_user_id, v_cash, v_category_ids[(((((v_offset + 2) % 5) + 5) % 5) + 1)], 'expense',
           15000 + ((((v_offset * 3121) % 85000) + 85000) % 85000), v_expense_date,
           '[DEMO] Extra spending ' || to_char(v_expense_date, 'YYYY-MM-DD'));
      end if;
    end loop;
  end loop;

  insert into public.transactions
    (user_id, account_id, category_id, type, amount, date, note)
  values
    (v_user_id, v_checking, v_other_income, 'income', 1750000,
     least(v_current_period_start + 6, v_today), '[DEMO] Freelance income');

  insert into public.transactions
    (user_id, account_id, category_id, type, amount, date, note, transfer_account_id)
  values
    (v_user_id, v_checking, null, 'transfer', 2000000,
     least(v_current_period_start + 9, v_today), '[DEMO] Transfer to savings', v_savings);

  for v_i in -3..0 loop
    v_contribution_date := date_trunc(
      'month',
      v_today + format('%s months', v_i)::interval
    )::date + (v_salary_day - 1) + 1;

    if v_contribution_date <= v_today then
      insert into public.savings_contributions
        (user_id, goal_id, amount, date, note)
      values
        (v_user_id, v_goal_emergency, 1500000, v_contribution_date,
         '[DEMO] Emergency fund deposit');

      if v_i % 2 = 0 then
        insert into public.savings_contributions
          (user_id, goal_id, amount, date, note)
        values
          (v_user_id, v_goal_laptop, 750000, v_contribution_date,
           '[DEMO] Laptop fund deposit');
      end if;
    end if;
  end loop;

  insert into public.savings_contributions
    (user_id, goal_id, amount, date, note)
  values
    (v_user_id, v_goal_emergency, -500000,
     least(v_current_period_start + 5, v_today), '[DEMO] Emergency fund withdrawal');

  for v_i in -2..0 loop
    v_budget_start := (v_current_period_start + format('%s months', v_i)::interval)::date;

    insert into public.budgets (user_id, category_id, period, amount, threshold)
    values (v_user_id, null, to_char(v_budget_start, 'YYYY-MM-DD'), 6500000, 80);

    insert into public.budgets (user_id, category_id, period, amount, threshold)
    values (v_user_id, v_food, to_char(v_budget_start, 'YYYY-MM-DD'), 2500000, 75);

    insert into public.budgets (user_id, category_id, period, amount, threshold)
    values (v_user_id, v_transport, to_char(v_budget_start, 'YYYY-MM-DD'), 1200000, 80);

    insert into public.budgets (user_id, category_id, period, amount, threshold)
    values (v_user_id, v_laundry, to_char(v_budget_start, 'YYYY-MM-DD'), 400000, 90);
  end loop;
end $$;
