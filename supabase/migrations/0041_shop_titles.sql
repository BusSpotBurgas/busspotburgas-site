-- busspotburgas · 🛍 Магазин с монети, заслужени титли и „сложени“ неща в профила
-- Монети = всички спечелени точки − похарчените в магазина. Рангът и класациите НЕ се променят от покупки.
-- (изисква 0040 – login_streak)

-- ── 1. Каталог ──
create table if not exists public.shop_items (
  id          text primary key,
  kind        text not null check (kind in ('frame', 'name', 'cover', 'title', 'badge')),
  name_bg     text not null,
  name_en     text not null,
  price       int  not null check (price between 0 and 100000),
  rarity      text not null default 'common' check (rarity in ('common', 'rare', 'epic', 'legendary')),
  season      text,                      -- напр. 'xmas' – продава се само в сезона
  sale_from   timestamptz,
  sale_until  timestamptz,
  sort        int  not null default 0,
  active      boolean not null default true
);
alter table public.shop_items enable row level security;
drop policy if exists "shop_items_read" on public.shop_items;
create policy "shop_items_read" on public.shop_items for select to anon, authenticated using (true);
drop policy if exists "shop_items_admin" on public.shop_items;
create policy "shop_items_admin" on public.shop_items for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
grant select on public.shop_items to anon, authenticated;
grant insert, update, delete on public.shop_items to authenticated;
grant all on public.shop_items to service_role;

insert into public.shop_items (id, kind, name_bg, name_en, price, rarity, season, sale_from, sale_until, sort) values
  -- Рамки
  ('fr_sea',     'frame', 'Морска',          'Sea',          120, 'common',    null, null, null, 10),
  ('fr_neon',    'frame', 'Неонова',         'Neon',         250, 'rare',      null, null, null, 20),
  ('fr_ice',     'frame', 'Ледена',          'Ice',          300, 'rare',      null, null, null, 30),
  ('fr_led',     'frame', 'LED табела',      'LED sign',     450, 'epic',      null, null, null, 40),
  ('fr_gold',    'frame', 'Златна',          'Gold',         500, 'epic',      null, null, null, 50),
  ('fr_fire',    'frame', 'Огнена',          'Fire',         650, 'epic',      null, null, null, 60),
  ('fr_rainbow', 'frame', 'Дъга',            'Rainbow',     1000, 'legendary', null, null, null, 70),
  ('fr_xmas',    'frame', 'Коледна',         'Christmas',    400, 'epic',      'xmas', '2026-12-01 00:00+02', '2027-01-10 23:59+02', 80),
  -- Име
  ('nm_sea',     'name',  'Синьо',           'Blue',         100, 'common',    null, null, null, 10),
  ('nm_red',     'name',  'Червено',         'Red',          100, 'common',    null, null, null, 20),
  ('nm_green',   'name',  'Зелено',          'Green',        100, 'common',    null, null, null, 30),
  ('nm_sunset',  'name',  'Залез',           'Sunset',       250, 'rare',      null, null, null, 40),
  ('nm_ocean',   'name',  'Океан',           'Ocean',        250, 'rare',      null, null, null, 50),
  ('nm_neon',    'name',  'Неон',            'Neon',         500, 'epic',      null, null, null, 60),
  ('nm_gold',    'name',  'Злато',           'Gold',         600, 'epic',      null, null, null, 70),
  ('nm_rainbow', 'name',  'Дъга',            'Rainbow',      900, 'legendary', null, null, null, 80),
  ('nm_xmas',    'name',  'Коледно',         'Christmas',    300, 'rare',      'xmas', '2026-12-01 00:00+02', '2027-01-10 23:59+02', 90),
  -- Корица
  ('cv_neon',    'cover', 'Неонова рамка',   'Neon edge',    250, 'rare',      null, null, null, 10),
  ('cv_stars',   'cover', 'Звездно небе',    'Starry sky',   300, 'rare',      null, null, null, 20),
  ('cv_snow',    'cover', 'Сняг',            'Snow',         300, 'rare',      null, null, null, 30),
  ('cv_city',    'cover', 'Светлините на града', 'City lights', 500, 'epic',   null, null, null, 40),
  ('cv_aurora',  'cover', 'Северно сияние',  'Aurora',       600, 'epic',      null, null, null, 50),
  ('cv_bus',     'cover', 'Минаващ автобус', 'Passing bus',  900, 'legendary', null, null, null, 60),
  ('cv_xmas',    'cover', 'Коледни светлини','Christmas lights', 400, 'epic',  'xmas', '2026-12-01 00:00+02', '2027-01-10 23:59+02', 70),
  -- Титли (купени)
  ('tt_hunter',  'title', '📸 Ловец на кадри',          '📸 Shot hunter',          150, 'common',    null, null, null, 10),
  ('tt_ontime',  'title', '⏰ Винаги навреме',          '⏰ Always on time',        150, 'common',    null, null, null, 20),
  ('tt_depot',   'title', '🔧 Човекът от депото',       '🔧 The depot guy',         250, 'rare',      null, null, null, 30),
  ('tt_driver',  'title', '🧑‍✈️ Почетен шофьор',        '🧑‍✈️ Honorary driver',     300, 'rare',      null, null, null, 40),
  ('tt_king18',  'title', '🚌 Кралят на 18-метровите',  '🚌 King of the artics',    400, 'epic',      null, null, null, 50),
  ('tt_legend',  'title', '🏆 Легенда на Бургасбус',    '🏆 Burgasbus legend',     1200, 'legendary', null, null, null, 60),
  ('tt_santa',   'title', '🎅 Дядо Коледа на спотърите','🎅 Spotters'' Santa',      300, 'rare',      'xmas', '2026-12-01 00:00+02', '2027-01-10 23:59+02', 70),
  -- Значки до името
  ('bd_bus',     'badge', '🚌',  '🚌',  100, 'common',    null, null, null, 10),
  ('bd_fire',    'badge', '🔥',  '🔥',  100, 'common',    null, null, null, 20),
  ('bd_bolt',    'badge', '⚡',  '⚡',  100, 'common',    null, null, null, 30),
  ('bd_star',    'badge', '⭐',  '⭐',  150, 'rare',      null, null, null, 40),
  ('bd_moon',    'badge', '🌙',  '🌙',  150, 'rare',      null, null, null, 50),
  ('bd_gem',     'badge', '💎',  '💎',  400, 'epic',      null, null, null, 60),
  ('bd_crown',   'badge', '👑',  '👑',  800, 'legendary', null, null, null, 70),
  ('bd_tree',    'badge', '🎄',  '🎄',  150, 'rare',      'xmas', '2026-12-01 00:00+02', '2027-01-10 23:59+02', 80)
