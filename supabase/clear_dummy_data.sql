-- Active: 1730336672516@@127.0.0.1@3306
do $$
declare
  v_user_id uuid;
  v_email text := 'REPLACE_WITH_YOUR_LOGIN_EMAIL';
begin
  if v_email = 'REPLACE_WITH_YOUR_LOGIN_EMAIL' then
    select id into v_user_id from auth.users order by created_at limit 1;
  else
    select id into v_user_id from auth.users where email = v_email;
  end if;

  if v_user_id is null then
    raise exception 'No auth user found for %', v_email;
  end if;

  delete from public.budgets
  where user_id = v_user_id
    and period in (
      select to_char(date, 'YYYY-MM-DD')
      from public.transactions
      where user_id = v_user_id and note like '[DEMO] Salary %'
    );

  delete from public.transactions
  where user_id = v_user_id and note like '[DEMO]%';

  delete from public.savings_contributions
  where user_id = v_user_id and note like '[DEMO]%';

  delete from public.savings_goals
  where user_id = v_user_id and name like 'Demo %';

  delete from public.accounts
  where user_id = v_user_id and name like 'Demo %';
end $$;
