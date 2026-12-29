-- busspotburgas · 🎞 Бонус „Стара снимка“ (+15), титли за старите спотъри в магазина и две заслужени титли.
-- Безопасно е да се пусне повече от веднъж. (изисква 0040 и 0041)

create or replace function public.bonus_points(p_key text)
returns int language sql immutable set search_path = '' as $$
  select case p_key
    when 'golden' then 5 when 'weather' then 5 when 'several' then 5 when 'new_ad' then 5 when 'detail' then 5
    when 'rare_line' then 10 when 'quality' then 10 when 'event' then 10
    when 'last_days' then 15 when 'archive' then 15 when 'special' then 25 else null end;
$$;

insert into public.shop_items (id, kind, name_bg, name_en, price, rarity, sort) values
  ('tt_ticket',  'title', '🎟 Помня хартиения билет',     '🎟 I remember paper tickets',     200,  'common',    41),
  ('tt_oldnet',  'title', '🗺 Помня старите линии',       '🗺 I remember the old lines',     300,  'rare',      42),
  ('tt_ikarus',  'title', '🚍 От времето на Икарусите',   '🚍 From the Ikarus days',         450,  'epic',      51),
  ('tt_veteran', 'title', '🕰 Ветеран на спирката',       '🕰 Bus stop veteran',             600,  'epic',      52),
  ('tt_annals',  'title', '📜 Летописец на Бургас',       '📜 Chronicler of Burgas',         1000, 'legendary', 59)
on conflict (id) do nothing;

-- Същата като в 0041, с два нови реда: старите снимки брои само админската отметка, не датата, която човек сам пише.
create or replace function public.earned_titles(p_user uuid)
returns table (id text, progress int, goal int)
language plpgsql stable security definer set search_path = '' as $$
declare
  night int; trolley int; total int; firsts int; inside int; streak int; owners int; specials int; challs int;
  lines_done int; lines_all int; models_done int; models_all int; olds int; oldnet int;
begin
  select count(*) filter (where p.is_night),
         count(*) filter (where m.silhouette = 'trolley'),
         count(*),
         count(*) filter (where p.kind = 'interior'),
         count(*) filter (where 'special' = any (p.bonuses)),
         count(distinct upper(replace(p.line, ' ', ''))) filter (where upper(replace(p.line, ' ', '')) in (select upper(replace(tl.id, ' ', '')) from public.transit_lines tl)),
         count(distinct v.model_id),
         count(*) filter (where 'archive' = any (p.bonuses)),
         count(*) filter (where 'archive' = any (p.bonuses) and p.shot_on < date '2016-11-25')
    into night, trolley, total, inside, specials, lines_done, models_done, olds, oldnet
    from public.photos p
    join public.vehicles v on v.id = p.vehicle_id
    join public.models m on m.id = v.model_id
   where p.user_id = p_user and p.status = 'approved';
  select count(*) into firsts from public.points_ledger where user_id = p_user and reason = 'first_photo';
  select count(*) into challs from public.points_ledger where user_id = p_user and reason = 'challenge';
  select count(*) into owners from public.vehicle_holders where user_id = p_user and role = 'owner';
  select count(*) into lines_all from public.transit_lines tl;
  select count(distinct vv.model_id) into models_all from public.vehicles vv where not vv.is_historic and vv.status <> 'scrapped';
  streak := public.login_streak(p_user);
  return query values
    ('et_night',    least(night, 10),    10),
    ('et_trolley',  least(trolley, 10),  10),
    ('et_100',      least(total, 100),   100),
    ('et_first',    least(firsts, 10),   10),
    ('et_inside',   least(inside, 20),   20),
    ('et_special',  least(specials, 3),  3),
    ('et_archive',  least(olds, 10),     10),
    ('et_oldnet',   least(oldnet, 5),    5),
    ('et_mission',  least(challs, 10),   10),
    ('et_streak',   least(streak, 30),   30),
    ('et_keeper',   least(owners, 3),    3),
    ('et_lines',    least(lines_done, greatest(lines_all, 1)), greatest(lines_all, 1)),
    ('et_models',   least(models_done, greatest(models_all, 1)), greatest(models_all, 1));
end; $$;
revoke all on function public.earned_titles(uuid) from public, anon;
grant execute on function public.earned_titles(uuid) to authenticated;
notify pgrst, 'reload schema';
