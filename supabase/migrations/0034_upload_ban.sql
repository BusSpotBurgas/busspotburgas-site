-- busspotburgas · Временно спиране на качването на снимки за спотър (от админ).
-- upload_banned_until: до кога е спрян (null = не е спрян; 'infinity' = до второ нареждане).
-- Проверката е в базата (photos_guard), така че не може да се заобиколи през сайта.

alter table public.profiles add column if not exists upload_banned_until timestamptz;

-- Само админ може да спира/пуска; админ не може да бъде спрян
create or replace function public.admin_set_upload_ban(p_user uuid, p_until timestamptz)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if exists (select 1 from public.profiles where id = p_user and role = 'admin') then return 'is_admin'; end if;
  update public.profiles set upload_banned_until = p_until where id = p_user;
  if not found then return 'not_found'; end if;
  return 'ok';
end;
$$;
revoke all on function public.admin_set_upload_ban(uuid, timestamptz) from public, anon;
grant execute on function public.admin_set_upload_ban(uuid, timestamptz) to authenticated;

-- Пазачът на снимките – същият като в 0031, плюс проверката за спиране при качване
create or replace function public.photos_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  admin boolean := public.is_admin();
begin
  if auth.uid() is null then
    new.updated_at := now();
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.user_id is distinct from auth.uid() and not admin then
      raise exception 'not_owner';
    end if;
    if not exists (select 1 from auth.users where id = auth.uid() and email_confirmed_at is not null) then
      raise exception 'email_not_confirmed';
    end if;
    -- временно спрян от админ (миграция 0034)
    if not admin and exists (select 1 from public.profiles where id = auth.uid() and upload_banned_until > now()) then
      raise exception 'upload_banned';
    end if;
    new.status := case when admin then 'approved'::public.photo_status else 'pending' end;
    new.reviewed_at := case when admin then now() end;
    new.reviewed_by := case when admin then auth.uid() end;
    new.is_night := false; new.is_rain := false;
    new.reject_reason := null; new.reject_note := null; new.edited_by_admin := false;
    new.bonuses := '{}'; -- бонусите ги дава само админът
    select coalesce(display_name, 'спотър') into new.author_name from public.profiles where id = new.user_id;
    return new;
  end if;

  new.updated_at := now();
  if admin then
    return new;
  end if;
  if old.user_id is distinct from auth.uid() then
    raise exception 'not_allowed';
  end if;

  -- общо и за двата случая: това авторът никога не сменя
  new.id := old.id; new.user_id := old.user_id; new.author_name := old.author_name;
  new.width := old.width; new.height := old.height; new.dhash := old.dhash;
  new.is_night := old.is_night; new.is_rain := old.is_rain;
  new.edited_by_admin := old.edited_by_admin; new.created_at := old.created_at;
  new.bonuses := old.bonuses;

  if old.status = 'approved' then
    -- одобрена: сменят се само място, реклама, описание, дата, още автобуси и точка на картата
    new.vehicle_id := old.vehicle_id; new.kind := old.kind; new.line := old.line;
    new.rights_shared := old.rights_shared; new.status := old.status;
    new.reviewed_at := old.reviewed_at; new.reviewed_by := old.reviewed_by;
    new.reject_reason := old.reject_reason; new.reject_note := old.reject_note;
    new.also_fleet := coalesce(new.also_fleet, '{}');
    return new;
  end if;

  new.reviewed_at := null; new.reviewed_by := null;
  new.reject_reason := null; new.reject_note := null;
  new.status := 'pending';
  return new;
end;
$$;
revoke execute on function public.photos_guard() from public, anon, authenticated;
