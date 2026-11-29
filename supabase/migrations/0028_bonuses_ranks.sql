-- busspotburgas · Бонус точки от админа + още по-трудни рангове
-- Рангове: Новак 0 → Спотър 150 → Ветеран 600 → Експерт 2000 → Легенда 5000 (преди 100/400/1200/3000)

create or replace function public.rank_of(p_points int)
returns text language sql immutable set search_path = '' as $$
  select case when p_points >= 5000 then 'legend' when p_points >= 2000 then 'expert'
              when p_points >= 600 then 'veteran' when p_points >= 150 then 'spotter' else 'rookie' end;
$$;

-- Бонусите на снимката (видими за всички); колоната е добавена и в 0027
alter table public.photos add column if not exists bonuses text[] not null default '{}';

-- Колко точки е всеки бонус (същото като BONUSES в сайта)
create or replace function public.bonus_points(p_key text)
returns int language sql immutable set search_path = '' as $$
  select case p_key
    when 'golden' then 5 when 'weather' then 5 when 'several' then 5 when 'new_ad' then 5 when 'detail' then 5
    when 'rare_line' then 10 when 'quality' then 10 when 'event' then 10
    when 'last_days' then 15 else null end;
$$;

-- Админът слага бонусите на снимка; точките се дават само ако е одобрена (и се махат старите)
create or replace function public.admin_set_bonuses(p_photo uuid, p_keys text[])
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  p record;
  k text;
  keys text[] := '{}';
  total int := 0;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  select id, user_id, status into p from public.photos where id = p_photo;
  if not found then raise exception 'not_found'; end if;
  foreach k in array coalesce(p_keys, '{}') loop
    if public.bonus_points(k) is not null and not (k = any (keys)) then keys := keys || k; end if;
  end loop;
  update public.photos set bonuses = keys where id = p_photo;
  delete from public.points_ledger where ref = p_photo::text and reason like 'bonus_%';
  if p.status = 'approved' and p.user_id is not null then
    foreach k in array keys loop
      perform public.award(p.user_id, 'bonus_' || k, p_photo::text, public.bonus_points(k));
      total := total + public.bonus_points(k);
    end loop;
  end if;
  return total;
end;
$$;
revoke all on function public.admin_set_bonuses(uuid, text[]) from public, anon;
grant execute on function public.admin_set_bonuses(uuid, text[]) to authenticated;

-- Снимката вече не е одобрена (или е изтрита) → бонус точките се махат
create or replace function public.photos_bonus_cleanup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.points_ledger where ref = old.id::text and reason like 'bonus_%';
    return old;
  end if;
  if old.status = 'approved' and new.status <> 'approved' then
    delete from public.points_ledger where ref = new.id::text and reason like 'bonus_%';
  end if;
  return new;
end; $$;
revoke execute on function public.photos_bonus_cleanup() from public, anon, authenticated;
drop trigger if exists photos_bonus_cleanup on public.photos;
create trigger photos_bonus_cleanup after update of status or delete on public.photos
  for each row execute function public.photos_bonus_cleanup();

-- ── Серия 🔥: поредни седмици (пон–нед, българско време) с поне една одобрена снимка ──
create or replace function public.photo_streak(p_user uuid, p_week date)
returns int language plpgsql stable security definer set search_path = '' as $$
declare
  n int := 0;
  d date := p_week;
begin
  loop
    exit when not exists (
      select 1 from public.photos
      where user_id = p_user and status = 'approved'
        and date_trunc('week', created_at at time zone 'Europe/Sofia')::date = d);
    n := n + 1;
    d := d - 7;
  end loop;
  return n;
end; $$;
revoke all on function public.photo_streak(uuid, date) from public, anon, authenticated;

-- На всеки 4 седмици подред → +15 точки (веднъж за седмицата, в която е стигнато)
create or replace function public.photos_streak_points()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  wk date;
  n int;
begin
  if new.user_id is null or new.status <> 'approved' or (tg_op = 'UPDATE' and old.status = 'approved') then return new; end if;
  wk := date_trunc('week', new.created_at at time zone 'Europe/Sofia')::date;
  n := public.photo_streak(new.user_id, wk);
  if n >= 4 and n % 4 = 0 then
    perform public.award(new.user_id, 'streak', to_char(wk, 'IYYY-"W"IW'), 15);
  end if;
  return new;
end; $$;
revoke execute on function public.photos_streak_points() from public, anon, authenticated;
drop trigger if exists photos_streak_points on public.photos;
create trigger photos_streak_points after insert or update of status on public.photos
  for each row execute function public.photos_streak_points();
