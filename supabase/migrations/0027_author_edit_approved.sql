-- busspotburgas · Авторът допълва вече одобрената си снимка (идея на Goten4o)
-- Без ново одобрение може да сменя само: място, точка на картата, дата, реклама, описание, още автобуси.
-- Номер, линия, вид, статус и всичко останало остават както са (тях ги сменя само админът).
-- Чакащите/отказаните – както досега: всяка поправка ги връща за одобрение.

alter table public.photos add column if not exists bonuses text[] not null default '{}';

create or replace function public.photos_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  admin boolean := public.is_admin();
  s_place text; s_ad text; s_desc text; s_shot date; s_also text[]; s_lat double precision; s_lon double precision;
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

  if old.status = 'approved' then
    -- само безопасните полета; всичко друго – старото
    s_place := new.place; s_ad := new.ad; s_desc := new.description; s_shot := new.shot_on;
    s_also := new.also_fleet; s_lat := new.lat; s_lon := new.lon;
    new := old;
    new.place := s_place; new.ad := s_ad; new.description := s_desc; new.shot_on := s_shot;
    new.also_fleet := coalesce(s_also, '{}'); new.lat := s_lat; new.lon := s_lon;
    new.updated_at := now();
    return new;
  end if;

  new.id := old.id; new.user_id := old.user_id; new.author_name := old.author_name;
  new.width := old.width; new.height := old.height; new.dhash := old.dhash;
  new.is_night := old.is_night; new.is_rain := old.is_rain;
  new.edited_by_admin := old.edited_by_admin; new.created_at := old.created_at;
  new.bonuses := old.bonuses;
  new.reviewed_at := null; new.reviewed_by := null;
  new.reject_reason := null; new.reject_note := null;
  new.status := 'pending';
  return new;
end;
$$;
revoke execute on function public.photos_guard() from public, anon, authenticated;
