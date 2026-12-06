-- busspotburgas · Поправка: повредено поле „бонуси“ в снимки, които авторът е допълнил след одобрение.
-- Причина: в photos_guard имаше `new := old;`. При колона, добавена току-що с ALTER TABLE (bonuses),
-- това копиране в PostgreSQL дава повредена стойност → цялата заявка за снимките гърми
-- („array size exceeds the maximum allowed“) и „Моите снимки“ / страницата на автобуса са празни.
-- Сега старите стойности се връщат поле по поле, без копиране на целия ред.

-- 1) Двете повредени снимки (нямат бонус точки, така че празен списък е вярното)
update public.photos set bonuses = '{}'
where id in ('2dc759e1-b34d-4eeb-98f9-c86cc175d990', 'f6d36c3f-2266-49e4-b5ab-e01e90959e0a');

-- 2) Пазачът – същото поведение като в 0027, но без `new := old`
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
