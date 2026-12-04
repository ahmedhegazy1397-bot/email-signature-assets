-- MIZAN Phase 0 core: accounts, import devices, transactions, double-entry ledger, RLS.
-- All money is bigint minor units (2dp). Client roles can READ own rows only; every
-- financial write goes through SECURITY DEFINER functions (atomic, auditable).

create table public.financial_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null check (length(name) between 1 and 80),
  institution text,
  account_type text not null check (account_type in ('bank','debit_card','credit_card','cash','wallet','savings','investment','other')),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  opening_balance_minor bigint not null default 0,
  card_last4 char(4) check (card_last4 ~ '^[0-9]{4}$'),
  credit_limit_minor bigint check (credit_limit_minor is null or credit_limit_minor >= 0),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create index financial_accounts_user_idx on public.financial_accounts (user_id);
create unique index financial_accounts_card_uidx on public.financial_accounts (user_id, card_last4) where card_last4 is not null and not archived;

create table public.import_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null check (length(name) between 1 and 60),
  token_hash text not null unique,                 -- sha256 only; plaintext token is shown once
  scopes text[] not null default array['ingest:write'],
  default_account_id uuid references public.financial_accounts(id) on delete set null,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);
create index import_devices_user_idx on public.import_devices (user_id);
create index import_devices_default_account_idx on public.import_devices (default_account_id);

create table public.import_events (               -- outcome codes only; never message text
  id bigint generated always as identity primary key,
  device_id uuid not null references public.import_devices(id) on delete cascade,
  outcome text not null check (length(outcome) <= 40),
  http_status int not null,
  created_at timestamptz not null default now()
);
create index import_events_rate_idx on public.import_events (device_id, created_at desc);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  account_id uuid not null references public.financial_accounts(id),
  device_id uuid references public.import_devices(id) on delete set null,
  type text not null check (type in ('expense','income','transfer_in','transfer_out','cash_withdrawal','refund','card_repayment')),
  amount_minor bigint not null check (amount_minor > 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  merchant text check (length(merchant) <= 80),
  category text check (length(category) <= 60),
  card_last4 char(4) check (card_last4 ~ '^[0-9]{4}$'),
  occurred_on date,
  received_at timestamptz not null,
  source text not null default 'apple_shortcuts' check (source in ('apple_shortcuts','manual','sms_paste','csv','pdf')),
  confidence numeric(3,2) check (confidence between 0 and 1),
  review_status text not null check (review_status in ('validated','pending_review','rejected')),
  review_reasons text[] not null default '{}',
  possible_duplicate boolean not null default false,
  idempotency_key text not null unique,
  fuzzy_key text not null,
  created_at timestamptz not null default now()
);
create index transactions_user_time_idx on public.transactions (user_id, received_at desc);
create index transactions_review_idx on public.transactions (user_id) where review_status = 'pending_review';
create index transactions_fuzzy_idx on public.transactions (user_id, fuzzy_key, received_at);
create index transactions_account_idx on public.transactions (account_id);
create index transactions_device_idx on public.transactions (device_id);

-- Double-entry postings: every transaction's postings must sum to zero.
create table public.ledger_postings (
  id bigint generated always as identity primary key,
  transaction_id uuid not null references public.transactions(id) on delete restrict,
  user_id uuid not null,
  account_id uuid references public.financial_accounts(id),   -- null for the system counter-posting
  counter_kind text check (counter_kind in ('expense','income','transfer_clearing')),
  amount_minor bigint not null,
  currency char(3) not null,
  check ((account_id is null) <> (counter_kind is null))
);
create index ledger_postings_tx_idx on public.ledger_postings (transaction_id);
create index ledger_postings_account_idx on public.ledger_postings (account_id);
create index ledger_postings_user_idx on public.ledger_postings (user_id);

create function public.mizan_assert_balanced() returns trigger language plpgsql set search_path = public as $$
begin
  if (select coalesce(sum(amount_minor),0) from public.ledger_postings where transaction_id = new.transaction_id) <> 0 then
    raise exception 'unbalanced ledger entry for transaction %', new.transaction_id using errcode = '23514';
  end if;
  return null;
