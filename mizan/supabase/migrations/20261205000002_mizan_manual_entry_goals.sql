-- Phase 1: manual transactions, internal transfers (atomic, both legs), savings goals (virtual allocations only).

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null check (length(name) between 1 and 60),
  emoji text check (emoji is null or length(emoji) <= 8),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  target_minor bigint not null check (target_minor > 0),
  saved_minor bigint not null default 0 check (saved_minor >= 0),
  target_date date,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
create index savings_goals_user_idx on public.savings_goals (user_id);
alter table public.savings_goals enable row level security;
-- Goals are virtual allocations (no ledger impact), so owners may write them directly under RLS.
create policy goals_select on public.savings_goals for select to authenticated using (user_id = (select auth.uid()));
create policy goals_insert on public.savings_goals for insert to authenticated with check (user_id = (select auth.uid()));
create policy goals_update on public.savings_goals for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy goals_delete on public.savings_goals for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.savings_goals from anon, authenticated;
grant select, insert, update, delete on public.savings_goals to authenticated;
grant all on public.savings_goals to service_role;

-- Manual transaction. Currency always comes from the account (never trusted from the client).
create function public.mizan_add_manual_transaction(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_user uuid := (select auth.uid()); v_acc public.financial_accounts; v_id uuid; v_key text; v_amount bigint; v_type text;
begin
  if v_user is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  v_type := p->>'type'; v_amount := (p->>'amount_minor')::bigint;
  if v_type not in ('expense','income','refund','cash_withdrawal') then raise exception 'unsupported type' using errcode = '22023'; end if;
  if v_amount is null or v_amount <= 0 then raise exception 'amount must be positive' using errcode = '22023'; end if;
  select * into v_acc from public.financial_accounts where id = (p->>'account_id')::uuid and user_id = v_user and not archived;
  if not found then raise exception 'account not found' using errcode = '42501'; end if;
  v_key := 'manual:' || v_user || ':' || coalesce(p->>'client_id', gen_random_uuid()::text);
  insert into public.transactions (user_id, account_id, type, amount_minor, currency, merchant, category, occurred_on, received_at,
      source, confidence, review_status, idempotency_key, fuzzy_key)
  values (v_user, v_acc.id, v_type, v_amount, v_acc.currency, nullif(left(p->>'merchant', 80), ''), nullif(left(p->>'category', 60), ''),
      coalesce((p->>'occurred_on')::date, current_date), coalesce((p->>'occurred_at')::timestamptz, now()),
      'manual', 1, 'validated', v_key, 'manual')
  on conflict (idempotency_key) do nothing returning id into v_id;
  if v_id is null then select id into v_id from public.transactions where idempotency_key = v_key; return v_id; end if;
  perform public.mizan_post_to_ledger(v_id);
  return v_id;
end $$;

-- Internal transfer between two of the user's accounts (same currency). Two linked legs in ONE database transaction.
create function public.mizan_add_transfer(p_from uuid, p_to uuid, p_amount_minor bigint, p_client_id text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_user uuid := (select auth.uid()); a public.financial_accounts; b public.financial_accounts; v_group uuid := gen_random_uuid();
        v_out uuid; v_in uuid; v_key text := 'transfer:' || (select auth.uid()) || ':' || coalesce(p_client_id, gen_random_uuid()::text);
begin
  if v_user is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if p_amount_minor is null or p_amount_minor <= 0 then raise exception 'amount must be positive' using errcode = '22023'; end if;
  if p_from = p_to then raise exception 'accounts must differ' using errcode = '22023'; end if;
  select * into a from public.financial_accounts where id = p_from and user_id = v_user and not archived;
  select * into b from public.financial_accounts where id = p_to   and user_id = v_user and not archived;
  if a.id is null or b.id is null then raise exception 'account not found' using errcode = '42501'; end if;
  if a.currency <> b.currency then raise exception 'cross-currency transfers are not supported yet' using errcode = '22023'; end if;
  if exists (select 1 from public.transactions where idempotency_key = v_key || ':out') then
    return (select id from public.transactions where idempotency_key = v_key || ':out'); end if;
  insert into public.transactions (user_id, account_id, type, amount_minor, currency, merchant, category, received_at, occurred_on, source, confidence, review_status, idempotency_key, fuzzy_key)
  values (v_user, a.id, 'transfer_out', p_amount_minor, a.currency, b.name, 'Transfer', now(), current_date, 'manual', 1, 'validated', v_key || ':out', 'transfer:' || v_group) returning id into v_out;
  insert into public.transactions (user_id, account_id, type, amount_minor, currency, merchant, category, received_at, occurred_on, source, confidence, review_status, idempotency_key, fuzzy_key)
  values (v_user, b.id, 'transfer_in', p_amount_minor, b.currency, a.name, 'Transfer', now(), current_date, 'manual', 1, 'validated', v_key || ':in', 'transfer:' || v_group) returning id into v_in;
  perform public.mizan_post_to_ledger(v_out); perform public.mizan_post_to_ledger(v_in);
  return v_out;
end $$;

revoke all on function public.mizan_add_manual_transaction(jsonb), public.mizan_add_transfer(uuid,uuid,bigint,text) from public, anon, authenticated;
grant execute on function public.mizan_add_manual_transaction(jsonb), public.mizan_add_transfer(uuid,uuid,bigint,text) to authenticated;
