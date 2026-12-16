-- busspotburgas · 🎁 подаръци, 📦 дневно сандъче, 🖼 фон на профила, 📊 анкети
-- (изисква 0041 и 0042)

-- ── 1. Фон на профилната страница – нов вид предмет ──
alter table public.shop_items drop constraint if exists shop_items_kind_check;
alter table public.shop_items add constraint shop_items_kind_check check (kind in ('frame', 'name', 'cover', 'title', 'badge', 'bg'));
alter table public.profiles add column if not exists equip_bg text;

insert into public.shop_items (id, kind, name_bg, name_en, price, rarity, sort) values
  ('bg_sea',    'bg', 'Море',            'Sea',          200, 'common',    10),
  ('bg_sunset', 'bg', 'Залез над Бургас','Burgas sunset', 350, 'rare',     20),
  ('bg_depot',  'bg', 'Депото',          'The depot',    350, 'rare',      30),
  ('bg_night',  'bg', 'Нощен град',      'Night city',   550, 'epic',      40),
  ('bg_aurora', 'bg', 'Сияние',          'Aurora',       650, 'epic',      50),
  ('bg_route',  'bg', 'Картата на линиите', 'Route map', 1100, 'legendary', 60)
on conflict (id) do nothing;
insert into public.shop_items (id, kind, name_bg, name_en, price, rarity, season, sale_from, sale_until, sort) values
  ('bg_xmas',   'bg', 'Коледна нощ',     'Christmas night', 400, 'epic', 'xmas', '2026-12-01 00:00+02', '2027-01-10 23:59+02', 70)
on conflict (id) do nothing;

