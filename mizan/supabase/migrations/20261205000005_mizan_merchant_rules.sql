-- Merchant rules: when the owner approves a transaction and picks a category, remember
-- merchant -> category so the next messages from that merchant are categorised (and
-- auto-validated) without review. Rules are per user; writes only via the RPC below.
create function public.mizan_merchant_key(m text) returns text language sql immutable set search_path = '' as $$
  select left(lower(btrim(regexp_replace(coalesce(m, ''), '\s+', ' ', 'g'))), 80)
$$;

create table public.merchant_rules (
  user_id uuid not null,
  merchant_key text not null check (length(merchant_key) between 1 and 80),
  merchant_name text not null check (length(merchant_name) <= 120),
  category text not null check (length(category) between 1 and 40),
  created_at timestamptz not null default now(),
  primary key (user_id, merchant_key)
);
alter table public.merchant_rules enable row level security;
create policy rules_select on public.merchant_rules for select to authenticated using (user_id = (select auth.uid()));
create policy rules_delete on public.merchant_rules for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.merchant_rules from anon, authenticated;
grant select, delete on public.merchant_rules to authenticated;
grant all on public.merchant_rules to service_role;

create function public.mizan_approve_transaction_with_category(p_tx uuid, p_category text, p_remember boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare v_user uuid := (select auth.uid()); t public.transactions; v_key text; v_cat text := btrim(coalesce(p_category, ''));
begin
  if v_user is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if length(v_cat) not between 1 and 40 then raise exception 'invalid category' using errcode = '22023'; end if;
  select * into t from public.transactions where id = p_tx and user_id = v_user and review_status = 'pending_review' for update;
  if not found then raise exception 'not found or not pending' using errcode = '42501'; end if;
  update public.transactions set category = v_cat, review_status = 'validated' where id = p_tx;
  perform public.mizan_post_to_ledger(p_tx);               -- raises (and rolls everything back) on currency mismatch
  if p_remember and t.merchant is not null then
    v_key := public.mizan_merchant_key(t.merchant);
    if v_key <> '' then
      insert into public.merchant_rules (user_id, merchant_key, merchant_name, category) values (v_user, v_key, left(t.merchant, 120), v_cat)
        on conflict (user_id, merchant_key) do update set category = excluded.category, merchant_name = excluded.merchant_name;
      -- same merchant already waiting in the queue: pre-fill its category (still needs the owner's approval)
      update public.transactions set category = v_cat
       where user_id = v_user and review_status = 'pending_review' and id <> p_tx and type in ('expense', 'refund')
         and public.mizan_merchant_key(merchant) = v_key;
    end if;
  end if;
end $$;

create function public.mizan_find_merchant_rule(p_user uuid, p_merchant text) returns text
language sql stable security definer set search_path = public as $$
  select category from public.merchant_rules where user_id = p_user and merchant_key = public.mizan_merchant_key(p_merchant)
$$;

revoke all on function public.mizan_merchant_key(text), public.mizan_approve_transaction_with_category(uuid, text, boolean),
  public.mizan_find_merchant_rule(uuid, text) from public, anon, authenticated;
grant execute on function public.mizan_approve_transaction_with_category(uuid, text, boolean) to authenticated;
grant execute on function public.mizan_find_merchant_rule(uuid, text) to service_role;
grant execute on function public.mizan_merchant_key(text) to authenticated, service_role;
