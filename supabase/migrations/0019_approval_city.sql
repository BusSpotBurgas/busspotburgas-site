-- busspotburgas · Одобрение на профилите от админ, град и роля „От друг град“
-- • Нов профил: пише града си; титуляр може да избира чак след като админ го одобри.
-- • Ново право „holders“ (титуляри) в ролите; ролята „От друг град“ има всичко без него.
-- • Сегашните спотъри също чакат одобрение от админ (одобрени автоматично са само админите).

-- 1) Град и одобрение
alter table public.profiles add column if not exists city text;
alter table public.profiles drop constraint if exists profiles_city_check;
alter table public.profiles add constraint profiles_city_check check (city is null or char_length(city) between 2 and 40);
alter table public.profiles add column if not exists approved boolean not null default false;
alter table public.profiles add column if not exists approved_at timestamptz;
update public.profiles set approved = true, approved_at = coalesce(approved_at, now()) where role = 'admin' and not approved;
-- Спотърът сам може да пише града си, но НЕ и „одобрен“
grant update (city) on public.profiles to authenticated;

-- 2) Правото „Титуляри“ и ролята „От друг град“
alter table public.roles drop constraint if exists roles_perms_check;
alter table public.roles add constraint roles_perms_check
  check (perms <@ array['lines','rankings','signs','search','spotters','upload','comment','rate','holders']::text[]);
update public.roles set perms = array_append(perms, 'holders')
  where not ('holders' = any (perms)) and (is_default or 'upload' = any (perms));
insert into public.roles (name, perms, is_default)
values ('От друг град', array['lines','rankings','signs','search','spotters','upload','comment','rate'], false)
on conflict (name) do nothing;

-- 3) Град, различен от Бургас → ролята „От друг град“ (ако е с ролята по подразбиране); Бургас → обратно
create or replace function public.is_burgas(c text)
returns boolean language sql immutable set search_path = '' as $$
  select lower(trim(coalesce(c, ''))) in ('бургас', 'burgas', 'гр. бургас', 'гр.бургас', 'bourgas');
$$;

create or replace function public.profiles_city_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  def bigint := (select id from public.roles where is_default limit 1);
  other bigint := (select id from public.roles where name = 'От друг град');
begin
  if new.city is not distinct from old.city or new.city is null then return new; end if;
  if not public.is_burgas(new.city) and (new.role_id is null or new.role_id = def) then
    new.role_id := other;
  elsif public.is_burgas(new.city) and new.role_id = other then
    new.role_id := def;
  end if;
  return new;
end;
$$;
revoke execute on function public.profiles_city_role() from public, anon, authenticated;
drop trigger if exists profiles_city_role on public.profiles;
create trigger profiles_city_role before update of city on public.profiles
  for each row execute function public.profiles_city_role();

-- 4) Титуляр – само одобрен профил с право „holders“
create or replace function public.claim_vehicle(p_fleet_number text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  v record;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.profiles where id = uid and age_confirmed) then
    raise exception 'consent_required';
  end if;
  if not exists (select 1 from public.profiles where id = uid and approved) then return 'not_approved'; end if;
  if not public.has_perm('holders') then return 'no_perm'; end if;

  select id, model_id, status, is_historic into v
  from public.vehicles where fleet_number = p_fleet_number;
  if not found then return 'not_found'; end if;
  if v.is_historic or v.status not in ('run', 'new', 'stop', 'service') then return 'inactive'; end if;

  if exists (select 1 from public.vehicle_holders where vehicle_id = v.id and user_id = uid) then
    return 'already';
  end if;

  begin
    insert into public.vehicle_holders (vehicle_id, user_id, role) values (v.id, uid, 'owner');
  exception when unique_violation then
    return 'taken';
  end;

  delete from public.model_no_holder where user_id = uid and model_id = v.model_id;
  return 'owner';
end;
$$;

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
  if not exists (select 1 from public.profiles where id = uid and approved) then return 'not_approved'; end if;
  if not public.has_perm('holders') then return 'no_perm'; end if;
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

-- 5) Админът одобрява профил (или маха одобрението)
create or replace function public.admin_approve_user(p_user uuid, p_ok boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  update public.profiles set approved = p_ok, approved_at = case when p_ok then now() else null end where id = p_user;
  if not found then return 'not_found'; end if;
  if p_ok then perform public.notify(p_user, 'account_approved', '{}'::jsonb); end if;
  return 'ok';
end;
$$;
revoke all on function public.admin_approve_user(uuid, boolean) from public, anon;
grant execute on function public.admin_approve_user(uuid, boolean) to authenticated;
