-- busspotburgas · Предизвикателства: поправки
-- 1) Точките се дават и ако модераторът одобри снимката по-късно (до 30 дни след края),
--    стига снимката да е качена в периода. Преди: само до 1 ден след края.
-- 2) „Чакат одобрение“: спотърът вижда колко коли още са при модератора.
-- 3) check_challenge_all(): при създаване/промяна на предизвикателство се дават точките
--    и на тези, които вече са го изпълнили (преди – чак при следваща одобрена снимка).

-- Моят напредък: одобрени + чакащи (само коли, които още не са преброени като одобрени)
drop function if exists public.my_challenges();
create function public.my_challenges()
returns table (challenge_id bigint, done int, pending int)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id,
         public.challenge_done((select auth.uid()), c),
         (select count(distinct p.vehicle_id)::int
            from public.photos p
            join public.vehicles v on v.id = p.vehicle_id
           where p.user_id = (select auth.uid())
             and p.status = 'pending'
             and (p.created_at at time zone 'Europe/Sofia')::date between c.starts_on and c.ends_on
             and not exists (select 1 from public.photos a
                              where a.user_id = p.user_id and a.vehicle_id = p.vehicle_id and a.status = 'approved'
                                and (a.created_at at time zone 'Europe/Sofia')::date between c.starts_on and c.ends_on)
             and case c.kind
                   when 'vehicles' then true
                   when 'model'    then v.model_id = c.param
                   when 'line'     then upper(replace(p.line, ' ', '')) = upper(replace(coalesce(c.param, ''), ' ', ''))
                   when 'kind'     then p.kind::text = c.param
                   when 'night'    then false  -- нощна става чак при одобрение (модераторът я отбелязва)
                   else false
                 end)
  from public.challenges c
  where (select auth.uid()) is not null
    and c.ends_on >= (now() at time zone 'Europe/Sofia')::date - 30;
$$;
revoke all on function public.my_challenges() from public, anon;
grant execute on function public.my_challenges() to authenticated;

-- Проверка при всяка одобрена снимка: предизвикателства, започнали до днес и приключили до 30 дни назад
create or replace function public.check_challenges(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.challenges;
begin
  if p_user is null then return; end if;
  for c in
    select * from public.challenges
    where starts_on <= (now() at time zone 'Europe/Sofia')::date
      and ends_on + 30 >= (now() at time zone 'Europe/Sofia')::date
  loop
    if public.challenge_done(p_user, c) >= c.target then
      perform public.award(p_user, 'challenge', c.id::text, c.points);  -- веднъж (unique)
    end if;
  end loop;
end;
$$;
revoke all on function public.check_challenges(uuid) from public, anon, authenticated;

-- Админ: провери всички спотъри за едно предизвикателство (след създаване/промяна)
create or replace function public.check_challenge_all(p_id bigint)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.challenges;
  u uuid;
  n int := 0;
begin
  if not (select public.is_admin()) then raise exception 'not admin'; end if;
  select * into c from public.challenges where id = p_id;
  if not found then return 0; end if;
  for u in
    select distinct p.user_id from public.photos p
    where p.status = 'approved' and p.user_id is not null
      and (p.created_at at time zone 'Europe/Sofia')::date between c.starts_on and c.ends_on
  loop
    if public.challenge_done(u, c) >= c.target then
      perform public.award(u, 'challenge', c.id::text, c.points);
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;
revoke all on function public.check_challenge_all(bigint) from public, anon;
grant execute on function public.check_challenge_all(bigint) to authenticated;