end $$;
create constraint trigger ledger_balanced after insert on public.ledger_postings
  deferrable initially deferred for each row execute function public.mizan_assert_balanced();

-- Postings are append-only.
create function public.mizan_no_mutation() returns trigger language plpgsql set search_path = public as $$
begin raise exception 'ledger_postings are append-only'; end $$;
create trigger ledger_no_update before update or delete on public.ledger_postings
  for each row execute function public.mizan_no_mutation();

create view public.account_balances with (security_invoker = true) as
  select a.id as account_id, a.user_id, a.name, a.currency,
         a.opening_balance_minor + coalesce(sum(p.amount_minor), 0) as balance_minor
  from public.financial_accounts a
  left join public.ledger_postings p on p.account_id = a.id
  group by a.id;

-- ---------- RLS ----------
alter table public.financial_accounts enable row level security;
alter table public.import_devices   enable row level security;
alter table public.import_events    enable row level security;
alter table public.transactions     enable row level security;
alter table public.ledger_postings  enable row level security;

create policy accounts_select on public.financial_accounts for select to authenticated using (user_id = (select auth.uid()));
create policy accounts_insert on public.financial_accounts for insert to authenticated with check (user_id = (select auth.uid()));
create policy accounts_update on public.financial_accounts for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy devices_select  on public.import_devices   for select to authenticated using (user_id = (select auth.uid()));
create policy events_select   on public.import_events    for select to authenticated using (exists (select 1 from public.import_devices d where d.id = device_id and d.user_id = (select auth.uid())));
create policy tx_select       on public.transactions     for select to authenticated using (user_id = (select auth.uid()));
create policy postings_select on public.ledger_postings  for select to authenticated using (user_id = (select auth.uid()));

revoke all on all tables in schema public from anon, authenticated;
grant select, insert, update on public.financial_accounts to authenticated;
grant select (id, user_id, name, scopes, default_account_id, revoked_at, last_used_at, created_at) on public.import_devices to authenticated; -- token_hash NOT readable
grant select on public.import_events, public.transactions, public.ledger_postings, public.account_balances to authenticated;
grant all on all tables in schema public to service_role;

-- ---------- functions ----------
create function public.mizan_post_to_ledger(p_tx uuid) returns void language plpgsql security definer set search_path = public as $$
declare t public.transactions; v_sign int; v_kind text;
begin
  select * into t from public.transactions where id = p_tx for update;
  if not found then raise exception 'transaction not found'; end if;
  if t.review_status <> 'validated' then raise exception 'only validated transactions post to the ledger'; end if;
  if exists (select 1 from public.ledger_postings where transaction_id = p_tx) then return; end if;  -- idempotent
  v_sign := case when t.type in ('income','refund','transfer_in') then 1 else -1 end;
  v_kind := case when t.type in ('income','refund') then 'income' when t.type = 'expense' then 'expense' else 'transfer_clearing' end;
  insert into public.ledger_postings (transaction_id, user_id, account_id, counter_kind, amount_minor, currency)
  values (t.id, t.user_id, t.account_id, null, v_sign * t.amount_minor, t.currency),
         (t.id, t.user_id, null, v_kind, -v_sign * t.amount_minor, t.currency);
end $$;

create function public.mizan_resolve_account(p_user uuid, p_device uuid, p_last4 text) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select a.id from public.financial_accounts a where a.user_id = p_user and not a.archived and p_last4 is not null and a.card_last4 = p_last4),
    (select d.default_account_id from public.import_devices d join public.financial_accounts a on a.id = d.default_account_id
       where d.id = p_device and d.user_id = p_user and not a.archived));
$$;

create function public.mizan_has_near_duplicate(p_user uuid, p_fuzzy text, p_at timestamptz, p_window int) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.transactions t where t.user_id = p_user and t.fuzzy_key = p_fuzzy
    and t.received_at between p_at - make_interval(secs => p_window) and p_at + make_interval(secs => p_window));
$$;

