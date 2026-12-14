-- Phase 1.6: several accounts per owner, matched by card OR account digits; balance adjustments;
-- own transfers / card repayments from one SMS recorded as two linked legs.
-- Ledger rule unchanged: postings are append-only, an adjustment is a normal (reversible) transaction.

-- ---------- accounts: bank account number (last 4) ----------
alter table public.financial_accounts
  add column account_last4 char(4) check (account_last4 ~ '^[0-9]{4}$');
create unique index financial_accounts_acct_uidx on public.financial_accounts (user_id, account_last4) where account_last4 is not null and not archived;

-- ---------- adjustment transaction types ----------
alter table public.transactions drop constraint transactions_type_check;
alter table public.transactions add constraint transactions_type_check
  check (type in ('expense','income','transfer_in','transfer_out','cash_withdrawal','refund','card_repayment','adjustment_in','adjustment_out'));
alter table public.ledger_postings drop constraint ledger_postings_counter_kind_check;
alter table public.ledger_postings add constraint ledger_postings_counter_kind_check
  check (counter_kind in ('expense','income','transfer_clearing','adjustment'));

create or replace function public.mizan__post(p_tx uuid, p_force boolean) returns void language plpgsql security definer set search_path = public as $$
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
  v_sign := case when t.type in ('income','refund','transfer_in','adjustment_in') then 1 else -1 end;
  v_kind := case when t.type in ('income','refund') then 'income' when t.type = 'expense' then 'expense'
                 when t.type in ('adjustment_in','adjustment_out') then 'adjustment' else 'transfer_clearing' end;
  insert into public.ledger_postings (transaction_id, user_id, account_id, counter_kind, amount_minor, currency)
  values (t.id, t.user_id, t.account_id, null, v_sign * v_amt, v_acc_cur),
         (t.id, t.user_id, null, v_kind, -v_sign * v_amt, v_acc_cur);
end $$;
revoke all on function public.mizan__post(uuid, boolean) from public, anon, authenticated;

-- ---------- account matching for imported messages ----------
create function public.mizan_find_account_by_digits(p_user uuid, p_last4 text) returns uuid
language sql stable security definer set search_path = public as $$
  select a.id from public.financial_accounts a
   where a.user_id = p_user and not a.archived and p_last4 is not null and (a.card_last4 = p_last4 or a.account_last4 = p_last4)
   order by (a.card_last4 = p_last4) desc nulls last, a.created_at limit 1
$$;
revoke all on function public.mizan_find_account_by_digits(uuid, text) from public, anon, authenticated;
grant execute on function public.mizan_find_account_by_digits(uuid, text) to service_role;

