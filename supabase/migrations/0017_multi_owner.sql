-- busspotburgas · Няколко собственика на кола (само админът ги добавя) + админът сменя титулярите
-- Спотърите: както досега – първият избрал е собственик, другите искат да са ортаци.
-- Админът: може да сложи/смени/махне всеки титуляр и да даде на една кола няколко собственика.

-- 1) Вместо уникалния индекс „един собственик“ – проверка, която пуска втори собственик само за админа
drop index if exists public.vehicle_holders_one_owner;

create or replace function public.holders_owner_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role <> 'owner' then return new; end if;
  -- Едновременни заявки за една и съща кола се нареждат една след друга
  perform pg_advisory_xact_lock(new.vehicle_id);
  if exists (
    select 1 from public.vehicle_holders
    where vehicle_id = new.vehicle_id and role = 'owner' and user_id <> new.user_id
  ) and not public.is_admin() then
    raise exception 'owner_taken' using errcode = '23505';  -- както преди: „заета“
  end if;
  return new;
end;
$$;
revoke execute on function public.holders_owner_guard() from public, anon, authenticated;
drop trigger if exists holders_owner_guard on public.vehicle_holders;
create trigger holders_owner_guard before insert or update of role on public.vehicle_holders
  for each row execute function public.holders_owner_guard();

-- 2) Собственик напуска: ако има и други собственици – нищо не става (няма гласуване)
create or replace function public.on_owner_left()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  partners int;
  only_partner uuid;
  fleet text;
  el bigint;
begin
  if old.role <> 'owner' then return old; end if;
  if exists (select 1 from public.vehicle_holders where vehicle_id = old.vehicle_id and role = 'owner') then
    return old;                                           -- остават други собственици
  end if;
  select count(*), min(user_id::text)::uuid into partners, only_partner
    from public.vehicle_holders where vehicle_id = old.vehicle_id and role = 'partner';
  if partners = 0 then return old; end if;               -- колата става свободна
  select fleet_number into fleet from public.vehicles where id = old.vehicle_id;
  if partners = 1 then                                    -- единственият ортак става собственик
    update public.vehicle_holders set role = 'owner' where vehicle_id = old.vehicle_id and user_id = only_partner;
    perform public.notify(only_partner, 'owner_elected', jsonb_build_object('fleet', fleet, 'winner',
      (select display_name from public.profiles where id = only_partner)));
    return old;
  end if;
  insert into public.owner_elections (vehicle_id) values (old.vehicle_id)
    on conflict do nothing returning id into el;
  if el is not null then
    perform public.notify(h.user_id, 'owner_vote', jsonb_build_object('fleet', fleet, 'election', el))
      from public.vehicle_holders h where h.vehicle_id = old.vehicle_id and h.role = 'partner';
  end if;
  return old;
end;
$$;
revoke execute on function public.on_owner_left() from public, anon, authenticated;

-- 3) Покана за ортак – известие до всички собственици
create or replace function public.request_partner(p_fleet_number text, p_message text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  v record;
  owner uuid;
  new_id bigint;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.profiles where id = uid and age_confirmed) then raise exception 'consent_required'; end if;
  select id, status, is_historic into v from public.vehicles where fleet_number = p_fleet_number;
  if not found or v.is_historic or v.status not in ('run', 'new', 'stop', 'service') then return 'inactive'; end if;
  if exists (select 1 from public.vehicle_holders where vehicle_id = v.id and user_id = uid) then return 'already'; end if;
  select user_id into owner from public.vehicle_holders where vehicle_id = v.id and role = 'owner' order by created_at limit 1;
  if owner is null then return 'free'; end if;
  if exists (select 1 from public.holder_invites where vehicle_id = v.id and requester_id = uid and status = 'pending') then return 'pending'; end if;
  insert into public.holder_invites (vehicle_id, requester_id, owner_id, message)
  values (v.id, uid, owner, nullif(left(trim(coalesce(p_message, '')), 300), ''))
  returning id into new_id;
  perform public.notify(h.user_id, 'invite_received', jsonb_build_object('invite', new_id, 'fleet', p_fleet_number,
    'from', (select display_name from public.profiles where id = uid)))
    from public.vehicle_holders h where h.vehicle_id = v.id and h.role = 'owner';
  return new_id::text;
end;
$$;

-- 4) Админът слага или сменя титуляр (собственик / ортак)
create or replace function public.admin_set_holder(p_fleet_number text, p_user uuid, p_role public.holder_role)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  select id, model_id into v from public.vehicles where fleet_number = p_fleet_number;
  if not found then return 'not_found'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then return 'no_user'; end if;
  insert into public.vehicle_holders (vehicle_id, user_id, role) values (v.id, p_user, p_role)
    on conflict (vehicle_id, user_id) do update set role = excluded.role;
  delete from public.model_no_holder where user_id = p_user and model_id = v.model_id;
  -- Чакащите покани на този човек за колата вече не трябват
  update public.holder_invites set status = 'accepted', answered_at = now()
    where vehicle_id = v.id and requester_id = p_user and status = 'pending';
  perform public.notify(p_user, 'holder_set', jsonb_build_object('fleet', p_fleet_number, 'role', p_role::text));
  return 'ok';
end;
$$;

-- 5) Админът маха титуляр (ако е последният собственик – важат обичайните правила за ортаците)
create or replace function public.admin_remove_holder(p_fleet_number text, p_user uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  vid bigint;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  select id into vid from public.vehicles where fleet_number = p_fleet_number;
  if vid is null then return 'not_found'; end if;
  delete from public.vehicle_holders where vehicle_id = vid and user_id = p_user;
  return 'ok';
end;
$$;

revoke all on function public.admin_set_holder(text, uuid, public.holder_role), public.admin_remove_holder(text, uuid) from public, anon;
grant execute on function public.admin_set_holder(text, uuid, public.holder_role), public.admin_remove_holder(text, uuid) to authenticated;
