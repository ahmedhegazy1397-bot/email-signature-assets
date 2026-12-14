-- Currency guard: a transaction may only post to an account of the SAME currency.
-- (A foreign-currency SMS, e.g. EGP on a SAR card, must never be added to the SAR balance
--  as if it were SAR. The SMS does not contain the converted amount.)
create or replace function public.mizan_post_to_ledger(p_tx uuid) returns void language plpgsql security definer set search_path = public as $$
declare t public.transactions; v_sign int; v_kind text; v_acc_cur char(3);
begin
  select * into t from public.transactions where id = p_tx for update;
  if not found then raise exception 'transaction not found'; end if;
  if t.review_status <> 'validated' then raise exception 'only validated transactions post to the ledger'; end if;
  if exists (select 1 from public.ledger_postings where transaction_id = p_tx) then return; end if;  -- idempotent
  select currency into v_acc_cur from public.financial_accounts where id = t.account_id;
  if v_acc_cur is distinct from t.currency then
    raise exception 'currency mismatch: transaction % vs account %', t.currency, v_acc_cur using errcode = '22023';
  end if;
  v_sign := case when t.type in ('income','refund','transfer_in') then 1 else -1 end;
  v_kind := case when t.type in ('income','refund') then 'income' when t.type = 'expense' then 'expense' else 'transfer_clearing' end;
  insert into public.ledger_postings (transaction_id, user_id, account_id, counter_kind, amount_minor, currency)
  values (t.id, t.user_id, t.account_id, null, v_sign * t.amount_minor, t.currency),
         (t.id, t.user_id, null, v_kind, -v_sign * t.amount_minor, t.currency);
end $$;
revoke all on function public.mizan_post_to_ledger(uuid) from public, anon, authenticated;

-- Ingest: a currency mismatch is stored for review (never auto-posted).
create or replace function public.mizan_ingest_transaction(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_existing uuid; v_user uuid := (p->>'user_id')::uuid; v_status text := p->>'status';
        v_reasons text[]; v_acc_cur char(3);
begin
  if not exists (select 1 from public.import_devices where id = (p->>'device_id')::uuid and user_id = v_user and revoked_at is null) then
    raise exception 'device not authorised' using errcode = '42501'; end if;
  select currency into v_acc_cur from public.financial_accounts where id = (p->>'account_id')::uuid and user_id = v_user;
  if not found then raise exception 'account not owned by user' using errcode = '42501'; end if;

  v_reasons := coalesce(array(select jsonb_array_elements_text(p->'review_reasons')), '{}');
  if v_acc_cur is distinct from (p->>'currency') then
    v_status := 'pending_review';
    v_reasons := array_append(v_reasons, 'currency_mismatch');
  end if;

  insert into public.transactions (user_id, account_id, device_id, type, amount_minor, currency, merchant, category, card_last4,
      occurred_on, received_at, source, confidence, review_status, review_reasons, possible_duplicate, idempotency_key, fuzzy_key)
  values (v_user, (p->>'account_id')::uuid, (p->>'device_id')::uuid, p->>'type', (p->>'amount_minor')::bigint, p->>'currency',
      p->>'merchant', p->>'category', p->>'card_last4', (p->>'occurred_on')::date, (p->>'received_at')::timestamptz,
      'apple_shortcuts', (p->>'confidence')::numeric, v_status, v_reasons,
      coalesce((p->>'possible_duplicate')::boolean, false), p->>'idempotency_key', p->>'fuzzy_key')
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