-- ---------- ingest: optional second leg when both sides are the owner's accounts ----------
create or replace function public.mizan_ingest_transaction(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_in uuid; v_existing uuid; v_user uuid := (p->>'user_id')::uuid; v_status text := p->>'status';
        v_reasons text[]; v_acc public.financial_accounts; v_cnt public.financial_accounts; v_conv jsonb; v_cur char(3) := p->>'currency';
        v_fuzzy text := p->>'fuzzy_key';
begin
  if not exists (select 1 from public.import_devices where id = (p->>'device_id')::uuid and user_id = v_user and revoked_at is null) then
    raise exception 'device not authorised' using errcode = '42501'; end if;
  select * into v_acc from public.financial_accounts where id = (p->>'account_id')::uuid and user_id = v_user;
  if not found then raise exception 'account not owned by user' using errcode = '42501'; end if;
  v_reasons := coalesce(array(select jsonb_array_elements_text(p->'review_reasons')), '{}');

  if nullif(p->>'counter_account_id', '') is not null and p->>'type' in ('transfer_out', 'card_repayment') then
    select * into v_cnt from public.financial_accounts where id = (p->>'counter_account_id')::uuid and user_id = v_user and not archived and id <> v_acc.id;
    if v_cnt.id is null or v_cnt.currency <> v_acc.currency or v_cur <> v_acc.currency then
      v_cnt := null; v_status := 'pending_review';                 -- cannot pair safely: owner decides
      v_reasons := array_append(array_remove(v_reasons, 'own_transfer'), 'own_transfer');
    else
      v_fuzzy := 'transfer:' || gen_random_uuid();                  -- links the two legs (delete removes both)
    end if;
  end if;

  if v_cur <> v_acc.currency then
    v_conv := public.mizan_fx_convert((p->>'amount_minor')::bigint, v_cur, v_acc.currency, coalesce((p->>'occurred_on')::date, ((p->>'received_at')::timestamptz at time zone 'utc')::date));
    if v_conv is null then v_status := 'pending_review'; v_reasons := array_append(v_reasons, 'fx_rate_missing');
    else v_reasons := array_append(v_reasons, 'fx_estimated'); end if;
  end if;

  insert into public.transactions (user_id, account_id, device_id, type, amount_minor, currency, merchant, category, card_last4,
      occurred_on, received_at, source, confidence, review_status, review_reasons, possible_duplicate, idempotency_key, fuzzy_key,
      settled_amount_minor, settled_currency, fx_rate, fx_rate_date)
  values (v_user, v_acc.id, (p->>'device_id')::uuid, p->>'type', (p->>'amount_minor')::bigint, v_cur,
      coalesce(v_cnt.name, p->>'merchant'), p->>'category', p->>'card_last4', (p->>'occurred_on')::date, (p->>'received_at')::timestamptz,
      'apple_shortcuts', (p->>'confidence')::numeric, v_status, v_reasons,
      coalesce((p->>'possible_duplicate')::boolean, false), p->>'idempotency_key', v_fuzzy,
      (v_conv->>'amount')::bigint, case when v_conv is null then null else v_acc.currency end, (v_conv->>'rate')::numeric, (v_conv->>'rate_date')::date)
  on conflict (idempotency_key) do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_existing from public.transactions where idempotency_key = p->>'idempotency_key';
    return jsonb_build_object('duplicate', true, 'id', v_existing);
  end if;
  if v_cnt.id is not null then
    insert into public.transactions (user_id, account_id, device_id, type, amount_minor, currency, merchant, category,
        occurred_on, received_at, source, confidence, review_status, review_reasons, possible_duplicate, idempotency_key, fuzzy_key)
    values (v_user, v_cnt.id, (p->>'device_id')::uuid, 'transfer_in', (p->>'amount_minor')::bigint, v_cur, v_acc.name, p->>'category',
        (p->>'occurred_on')::date, (p->>'received_at')::timestamptz, 'apple_shortcuts', (p->>'confidence')::numeric, v_status, v_reasons,
        coalesce((p->>'possible_duplicate')::boolean, false), (p->>'idempotency_key') || ':in', v_fuzzy)
    returning id into v_in;
  end if;
  if v_status = 'validated' then
    perform public.mizan_post_to_ledger(v_id);
    if v_in is not null then perform public.mizan_post_to_ledger(v_in); end if;
  end if;
  return jsonb_build_object('duplicate', false, 'id', v_id, 'paired', v_in is not null);
end $$;
revoke all on function public.mizan_ingest_transaction(jsonb) from public, anon, authenticated;
grant execute on function public.mizan_ingest_transaction(jsonb) to service_role;

-- ---------- review queue: approving / rejecting one leg of a linked transfer handles both ----------
create function public.mizan__siblings(p_tx uuid) returns setof uuid language sql stable security definer set search_path = public as $$
  select o.id from public.transactions t join public.transactions o
    on o.user_id = t.user_id and o.fuzzy_key = t.fuzzy_key and o.id <> t.id and o.deleted_at is null
   where t.id = p_tx and t.fuzzy_key like 'transfer:%' and o.review_status = 'pending_review'
$$;
revoke all on function public.mizan__siblings(uuid) from public, anon, authenticated;

create or replace function public.mizan_approve_transaction(p_tx uuid) returns void language plpgsql security definer set search_path = public as $$
declare s uuid;
begin
  update public.transactions set review_status = 'validated'
   where id = p_tx and user_id = (select auth.uid()) and review_status = 'pending_review';
  if not found then raise exception 'not found or not pending' using errcode = '42501'; end if;
  perform public.mizan_post_to_ledger(p_tx);
  for s in select public.mizan__siblings(p_tx) loop
    update public.transactions set review_status = 'validated' where id = s;
    perform public.mizan_post_to_ledger(s);
  end loop;
end $$;

create or replace function public.mizan_reject_transaction(p_tx uuid) returns void language plpgsql security definer set search_path = public as $$
declare s uuid;
begin
  update public.transactions set review_status = 'rejected'
   where id = p_tx and user_id = (select auth.uid()) and review_status = 'pending_review';
  if not found then raise exception 'not found or not pending' using errcode = '42501'; end if;
  for s in select public.mizan__siblings(p_tx) loop update public.transactions set review_status = 'rejected' where id = s; end loop;
end $$;

create or replace function public.mizan_approve_transaction_with_category(p_tx uuid, p_category text, p_remember boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare v_user uuid := (select auth.uid()); t public.transactions; v_key text; v_cat text := btrim(coalesce(p_category, '')); s uuid;
begin
  if v_user is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if length(v_cat) not between 1 and 40 then raise exception 'invalid category' using errcode = '22023'; end if;
  select * into t from public.transactions where id = p_tx and user_id = v_user and review_status = 'pending_review' for update;
  if not found then raise exception 'not found or not pending' using errcode = '42501'; end if;
  update public.transactions set category = v_cat, review_status = 'validated' where id = p_tx;
  perform public.mizan_post_to_ledger(p_tx);
  for s in select public.mizan__siblings(p_tx) loop
    update public.transactions set category = v_cat, review_status = 'validated' where id = s;
    perform public.mizan_post_to_ledger(s);
  end loop;
  if p_remember and t.merchant is not null and t.type in ('expense', 'refund') then
    v_key := public.mizan_merchant_key(t.merchant);
    if v_key <> '' then
      insert into public.merchant_rules (user_id, merchant_key, merchant_name, category) values (v_user, v_key, left(t.merchant, 120), v_cat)
        on conflict (user_id, merchant_key) do update set category = excluded.category, merchant_name = excluded.merchant_name;
      update public.transactions set category = v_cat
       where user_id = v_user and review_status = 'pending_review' and id <> p_tx and type in ('expense', 'refund')
         and public.mizan_merchant_key(merchant) = v_key;
    end if;
  end if;
end $$;

-- ---------- account management (owner only) ----------
create function public.mizan_update_account(p_account uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_user uuid := (select auth.uid()); v_name text; v_card text; v_acct text; v_type text;
begin
  if v_user is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if not exists (select 1 from public.financial_accounts where id = p_account and user_id = v_user and not archived) then
    raise exception 'account not found' using errcode = '42501'; end if;
  v_name := case when p ? 'name' then btrim(p->>'name') end;
  if v_name is not null and length(v_name) not between 1 and 80 then raise exception 'invalid name' using errcode = '22023'; end if;
  v_type := p->>'type';
  if v_type is not null and v_type not in ('bank','debit_card','credit_card','cash','wallet','savings','investment','other') then
    raise exception 'invalid type' using errcode = '22023'; end if;
  v_card := nullif(btrim(coalesce(p->>'card_last4', '')), ''); v_acct := nullif(btrim(coalesce(p->>'account_last4', '')), '');
  if (v_card is not null and v_card !~ '^[0-9]{4}$') or (v_acct is not null and v_acct !~ '^[0-9]{4}$') then
    raise exception 'last 4 digits must be 4 numbers' using errcode = '22023'; end if;
  if exists (select 1 from public.financial_accounts where user_id = v_user and not archived and id <> p_account
             and ((p ? 'card_last4' and v_card is not null and (card_last4 = v_card or account_last4 = v_card))
               or (p ? 'account_last4' and v_acct is not null and (card_last4 = v_acct or account_last4 = v_acct)))) then
    raise exception 'these digits already belong to another account' using errcode = '23505'; end if;
  update public.financial_accounts set
      name = coalesce(v_name, name), account_type = coalesce(v_type, account_type),
      card_last4 = case when p ? 'card_last4' then v_card else card_last4 end,
      account_last4 = case when p ? 'account_last4' then v_acct else account_last4 end
   where id = p_account;
end $$;

-- Archive hides the account; its history and postings are kept.
create function public.mizan_archive_account(p_account uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.financial_accounts set archived = true where id = p_account and user_id = (select auth.uid()) and not archived;
  if not found then raise exception 'account not found' using errcode = '42501'; end if;
end $$;

-- Sets the account to the balance the owner sees at the bank by recording the difference as an adjustment.
-- Returns the adjustment id, or null when the balance already matches.
create function public.mizan_set_account_balance(p_account uuid, p_target_minor bigint, p_note text default null, p_client_id text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_user uuid := (select auth.uid()); a public.financial_accounts; v_cur bigint; v_diff bigint; v_id uuid; v_key text;
begin
  if v_user is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if p_target_minor is null then raise exception 'balance required' using errcode = '22023'; end if;
  select * into a from public.financial_accounts where id = p_account and user_id = v_user and not archived for update;   -- serialises adjustments
  if not found then raise exception 'account not found' using errcode = '42501'; end if;
  v_key := 'adjust:' || v_user || ':' || coalesce(p_client_id, gen_random_uuid()::text);
  select id into v_id from public.transactions where idempotency_key = v_key;
  if v_id is not null then return v_id; end if;
  v_cur := a.opening_balance_minor + coalesce((select sum(amount_minor) from public.ledger_postings where account_id = a.id), 0);
  v_diff := p_target_minor - v_cur;
  if v_diff = 0 then return null; end if;
  insert into public.transactions (user_id, account_id, type, amount_minor, currency, merchant, category, occurred_on, received_at,
      source, confidence, review_status, idempotency_key, fuzzy_key)
  values (v_user, a.id, case when v_diff > 0 then 'adjustment_in' else 'adjustment_out' end, abs(v_diff), a.currency,
      nullif(left(btrim(coalesce(p_note, '')), 80), ''), 'Balance adjustment', current_date, now(), 'manual', 1, 'validated', v_key, 'adjust')
  returning id into v_id;
  perform public.mizan_post_to_ledger(v_id);
  return v_id;
end $$;

-- Editing an adjustment is not allowed (delete it and set the balance again); deleting reverses it.
create or replace function public.mizan_edit_transaction_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if old.type in ('adjustment_in','adjustment_out') and (new.amount_minor <> old.amount_minor or new.type <> old.type or new.account_id <> old.account_id) then
    raise exception 'balance adjustments cannot be edited; delete it and set the balance again' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger transactions_adjustment_guard before update on public.transactions
  for each row execute function public.mizan_edit_transaction_guard();

revoke all on function public.mizan__siblings(uuid), public.mizan_update_account(uuid, jsonb), public.mizan_archive_account(uuid),
  public.mizan_set_account_balance(uuid, bigint, text, text) from public, anon, authenticated;
grant execute on function public.mizan_update_account(uuid, jsonb), public.mizan_archive_account(uuid),
  public.mizan_set_account_balance(uuid, bigint, text, text) to authenticated;
