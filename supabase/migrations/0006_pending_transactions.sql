-- Gmail / external auto-import: per-user ingest tokens, pending review queue, and RPC ingestion endpoint.

-- ---------------------------------------------------------------------------
-- 1. Per-user secret tokens for webhook / Apps Script ingestion
-- ---------------------------------------------------------------------------
create table if not exists public.ingest_tokens (
  user_id uuid primary key references auth.users (id) on delete cascade,
  token text not null unique check (length(token) >= 24),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists ingest_tokens_set_updated_at on public.ingest_tokens;
create trigger ingest_tokens_set_updated_at
before update on public.ingest_tokens
for each row execute function public.set_updated_at();

alter table public.ingest_tokens enable row level security;

drop policy if exists "ingest_tokens_all_own" on public.ingest_tokens;
create policy "ingest_tokens_all_own" on public.ingest_tokens
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.ingest_tokens to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Pending transactions queue
-- ---------------------------------------------------------------------------
create table if not exists public.pending_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  source text not null default 'gmail',
  external_id text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'dismissed')),
  type public.transaction_type not null default 'expense',
  amount numeric(16, 2) check (amount is null or amount >= 0),
  date date not null default current_date,
  merchant text,
  note text,
  account_hint text,
  raw_sender text,
  raw_subject text,
  raw_snippet text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists pending_transactions_user_source_ext_idx
  on public.pending_transactions (user_id, source, external_id)
  where external_id is not null;

create index if not exists pending_transactions_user_status_idx
  on public.pending_transactions (user_id, status, date desc, created_at desc);

drop trigger if exists pending_transactions_set_updated_at on public.pending_transactions;
create trigger pending_transactions_set_updated_at
before update on public.pending_transactions
for each row execute function public.set_updated_at();

alter table public.pending_transactions enable row level security;

drop policy if exists "pending_transactions_all_own" on public.pending_transactions;
create policy "pending_transactions_all_own" on public.pending_transactions
  for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.pending_transactions to authenticated;

-- ---------------------------------------------------------------------------
-- 3. RPC ingestion endpoint (callable with anon key + per-user ingest token)
-- ---------------------------------------------------------------------------
create or replace function public.ingest_pending_transaction(
  p_token text,
  p_external_id text default null,
  p_source text default 'gmail',
  p_type public.transaction_type default 'expense',
  p_amount numeric default null,
  p_date date default current_date,
  p_merchant text default null,
  p_note text default null,
  p_account_hint text default null,
  p_raw_sender text default null,
  p_raw_subject text default null,
  p_raw_snippet text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_external_id text;
  v_source text;
  v_date date;
  v_id uuid;
begin
  select user_id
    into v_user_id
    from public.ingest_tokens
   where token = p_token;

  if v_user_id is null then
    raise exception 'Invalid ingest token' using errcode = '28000';
  end if;

  if p_amount is not null and p_amount < 0 then
    raise exception 'Amount cannot be negative' using errcode = '22023';
  end if;

  v_external_id := nullif(trim(coalesce(p_external_id, '')), '');
  v_source := coalesce(nullif(trim(coalesce(p_source, '')), ''), 'gmail');
  v_date := coalesce(p_date, current_date);

  if v_external_id is not null then
    insert into public.pending_transactions (
      user_id,
      source,
      external_id,
      type,
      amount,
      date,
      merchant,
      note,
      account_hint,
      raw_sender,
      raw_subject,
      raw_snippet
    )
    values (
      v_user_id,
      v_source,
      v_external_id,
      coalesce(p_type, 'expense'),
      p_amount,
      v_date,
      nullif(trim(coalesce(p_merchant, '')), ''),
      nullif(trim(coalesce(p_note, '')), ''),
      nullif(trim(coalesce(p_account_hint, '')), ''),
      nullif(trim(coalesce(p_raw_sender, '')), ''),
      nullif(trim(coalesce(p_raw_subject, '')), ''),
      nullif(trim(coalesce(p_raw_snippet, '')), '')
    )
    on conflict (user_id, source, external_id) where external_id is not null do nothing
    returning id into v_id;
  else
    insert into public.pending_transactions (
      user_id,
      source,
      external_id,
      type,
      amount,
      date,
      merchant,
      note,
      account_hint,
      raw_sender,
      raw_subject,
      raw_snippet
    )
    values (
      v_user_id,
      v_source,
      null,
      coalesce(p_type, 'expense'),
      p_amount,
      v_date,
      nullif(trim(coalesce(p_merchant, '')), ''),
      nullif(trim(coalesce(p_note, '')), ''),
      nullif(trim(coalesce(p_account_hint, '')), ''),
      nullif(trim(coalesce(p_raw_sender, '')), ''),
      nullif(trim(coalesce(p_raw_subject, '')), ''),
      nullif(trim(coalesce(p_raw_snippet, '')), '')
    )
    returning id into v_id;
  end if;

  return jsonb_build_object(
    'status', case when v_id is null then 'duplicate' else 'inserted' end,
    'id', v_id
  );
end;
$$;

revoke all on function public.ingest_pending_transaction(
  text, text, text, public.transaction_type, numeric, date, text, text, text, text, text, text
) from public;

grant execute on function public.ingest_pending_transaction(
  text, text, text, public.transaction_type, numeric, date, text, text, text, text, text, text
) to anon, authenticated;
