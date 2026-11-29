-- busspotburgas · Гласуването за собственик се затваря само, щом колата вече има собственик
-- (напр. админът е сложил някого, или ортак е станал собственик по друг начин).

create or replace function public.close_election_on_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'owner' then
    update public.owner_elections
      set status = 'decided', decided_at = now(), winner_id = new.user_id
      where vehicle_id = new.vehicle_id and status in ('open', 'admin');
  end if;
  return new;
end;
$$;
revoke execute on function public.close_election_on_owner() from public, anon, authenticated;
drop trigger if exists close_election_on_owner on public.vehicle_holders;
create trigger close_election_on_owner after insert or update of role on public.vehicle_holders
  for each row execute function public.close_election_on_owner();

-- Сегашните отворени гласувания за коли, които вече имат собственик → затворени
update public.owner_elections e
  set status = 'decided', decided_at = now(),
      winner_id = (select h.user_id from public.vehicle_holders h where h.vehicle_id = e.vehicle_id and h.role = 'owner' order by h.created_at desc limit 1)
  where e.status in ('open', 'admin')
    and exists (select 1 from public.vehicle_holders h where h.vehicle_id = e.vehicle_id and h.role = 'owner');