on conflict (id) do nothing;

-- ── 2. Купени неща ──
create table if not exists public.shop_owned (
  user_id   uuid not null references public.profiles(id) on delete cascade,
  item_id   text not null references public.shop_items(id) on update cascade on delete cascade,
  price     int  not null,
  bought_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
alter table public.shop_owned enable row level security;
drop policy if exists "shop_owned_read" on public.shop_owned;
create policy "shop_owned_read" on public.shop_owned for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
grant select on public.shop_owned to authenticated;
grant all on public.shop_owned to service_role;   -- пише се само през buy_item()

-- ── 3. Какво е „сложено“ в профила (вижда се навсякъде) ──
alter table public.profiles
  add column if not exists equip_frame text,
  add column if not exists equip_name  text,
  add column if not exists equip_cover text,
  add column if not exists equip_title text,
  add column if not exists equip_badge text;

-- ── 4. Монети ──
create or replace function public.coins_of(p_user uuid)
returns int language sql stable security definer set search_path = '' as $$
  select (coalesce((select sum(amount) from public.points_ledger where user_id = p_user), 0)
        - coalesce((select sum(price)  from public.shop_owned   where user_id = p_user), 0))::int;
$$;
revoke all on function public.coins_of(uuid) from public, anon, authenticated;

create or replace function public.my_coins()
returns int language sql stable security definer set search_path = '' as $$
  select public.coins_of((select auth.uid()));
$$;
revoke all on function public.my_coins() from public, anon;
grant execute on function public.my_coins() to authenticated;

-- ── 5. Заслужени титли (не се купуват – отключват се сами) ──
create or replace function public.earned_titles(p_user uuid)
returns table (id text, progress int, goal int)
language plpgsql stable security definer set search_path = '' as $$
declare
  night int; trolley int; total int; firsts int; inside int; streak int; owners int; specials int; challs int;
  lines_done int; lines_all int; models_done int; models_all int;
begin
  select count(*) filter (where p.is_night),
         count(*) filter (where m.silhouette = 'trolley'),
         count(*),
         count(*) filter (where p.kind = 'interior'),
         count(*) filter (where 'special' = any (p.bonuses)),
         count(distinct upper(replace(p.line, ' ', ''))) filter (where upper(replace(p.line, ' ', '')) in (select upper(replace(tl.id, ' ', '')) from public.transit_lines tl)),
         count(distinct v.model_id)
    into night, trolley, total, inside, specials, lines_done, models_done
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
    ('et_mission',  least(challs, 10),   10),
    ('et_streak',   least(streak, 30),   30),
    ('et_keeper',   least(owners, 3),    3),
    ('et_lines',    least(lines_done, greatest(lines_all, 1)), greatest(lines_all, 1)),
    ('et_models',   least(models_done, greatest(models_all, 1)), greatest(models_all, 1));
end; $$;
revoke all on function public.earned_titles(uuid) from public, anon;
grant execute on function public.earned_titles(uuid) to authenticated;

-- ── 6. Купуване ──
create or replace function public.buy_item(p_item text)
returns int language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  it public.shop_items;
  have int;
begin
  if uid is null then raise exception 'login'; end if;
  if not exists (select 1 from public.profiles where id = uid and (approved or role = 'admin')) then raise exception 'not_approved'; end if;
  select * into it from public.shop_items where id = p_item and active;
  if not found then raise exception 'unavailable'; end if;
  if (it.sale_from is not null and now() < it.sale_from) or (it.sale_until is not null and now() > it.sale_until) then raise exception 'unavailable'; end if;
  if exists (select 1 from public.shop_owned where user_id = uid and item_id = p_item) then raise exception 'owned'; end if;
  -- заключваме профила, за да не се купят две неща наведнъж с едни и същи монети
  perform 1 from public.profiles where id = uid for update;
  have := public.coins_of(uid);
  if have < it.price then raise exception 'no_coins'; end if;
  insert into public.shop_owned (user_id, item_id, price) values (uid, p_item, it.price);
  return have - it.price;
end; $$;
revoke all on function public.buy_item(text) from public, anon;
grant execute on function public.buy_item(text) to authenticated;

-- ── 7. Слагане / сваляне ──
create or replace function public.equip_item(p_slot text, p_item text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'login'; end if;
  if p_slot not in ('frame', 'name', 'cover', 'title', 'badge') then raise exception 'bad_slot'; end if;
  if p_item is not null then
    if p_slot = 'title' and p_item like 'et\_%' then
      if not exists (select 1 from public.earned_titles(uid) e where e.id = p_item and e.progress >= e.goal) then raise exception 'not_earned'; end if;
    else
      if not exists (select 1 from public.shop_owned o join public.shop_items i on i.id = o.item_id
                     where o.user_id = uid and o.item_id = p_item and i.kind = p_slot) then raise exception 'not_owned'; end if;
    end if;
  end if;
  perform set_config('bsb.equip', '1', true);  -- пропуска пазача долу само за тази заявка
  update public.profiles set
    equip_frame = case when p_slot = 'frame' then p_item else equip_frame end,
    equip_name  = case when p_slot = 'name'  then p_item else equip_name  end,
    equip_cover = case when p_slot = 'cover' then p_item else equip_cover end,
    equip_title = case when p_slot = 'title' then p_item else equip_title end,
    equip_badge = case when p_slot = 'badge' then p_item else equip_badge end
  where id = uid;
end; $$;
revoke all on function public.equip_item(text, text) from public, anon;
grant execute on function public.equip_item(text, text) to authenticated;

-- Само тези функции пишат „сложените“ неща – никой не може да си ги сложи на ръка без да ги има
create or replace function public.profiles_equip_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;                          -- сървърът
  if coalesce(current_setting('bsb.equip', true), '') = '1' then return new; end if;  -- извикано от equip_item()
  new.equip_frame := old.equip_frame; new.equip_name := old.equip_name; new.equip_cover := old.equip_cover;
  new.equip_title := old.equip_title; new.equip_badge := old.equip_badge;
  return new;
end; $$;
revoke execute on function public.profiles_equip_guard() from public, anon, authenticated;
drop trigger if exists profiles_equip_guard on public.profiles;
create trigger profiles_equip_guard before update on public.profiles
  for each row execute function public.profiles_equip_guard();
