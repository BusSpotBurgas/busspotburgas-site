-- busspotburgas · 🔒 „Затвори сайта“: нов вид съобщение closed. Докато тече, влизат само админите.
-- Дните, в които сайтът е бил затворен, не прекъсват поредните дни. Безопасно е да се пусне повече от веднъж.

alter table public.site_notices drop constraint if exists site_notices_kind_check;
alter table public.site_notices add constraint site_notices_kind_check check (kind in ('maintenance', 'info', 'popup', 'closed'));

-- Бил ли е затворен сайтът този ден (поне 30 минути, по българско време)?
create or replace function public.site_closed_on(p_day date)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.site_notices n
     where n.kind = 'closed'
       and least(n.ends_at, now(), (p_day + 1)::timestamp at time zone 'Europe/Sofia')
         - greatest(n.starts_at, p_day::timestamp at time zone 'Europe/Sofia') >= interval '30 minutes');
$$;
revoke all on function public.site_closed_on(date) from public, anon, authenticated;

-- Като в 0040, но затворен ден се прескача: не се брои и не прекъсва
create or replace function public.login_streak(p_user uuid)
returns int language plpgsql stable security definer set search_path = '' as $$
declare
  d date := (now() at time zone 'Europe/Sofia')::date;
  n int := 0;
begin
  loop
    if exists (select 1 from public.points_ledger where user_id = p_user and reason = 'daily' and ref = to_char(d, 'YYYY-MM-DD')) then
      n := n + 1;
    elsif not public.site_closed_on(d) then
      exit;
    end if;
    d := d - 1;
    exit when n >= 400;
  end loop;
  return n;
end; $$;
revoke all on function public.login_streak(uuid) from public, anon;
grant execute on function public.login_streak(uuid) to authenticated;

-- Като в 0040, но докато сайтът е затворен, само админите са „на линия“ и взимат точка за деня
create or replace function public.touch_seen()
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  today text := to_char((now() at time zone 'Europe/Sofia')::date, 'YYYY-MM-DD');
  streak int;
begin
  if uid is null then return; end if;
  if exists (select 1 from public.site_notices where kind = 'closed' and starts_at <= now() and ends_at > now())
     and not exists (select 1 from public.profiles where id = uid and role = 'admin') then return; end if;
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
notify pgrst, 'reload schema';
