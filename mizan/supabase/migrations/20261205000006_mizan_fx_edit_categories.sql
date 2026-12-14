-- Phase 1.5: foreign-currency settlement (daily FX), edit/delete by reversal, custom categories.
-- Ledger rule stays: postings are append-only. Delete/edit append reversing postings.

-- ---------- columns ----------
alter table public.transactions
  add column settled_amount_minor bigint check (settled_amount_minor is null or settled_amount_minor > 0),
  add column settled_currency char(3) check (settled_currency is null or settled_currency ~ '^[A-Z]{3}$'),
  add column fx_rate numeric(24,10),
  add column fx_rate_date date,
  add column deleted_at timestamptz,
  add column edited_at timestamptz;
create index transactions_live_idx on public.transactions (user_id, received_at desc) where deleted_at is null;

-- ---------- FX rates (USD base, one row per day per currency) ----------
create table public.fx_rates (
  rate_date date not null,
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  per_usd numeric(24,10) not null check (per_usd > 0),
  fetched_at timestamptz not null default now(),
  primary key (rate_date, currency)
);
alter table public.fx_rates enable row level security;      -- no client policies: only definer functions read it
revoke all on public.fx_rates from anon, authenticated;
grant all on public.fx_rates to service_role;

-- Converts minor units using the latest day <= p_on (max 10 days old). Returns null when no rate exists.
create function public.mizan_fx_convert(p_amount bigint, p_from char, p_to char, p_on date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d date; rf numeric; rt numeric; v_rate numeric;
begin
  if p_from = p_to then return jsonb_build_object('amount', p_amount, 'rate', 1, 'rate_date', p_on); end if;
  select a.rate_date, a.per_usd, b.per_usd into d, rf, rt
    from public.fx_rates a join public.fx_rates b on b.rate_date = a.rate_date and b.currency = p_to
   where a.currency = p_from and a.rate_date <= p_on and a.rate_date >= p_on - 10
   order by a.rate_date desc limit 1;
  if d is null then return null; end if;
  v_rate := rt / rf;
  return jsonb_build_object('amount', greatest(round(p_amount * v_rate), 1)::bigint, 'rate', v_rate, 'rate_date', d);
end $$;

-- Stores an exchangerate API payload (open.er-api.com v6 shape). Sanity-checks the SAR peg.
create function public.mizan_store_fx_rates(p jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare v_date date; n int := 0; c text; v numeric; sar numeric := (p->'rates'->>'SAR')::numeric;
begin
  if coalesce(p->>'result', '') <> 'success' or coalesce(p->>'base_code', '') <> 'USD' then raise exception 'unexpected fx payload'; end if;
  if sar is null or sar not between 3.6 and 3.9 then raise exception 'fx sanity check failed (SAR peg)'; end if;
  v_date := (to_timestamp((p->>'time_last_update_unix')::bigint) at time zone 'utc')::date;
  foreach c in array array['USD','SAR','EGP','EUR','GBP','AED','KWD','QAR','BHD','OMR'] loop
    v := (p->'rates'->>c)::numeric;
    if v is not null and v > 0 then
      insert into public.fx_rates (rate_date, currency, per_usd) values (v_date, c, v)
        on conflict (rate_date, currency) do update set per_usd = excluded.per_usd, fetched_at = now();
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

-- ---------- ledger posting with settlement ----------
create function public.mizan__reverse(p_tx uuid) returns void language sql security definer set search_path = public as $$
  insert into public.ledger_postings (transaction_id, user_id, account_id, counter_kind, amount_minor, currency)
  select transaction_id, user_id, account_id, counter_kind, -sum(amount_minor), currency
    from public.ledger_postings where transaction_id = p_tx
   group by transaction_id, user_id, account_id, counter_kind, currency
  having sum(amount_minor) <> 0
$$;

create function public.mizan__post(p_tx uuid, p_force boolean) returns void language plpgsql security definer set search_path = public as $$
declare t public.transactions; v_sign int; v_kind text; v_acc_cur char(3); v_amt bigint; v_conv jsonb;
begin
  select * into t from public.transactions where id = p_tx for update;
  if not found then raise exception 'transaction not found'; end if;
  if t.deleted_at is not null then raise exception 'transaction is deleted'; end if;
  if t.review_status <> 'validated' then raise exception 'only validated transactions post to the ledger'; end if;
  if not p_force and exists (select 1 from public.ledger_postings where transaction_id = p_tx) then return; end if;  -- idempotent
  select currency into v_acc_cur from public.financial_accounts where id = t.account_id;
  v_amt := t.amount_minor;
  if t.currency <> v_acc_cur then
    if t.settled_amount_minor is not null and t.settled_currency = v_acc_cur then
      v_amt := t.settled_amount_minor;
    else
      v_conv := public.mizan_fx_convert(t.amount_minor, t.currency, v_acc_cur, coalesce(t.occurred_on, (t.received_at at time zone 'utc')::date));
      if v_conv is null then raise exception 'no exchange rate available for % to % (try again after the nightly rate update)', t.currency, v_acc_cur using errcode = '22023'; end if;
      v_amt := (v_conv->>'amount')::bigint;
      update public.transactions set settled_amount_minor = v_amt, settled_currency = v_acc_cur, fx_rate = (v_conv->>'rate')::numeric,
             fx_rate_date = (v_conv->>'rate_date')::date,
             review_reasons = array_append(array_remove(review_reasons, 'fx_estimated'), 'fx_estimated')
       where id = p_tx;
    end if;
  end if;
  v_sign := case when t.type in ('income','refund','transfer_in') then 1 else -1 end;
  v_kind := case when t.type in ('income','refund') then 'income' when t.type = 'expense' then 'expense' else 'transfer_clearing' end;
  insert into public.ledger_postings (transaction_id, user_id, account_id, counter_kind, amount_minor, currency)
  values (t.id, t.user_id, t.account_id, null, v_sign * v_amt, v_acc_cur),
         (t.id, t.user_id, null, v_kind, -v_sign * v_amt, v_acc_cur);
end $$;

create or replace function public.mizan_post_to_ledger(p_tx uuid) returns void language sql security definer set search_path = public as $$
  select public.mizan__post(p_tx, false)
$$;
revoke all on function public.mizan__reverse(uuid), public.mizan__post(uuid, boolean), public.mizan_post_to_ledger(uuid) from public, anon, authenticated;

-- ---------- ingest: settle foreign currency, hold only when no rate exists ----------
create or replace function public.mizan_ingest_transaction(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_existing uuid; v_user uuid := (p->>'user_id')::uuid; v_status text := p->>'status';
        v_reasons text[]; v_acc_cur char(3); v_conv jsonb; v_cur char(3) := p->>'currency';
begin
  if not exists (select 1 from public.import_devices where id = (p->>'device_id')::uuid and user_id = v_user and revoked_at is null) then
    raise exception 'device not authorised' using errcode = '42501'; end if;
  select currency into v_acc_cur from public.financial_accounts where id = (p->>'account_id')::uuid and user_id = v_user;
  if not found then raise exception 'account not owned by user' using errcode = '42501'; end if;

  v_reasons := coalesce(array(select jsonb_array_elements_text(p->'review_reasons')), '{}');
  if v_cur <> v_acc_cur then
    v_conv := public.mizan_fx_convert((p->>'amount_minor')::bigint, v_cur, v_acc_cur, coalesce((p->>'occurred_on')::date, ((p->>'received_at')::timestamptz at time zone 'utc')::date));
    if v_conv is null then v_status := 'pending_review'; v_reasons := array_append(v_reasons, 'fx_rate_missing');
    else v_reasons := array_append(v_reasons, 'fx_estimated'); end if;
  end if;

  insert into public.transactions (user_id, account_id, device_id, type, amount_minor, currency, merchant, category, card_last4,
      occurred_on, received_at, source, confidence, review_status, review_reasons, possible_duplicate, idempotency_key, fuzzy_key,
      settled_amount_minor, settled_currency, fx_rate, fx_rate_date)
  values (v_user, (p->>'account_id')::uuid, (p->>'device_id')::uuid, p->>'type', (p->>'amount_minor')::bigint, v_cur,
      p->>'merchant', p->>'category', p->>'card_last4', (p->>'occurred_on')::date, (p->>'received_at')::timestamptz,
      'apple_shortcuts', (p->>'confidence')::numeric, v_status, v_reasons,
      coalesce((p->>'possible_duplicate')::boolean, false), p->>'idempotency_key', p->>'fuzzy_key',
      (v_conv->>'amount')::bigint, case when v_conv is null then null else v_acc_cur end, (v_conv->>'rate')::numeric, (v_conv->>'rate_date')::date)
  on conflict (idempotency_key) do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_existing from public.transactions where idempotency_key = p->>'idempotency_key';
    return jsonb_build_object('duplicate', true, 'id', v_existing);
  end if;
  if v_status = 'validated' then perform public.mizan_post_to_ledger(v_id); end if;
  return jsonb_build_object('duplicate', false, 'id', v_id);
end $$;
revoke all on function public.mizan_ingest_transaction(jsonb) from public, anon, authenticated;
grant execute on function public.mizan_ingest_transaction(jsonb) to service_role;

create or replace function public.mizan_has_near_duplicate(p_user uuid, p_fuzzy text, p_at timestamptz, p_window int) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.transactions t where t.user_id = p_user and t.fuzzy_key = p_fuzzy and t.deleted_at is null
    and t.received_at between p_at - make_interval(secs => p_window) and p_at + make_interval(secs => p_window));
$$;

-- ---------- manual entry: optional original currency (converted to the account currency) ----------
create or replace function public.mizan_add_manual_transaction(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_user uuid := (select auth.uid()); v_acc public.financial_accounts; v_id uuid; v_key text; v_amount bigint; v_type text; v_cur text;
begin
  if v_user is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  v_type := p->>'type'; v_amount := (p->>'amount_minor')::bigint;
  if v_type not in ('expense','income','refund','cash_withdrawal') then raise exception 'unsupported type' using errcode = '22023'; end if;
  if v_amount is null or v_amount <= 0 then raise exception 'amount must be positive' using errcode = '22023'; end if;
  select * into v_acc from public.financial_accounts where id = (p->>'account_id')::uuid and user_id = v_user and not archived;
  if not found then raise exception 'account not found' using errcode = '42501'; end if;
  v_cur := coalesce(nullif(upper(p->>'currency'), ''), v_acc.currency);
  if v_cur !~ '^[A-Z]{3}$' then raise exception 'invalid currency' using errcode = '22023'; end if;
  v_key := 'manual:' || v_user || ':' || coalesce(p->>'client_id', gen_random_uuid()::text);
  insert into public.transactions (user_id, account_id, type, amount_minor, currency, merchant, category, occurred_on, received_at,
      source, confidence, review_status, idempotency_key, fuzzy_key)
  values (v_user, v_acc.id, v_type, v_amount, v_cur, nullif(left(p->>'merchant', 80), ''), nullif(left(p->>'category', 60), ''),
      coalesce((p->>'occurred_on')::date, current_date), coalesce((p->>'occurred_at')::timestamptz, now()),
      'manual', 1, 'validated', v_key, 'manual')
  on conflict (idempotency_key) do nothing returning id into v_id;
  if v_id is null then select id into v_id from public.transactions where idempotency_key = v_key; return v_id; end if;
  perform public.mizan_post_to_ledger(v_id);       -- converts at the day's rate (raises if no rate exists)
  return v_id;
end $$;

-- ---------- delete / edit by reversal ----------
create function public.mizan_delete_transaction(p_tx uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid := (select auth.uid()); t public.transactions; r record;
begin
  if v_user is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select * into t from public.transactions where id = p_tx and user_id = v_user and deleted_at is null for update;
  if not found then raise exception 'not found' using errcode = '42501'; end if;
  for r in select id from public.transactions
            where user_id = v_user and deleted_at is null
              and (id = p_tx or (t.fuzzy_key like 'transfer:%' and fuzzy_key = t.fuzzy_key)) for update loop
    perform public.mizan__reverse(r.id);
    update public.transactions set deleted_at = now() where id = r.id;
  end loop;
end $$;

create function public.mizan_edit_transaction(p_tx uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid := (select auth.uid()); t public.transactions; v_amount bigint; v_cur text; v_type text; v_acc uuid; had boolean;
begin
  if v_user is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select * into t from public.transactions where id = p_tx and user_id = v_user and deleted_at is null for update;
  if not found then raise exception 'not found' using errcode = '42501'; end if;
  if t.type in ('transfer_in','transfer_out') then raise exception 'transfers cannot be edited; delete and add again' using errcode = '22023'; end if;
  v_amount := coalesce((p->>'amount_minor')::bigint, t.amount_minor);
  if v_amount <= 0 then raise exception 'amount must be positive' using errcode = '22023'; end if;
  v_cur := coalesce(nullif(upper(p->>'currency'), ''), t.currency);
  if v_cur !~ '^[A-Z]{3}$' then raise exception 'invalid currency' using errcode = '22023'; end if;
  v_type := coalesce(p->>'type', t.type);
  if v_type <> t.type and (v_type not in ('expense','income','refund','cash_withdrawal') or t.type not in ('expense','income','refund','cash_withdrawal')) then
    raise exception 'unsupported type change' using errcode = '22023'; end if;
  v_acc := coalesce((p->>'account_id')::uuid, t.account_id);
  if not exists (select 1 from public.financial_accounts where id = v_acc and user_id = v_user and not archived) then
    raise exception 'account not found' using errcode = '42501'; end if;

  had := exists (select 1 from public.ledger_postings where transaction_id = p_tx);
  if had then perform public.mizan__reverse(p_tx); end if;
  update public.transactions set
      type = v_type, amount_minor = v_amount, currency = v_cur, account_id = v_acc,
      merchant = case when p ? 'merchant' then nullif(left(p->>'merchant', 80), '') else merchant end,
      category = case when p ? 'category' then nullif(left(p->>'category', 60), '') else category end,
      occurred_on = case when p ? 'occurred_on' then nullif(p->>'occurred_on', '')::date else occurred_on end,
      settled_amount_minor = null, settled_currency = null, fx_rate = null, fx_rate_date = null,
      review_reasons = array_remove(review_reasons, 'fx_estimated'), edited_at = now()
   where id = p_tx;
  if had then perform public.mizan__post(p_tx, true); end if;   -- re-posts (converting if needed); rolls everything back on error
end $$;

-- ---------- custom categories ----------
create table public.user_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 30),
  icon text not null default 'tag' check (length(icon) between 1 and 24),
  kind text not null default 'spend' check (kind in ('spend','income')),
  created_at timestamptz not null default now()
);
create unique index user_categories_name_uidx on public.user_categories (user_id, lower(btrim(name)));
alter table public.user_categories enable row level security;
create policy cats_select on public.user_categories for select to authenticated using (user_id = (select auth.uid()));
create policy cats_insert on public.user_categories for insert to authenticated with check (user_id = (select auth.uid()));
create policy cats_update on public.user_categories for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy cats_delete on public.user_categories for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.user_categories from anon, authenticated;
grant select, insert, update, delete on public.user_categories to authenticated;
grant all on public.user_categories to service_role;

revoke all on function public.mizan_delete_transaction(uuid), public.mizan_edit_transaction(uuid, jsonb), public.mizan_fx_convert(bigint, char, char, date),
  public.mizan_store_fx_rates(jsonb), public.mizan_has_near_duplicate(uuid, text, timestamptz, int), public.mizan_add_manual_transaction(jsonb) from public, anon, authenticated;
grant execute on function public.mizan_delete_transaction(uuid), public.mizan_edit_transaction(uuid, jsonb), public.mizan_add_manual_transaction(jsonb) to authenticated;
grant execute on function public.mizan_fx_convert(bigint, char, char, date), public.mizan_store_fx_rates(jsonb), public.mizan_has_near_duplicate(uuid, text, timestamptz, int) to service_role;