create function public.mizan_ingest_transaction(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_existing uuid; v_user uuid := (p->>'user_id')::uuid; v_status text := p->>'status';
begin
  -- defence in depth: device and account must belong to the same user
  if not exists (select 1 from public.import_devices where id = (p->>'device_id')::uuid and user_id = v_user and revoked_at is null) then
    raise exception 'device not authorised' using errcode = '42501'; end if;
  if not exists (select 1 from public.financial_accounts where id = (p->>'account_id')::uuid and user_id = v_user) then
    raise exception 'account not owned by user' using errcode = '42501'; end if;

  insert into public.transactions (user_id, account_id, device_id, type, amount_minor, currency, merchant, category, card_last4,
      occurred_on, received_at, source, confidence, review_status, review_reasons, possible_duplicate, idempotency_key, fuzzy_key)
  values (v_user, (p->>'account_id')::uuid, (p->>'device_id')::uuid, p->>'type', (p->>'amount_minor')::bigint, p->>'currency',
      p->>'merchant', p->>'category', p->>'card_last4', (p->>'occurred_on')::date, (p->>'received_at')::timestamptz,
      'apple_shortcuts', (p->>'confidence')::numeric, v_status,
      coalesce(array(select jsonb_array_elements_text(p->'review_reasons')), '{}'),
      coalesce((p->>'possible_duplicate')::boolean, false), p->>'idempotency_key', p->>'fuzzy_key')
  on conflict (idempotency_key) do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_existing from public.transactions where idempotency_key = p->>'idempotency_key';
    return jsonb_build_object('duplicate', true, 'id', v_existing);
  end if;
  if v_status = 'validated' then perform public.mizan_post_to_ledger(v_id); end if;   -- same DB transaction => atomic
  return jsonb_build_object('duplicate', false, 'id', v_id);
end $$;

create function public.mizan_approve_transaction(p_tx uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  update public.transactions set review_status = 'validated'
   where id = p_tx and user_id = (select auth.uid()) and review_status = 'pending_review';
  if not found then raise exception 'not found or not pending' using errcode = '42501'; end if;
  perform public.mizan_post_to_ledger(p_tx);
end $$;

create function public.mizan_reject_transaction(p_tx uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  update public.transactions set review_status = 'rejected'
   where id = p_tx and user_id = (select auth.uid()) and review_status = 'pending_review';
  if not found then raise exception 'not found or not pending' using errcode = '42501'; end if;
end $$;

-- Returns the plaintext token ONCE; only its hash is stored. Hash scheme must match ingest.ts hashToken().
create function public.mizan_create_device(p_name text, p_default_account uuid default null) returns text
language plpgsql security definer set search_path = public as $$
declare v_token text := 'mzn_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''); v_user uuid := (select auth.uid());
begin
  if v_user is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if p_default_account is not null and not exists (select 1 from public.financial_accounts where id = p_default_account and user_id = v_user) then
    raise exception 'account not owned by user' using errcode = '42501'; end if;
  insert into public.import_devices (user_id, name, token_hash, default_account_id)
  values (v_user, p_name, encode(sha256(convert_to('mizan-device-token:' || v_token, 'utf8')), 'hex'), p_default_account);
  return v_token;
end $$;

create function public.mizan_revoke_device(p_device uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  update public.import_devices set revoked_at = now() where id = p_device and user_id = (select auth.uid()) and revoked_at is null;
  if not found then raise exception 'not found' using errcode = '42501'; end if;
end $$;

-- Ingestion internals: service_role only. User-facing RPCs: authenticated only.
revoke all on function public.mizan_post_to_ledger(uuid), public.mizan_resolve_account(uuid,uuid,text),
  public.mizan_has_near_duplicate(uuid,text,timestamptz,int), public.mizan_ingest_transaction(jsonb),
  public.mizan_approve_transaction(uuid), public.mizan_reject_transaction(uuid),
  public.mizan_create_device(text,uuid), public.mizan_revoke_device(uuid) from public, anon, authenticated;
grant execute on function public.mizan_post_to_ledger(uuid), public.mizan_resolve_account(uuid,uuid,text),
  public.mizan_has_near_duplicate(uuid,text,timestamptz,int), public.mizan_ingest_transaction(jsonb) to service_role;
grant execute on function public.mizan_approve_transaction(uuid), public.mizan_reject_transaction(uuid),
  public.mizan_create_device(text,uuid), public.mizan_revoke_device(uuid) to authenticated;
