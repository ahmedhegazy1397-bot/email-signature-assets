-- MIZAN is a single-owner personal system: refuse any second auth user,
-- regardless of dashboard signup settings.
create or replace function public.mizan_single_owner_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from auth.users) then
    raise exception 'MIZAN is single-owner: additional users are not allowed';
  end if;
  return new;
end $$;
revoke all on function public.mizan_single_owner_guard() from public, anon, authenticated;
drop trigger if exists mizan_single_owner on auth.users;
create trigger mizan_single_owner before insert on auth.users
  for each row execute function public.mizan_single_owner_guard();