-- ── 2. Подаръци и бонус монети (от сандъчето) ──
create table if not exists public.shop_gifts (
  id         bigint generated always as identity primary key,
  from_user  uuid references public.profiles(id) on delete set null,
  to_user    uuid not null references public.profiles(id) on delete cascade,
  item_id    text not null references public.shop_items(id) on update cascade on delete cascade,
  price      int  not null,
  note       text check (char_length(note) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists shop_gifts_from_idx on public.shop_gifts (from_user);
alter table public.shop_gifts enable row level security;
drop policy if exists "shop_gifts_read" on public.shop_gifts;
create policy "shop_gifts_read" on public.shop_gifts for select to authenticated
  using (from_user = (select auth.uid()) or to_user = (select auth.uid()) or (select public.is_admin()));
grant select on public.shop_gifts to authenticated;
grant all on public.shop_gifts to service_role;

-- Монети от сандъчето (НЕ са точки – не местят ранга)
create table if not exists public.coin_bonus (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  ref        text not null,                 -- напр. 'chest:2026-12-16'
  amount     int  not null,
  item_id    text references public.shop_items(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, ref)
);
alter table public.coin_bonus enable row level security;
drop policy if exists "coin_bonus_read" on public.coin_bonus;
create policy "coin_bonus_read" on public.coin_bonus for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
grant select on public.coin_bonus to authenticated;
grant all on public.coin_bonus to service_role;

-- Монети = точки + бонус монети − купено за себе си − подарено на други
create or replace function public.coins_of(p_user uuid)
returns int language sql stable security definer set search_path = '' as $$
  select (coalesce((select sum(amount) from public.points_ledger where user_id = p_user), 0)
        + coalesce((select sum(amount) from public.coin_bonus   where user_id = p_user), 0)
        - coalesce((select sum(price)  from public.shop_owned   where user_id = p_user), 0)
        - coalesce((select sum(price)  from public.shop_gifts   where from_user = p_user), 0))::int;
$$;
revoke all on function public.coins_of(uuid) from public, anon, authenticated;

-- Подаряване: плащаш ти, предметът става на другия; той получава известие
create or replace function public.gift_item(p_item text, p_to uuid, p_note text)
returns int language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  it public.shop_items;
  have int;
  who text;
begin
  if uid is null then raise exception 'login'; end if;
  if p_to = uid then raise exception 'self'; end if;
  if not exists (select 1 from public.profiles where id = uid and (approved or role = 'admin')) then raise exception 'not_approved'; end if;
  if not exists (select 1 from public.profiles where id = p_to and display_name is not null) then raise exception 'no_user'; end if;
  select * into it from public.shop_items where id = p_item and active;
  if not found then raise exception 'unavailable'; end if;
  if (it.sale_from is not null and now() < it.sale_from) or (it.sale_until is not null and now() > it.sale_until) then raise exception 'unavailable'; end if;
  if exists (select 1 from public.shop_owned where user_id = p_to and item_id = p_item) then raise exception 'has_it'; end if;
  perform 1 from public.profiles where id = uid for update;
  have := public.coins_of(uid);
  if have < it.price then raise exception 'no_coins'; end if;
  insert into public.shop_gifts (from_user, to_user, item_id, price, note) values (uid, p_to, p_item, it.price, nullif(btrim(left(coalesce(p_note, ''), 200)), ''));
  insert into public.shop_owned (user_id, item_id, price) values (p_to, p_item, 0);
  select display_name into who from public.profiles where id = uid;
  perform public.notify(p_to, 'gift', jsonb_build_object('author', coalesce(who, 'спотър'), 'text', it.name_bg, 'ref', p_item, 'note', nullif(btrim(left(coalesce(p_note, ''), 200)), '')));
  return have - it.price;
end; $$;
revoke all on function public.gift_item(text, uuid, text) from public, anon;
grant execute on function public.gift_item(text, uuid, text) to authenticated;

-- ── 3. Дневно сандъче: веднъж на ден, 3–20 монети; понякога (1 от 12) – предмет ──
create or replace function public.open_chest()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  today text := to_char((now() at time zone 'Europe/Sofia')::date, 'YYYY-MM-DD');
  coins int;
  prize text;
begin
  if uid is null then raise exception 'login'; end if;
  if not exists (select 1 from public.profiles where id = uid and (approved or role = 'admin')) then raise exception 'not_approved'; end if;
  if exists (select 1 from public.coin_bonus where user_id = uid and ref = 'chest:' || today) then raise exception 'opened'; end if;
  -- повече малки суми, рядко големи
  coins := 3 + floor(power(random(), 2.2) * 18)::int;
  if random() < 1.0 / 12 then
    select i.id into prize from public.shop_items i
     where i.active and i.rarity in ('common', 'rare') and i.season is null
       and not exists (select 1 from public.shop_owned o where o.user_id = uid and o.item_id = i.id)
     order by random() limit 1;
  end if;
  insert into public.coin_bonus (user_id, ref, amount, item_id) values (uid, 'chest:' || today, coins, prize);
  if prize is not null then
    insert into public.shop_owned (user_id, item_id, price) values (uid, prize, 0) on conflict do nothing;
  end if;
  return jsonb_build_object('coins', coins, 'item', prize, 'total', public.coins_of(uid));
end; $$;
revoke all on function public.open_chest() from public, anon;
grant execute on function public.open_chest() to authenticated;

-- ── 4. Слагане: + фон; админите – всичко безплатно ──
create or replace function public.equip_item(p_slot text, p_item text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'login'; end if;
  if p_slot not in ('frame', 'name', 'cover', 'title', 'badge', 'bg') then raise exception 'bad_slot'; end if;
  if p_item is not null then
    if p_slot = 'title' and p_item like 'et\_%' then
      if not exists (select 1 from public.earned_titles(uid) e where e.id = p_item and e.progress >= e.goal) then raise exception 'not_earned'; end if;
    elsif public.is_admin() then
      if not exists (select 1 from public.shop_items i where i.id = p_item and i.kind = p_slot) then raise exception 'not_owned'; end if;
    else
      if not exists (select 1 from public.shop_owned o join public.shop_items i on i.id = o.item_id
                     where o.user_id = uid and o.item_id = p_item and i.kind = p_slot) then raise exception 'not_owned'; end if;
    end if;
  end if;
  perform set_config('bsb.equip', '1', true);
  update public.profiles set
    equip_frame = case when p_slot = 'frame' then p_item else equip_frame end,
    equip_name  = case when p_slot = 'name'  then p_item else equip_name  end,
    equip_cover = case when p_slot = 'cover' then p_item else equip_cover end,
    equip_title = case when p_slot = 'title' then p_item else equip_title end,
    equip_badge = case when p_slot = 'badge' then p_item else equip_badge end,
    equip_bg    = case when p_slot = 'bg'    then p_item else equip_bg    end
  where id = uid;
end; $$;
revoke all on function public.equip_item(text, text) from public, anon;
grant execute on function public.equip_item(text, text) to authenticated;

create or replace function public.profiles_equip_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if coalesce(current_setting('bsb.equip', true), '') = '1' then return new; end if;
  new.equip_frame := old.equip_frame; new.equip_name := old.equip_name; new.equip_cover := old.equip_cover;
  new.equip_title := old.equip_title; new.equip_badge := old.equip_badge; new.equip_bg := old.equip_bg;
  return new;
end; $$;

-- ── 5. Анкети ──
create table if not exists public.polls (
  id          bigint generated always as identity primary key,
  question    text not null check (char_length(question) between 3 and 200),
  options     text[] not null check (cardinality(options) between 2 and 6),
  ends_at     timestamptz not null,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create table if not exists public.poll_votes (
  poll_id    bigint not null references public.polls(id) on delete cascade,
  user_id    uuid   not null references public.profiles(id) on delete cascade,
  choice     int    not null check (choice between 0 and 5),
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id)
);
alter table public.polls enable row level security;
alter table public.poll_votes enable row level security;
drop policy if exists "polls_read" on public.polls;
create policy "polls_read" on public.polls for select to anon, authenticated using (true);
drop policy if exists "polls_admin" on public.polls;
create policy "polls_admin" on public.polls for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "poll_votes_read" on public.poll_votes;
create policy "poll_votes_read" on public.poll_votes for select to anon, authenticated using (true);
grant select on public.polls, public.poll_votes to anon, authenticated;
grant insert, update, delete on public.polls to authenticated;
grant all on public.polls, public.poll_votes to service_role;

create or replace function public.vote_poll(p_poll bigint, p_choice int)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  p public.polls;
begin
  if uid is null then raise exception 'login'; end if;
  if not exists (select 1 from public.profiles where id = uid and (approved or role = 'admin')) then raise exception 'not_approved'; end if;
  select * into p from public.polls where id = p_poll;
  if not found or now() > p.ends_at then raise exception 'closed'; end if;
  if p_choice < 0 or p_choice >= cardinality(p.options) then raise exception 'bad_choice'; end if;
  insert into public.poll_votes (poll_id, user_id, choice) values (p_poll, uid, p_choice)
    on conflict (poll_id, user_id) do update set choice = excluded.choice, created_at = now();
end; $$;
revoke all on function public.vote_poll(bigint, int) from public, anon;
grant execute on function public.vote_poll(bigint, int) to authenticated;

create or replace function public.polls_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.created_by := coalesce(auth.uid(), new.created_by); new.created_at := now(); end if;
  return new;
end; $$;
revoke execute on function public.polls_guard() from public, anon, authenticated;
drop trigger if exists polls_guard on public.polls;
create trigger polls_guard before insert on public.polls for each row execute function public.polls_guard();
