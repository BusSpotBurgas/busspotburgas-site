-- busspotburgas · 🌟 Специален кадър, дневен бонус за влизане, дата на последната снимка на колата

-- ── 1. 🌟 Специален кадър: нов бонус (+25 т.), който админът слага като другите бонуси ──
create or replace function public.bonus_points(p_key text)
returns int language sql immutable set search_path = '' as $$
  select case p_key
    when 'golden' then 5 when 'weather' then 5 when 'several' then 5 when 'new_ad' then 5 when 'detail' then 5
    when 'rare_line' then 10 when 'quality' then 10 when 'event' then 10
    when 'last_days' then 15 when 'special' then 25 else null end;
$$;
create index if not exists photos_special_idx on public.photos (created_at desc) where 'special' = any (bonuses);

-- ── 2. Дата на последната одобрена снимка на всяка кола (за „Не е снимана от N дни“) ──
create or replace view public.vehicle_photo_stats
with (security_invoker = true) as
select v.id as vehicle_id, v.fleet_number,
       count(p.id) filter (where p.status = 'approved') as photo_count,
       (array_agg(p.id order by p.created_at desc) filter (where p.status = 'approved'))[1] as cover_photo_id,
       max(coalesce(p.shot_on::timestamptz, p.created_at)) filter (where p.status = 'approved') as last_photo_at
from public.vehicles v
left join public.photos p on p.vehicle_id = v.id
group by v.id, v.fleet_number;
grant select on public.vehicle_photo_stats to anon, authenticated;

-- ── 3. Дневен бонус: +1 т. за всеки ден, в който влезеш; на всеки 7 поредни дни още +10 ──
create or replace function public.login_streak(p_user uuid)
returns int language plpgsql stable security definer set search_path = '' as $$
declare
  d date := (now() at time zone 'Europe/Sofia')::date;
  n int := 0;
begin
  loop
    exit when not exists (select 1 from public.points_ledger where user_id = p_user and reason = 'daily' and ref = to_char(d, 'YYYY-MM-DD'));
    n := n + 1;
    d := d - 1;
    exit when n >= 400;
  end loop;
  return n;
end; $$;
revoke all on function public.login_streak(uuid) from public, anon;
grant execute on function public.login_streak(uuid) to authenticated;

-- touch_seen() вече се вика автоматично, докато спотърът е в сайта → там даваме и дневния бонус
create or replace function public.touch_seen()
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  today text := to_char((now() at time zone 'Europe/Sofia')::date, 'YYYY-MM-DD');
  streak int;
begin
  if uid is null then return; end if;
  update public.profiles set last_seen_at = now()
    where id = uid and (last_seen_at is null or last_seen_at < now() - interval '2 minutes');
  -- само одобрени профили (за да не се трупат точки от празни акаунти)
  if not exists (select 1 from public.profiles where id = uid and (approved or role = 'admin')) then return; end if;
  if exists (select 1 from public.points_ledger where user_id = uid and reason = 'daily' and ref = today) then return; end if;
  perform public.award(uid, 'daily', today, 1);
  streak := public.login_streak(uid);
  if streak > 0 and streak % 7 = 0 then
    perform public.award(uid, 'daily_week', today, 10);
    perform public.notify(uid, 'daily_week', jsonb_build_object('count', streak));
  end if;
end; $$;
revoke execute on function public.touch_seen() from public, anon;
grant execute on function public.touch_seen() to authenticated;
