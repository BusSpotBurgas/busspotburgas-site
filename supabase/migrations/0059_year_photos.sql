-- busspotburgas · 🎆 Първа снимка на годината и последна снимка на старата година (значки завинаги)
-- 1) Първа: снимана след полунощ на 1 януари и КАЧЕНА най-рано. Гледа се кога е качена, а не кой админ кога я е одобрил:
--    ако по-рано качена снимка още чака, значката изчаква решението за нея.
-- 2) Последна: снимана най-късно в старата година (по часа в самата снимка), качена до 3 януари включително. Решава се от 4 януари.
-- Вика се на всеки 15 минути до 10 януари (netlify/functions/news.mts). Всяка значка се дава само веднъж.
-- Безопасно е да се пусне повече от веднъж.

create or replace function public.decide_year_photos(p_now timestamptz default now())
returns text language plpgsql security definer set search_path = '' as $$
declare
  d date := (p_now at time zone 'Europe/Sofia')::date;
  y int := extract(year from d);
  mid timestamptz := make_timestamptz(y, 1, 1, 0, 0, 0, 'Europe/Sofia');
  w record;
  res text := '';
begin
  if not (public.is_admin() or coalesce((select auth.role()), '') = 'service_role') then raise exception 'not_allowed'; end if;
  if d > make_date(y, 1, 10) then return 'not_now'; end if;

  if not exists (select 1 from public.user_badges where badge = 'first_photo' and ref = y::text) then
    select p.user_id, p.status into w
      from public.photos p left join public.photo_private x on x.photo_id = p.id
     where p.user_id is not null and p.status in ('approved', 'pending') and p.created_at >= mid and p.created_at <= p_now
       and ((x.taken_at >= mid and x.taken_at <= p.created_at + interval '10 minutes') or (x.taken_at is null and p.shot_on >= make_date(y, 1, 1)))
     order by p.created_at, p.id limit 1;
    if found and w.status = 'approved' then
      perform public.give_badge(w.user_id, 'first_photo', y::text);
      res := res || 'first ';
    end if;
  end if;

  if d >= make_date(y, 1, 4) and not exists (select 1 from public.user_badges where badge = 'last_photo' and ref = (y - 1)::text) then
    select p.user_id, p.status into w
      from public.photos p join public.photo_private x on x.photo_id = p.id
     where p.user_id is not null and p.status in ('approved', 'pending') and x.taken_at < mid and x.taken_at >= mid - interval '7 days'
       and p.created_at < make_timestamptz(y, 1, 4, 0, 0, 0, 'Europe/Sofia')
     order by x.taken_at desc, p.created_at, p.id limit 1;
    if found and w.status = 'approved' then
      perform public.give_badge(w.user_id, 'last_photo', (y - 1)::text);
      res := res || 'last ';
    end if;
  end if;
  return coalesce(nullif(btrim(res), ''), 'nothing');
end; $$;
revoke all on function public.decide_year_photos(timestamptz) from public, anon;
grant execute on function public.decide_year_photos(timestamptz) to authenticated, service_role;
