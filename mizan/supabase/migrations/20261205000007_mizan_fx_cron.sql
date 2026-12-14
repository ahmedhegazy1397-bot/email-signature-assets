-- Nightly FX job, entirely inside the database (no secrets, no extra service). Free tier: pg_cron + pg_net.
-- Source: open.er-api.com (free, keyless; attribution shown in the app).
create extension if not exists pg_cron;
create extension if not exists pg_net;

create table public.fx_sync_log (
  id bigserial primary key,
  request_id bigint not null,
  requested_at timestamptz not null default now(),
  collected_at timestamptz,
  status text
);
alter table public.fx_sync_log enable row level security;
revoke all on public.fx_sync_log from anon, authenticated;

create function public.mizan_fx_request() returns void language plpgsql security definer set search_path = public, extensions as $$
declare rid bigint;
begin
  select net.http_get(url := 'https://open.er-api.com/v6/latest/USD', timeout_milliseconds := 15000) into rid;
  insert into public.fx_sync_log (request_id) values (rid);
end $$;

create function public.mizan_fx_collect() returns int language plpgsql security definer set search_path = public, extensions as $$
declare r record; resp record; n int := 0;
begin
  for r in select * from public.fx_sync_log where collected_at is null and requested_at > now() - interval '1 day' order by id loop
    select * into resp from net._http_response where id = r.request_id;
    if not found then continue; end if;
    begin
      if resp.status_code = 200 then
        n := n + public.mizan_store_fx_rates(resp.content::jsonb);
        update public.fx_sync_log set collected_at = now(), status = 'ok' where id = r.id;
      else
        update public.fx_sync_log set collected_at = now(), status = 'http ' || coalesce(resp.status_code::text, 'null') where id = r.id;
      end if;
    exception when others then
      update public.fx_sync_log set collected_at = now(), status = left('error: ' || sqlerrm, 200) where id = r.id;
    end;
  end loop;
  delete from public.fx_sync_log where requested_at < now() - interval '30 days';
  return n;
end $$;
revoke all on function public.mizan_fx_request(), public.mizan_fx_collect() from public, anon, authenticated;

-- 21:05 UTC = 00:05 Riyadh; collect shortly after, and again later as a retry.
select cron.schedule('mizan-fx-request', '5 21 * * *', $$select public.mizan_fx_request()$$);
select cron.schedule('mizan-fx-collect', '8,30 21 * * *', $$select public.mizan_fx_collect()$$);
