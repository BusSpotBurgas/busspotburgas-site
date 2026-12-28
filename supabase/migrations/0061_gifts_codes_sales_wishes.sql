-- busspotburgas · 🎁 подарък за всички, 🎟 код за награда, 🏷 намаления в магазина, 💝 списък с желания
-- Монетите тук са само за магазина (coin_bonus): точките, рангът и класациите не се променят.
-- Безопасно е да се пусне повече от веднъж. (изисква 0060)

-- ── 1. 🎁 Подарък за всички одобрени спотъри (без този, който подарява) ──
-- p_key идва от страницата: ако същото натискане стигне два пъти, второто не прави нищо.
create or replace function public.admin_coins_all(p_amount int, p_note text, p_key uuid)
returns uuid[] language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  me text;
  ids uuid[];
  txt text := nullif(btrim(left(coalesce(p_note, ''), 200)), '');
begin
  if uid is null or not public.is_admin() then raise exception 'not_admin'; end if;
  if p_key is null or p_amount is null or p_amount not between 1 and 10000 then raise exception 'bad_amount'; end if;
  perform pg_advisory_xact_lock(hashtext('admin_all'));
  if exists (select 1 from public.coin_bonus where ref = 'all:' || p_key) then raise exception 'twice'; end if;
  with ins as (
    insert into public.coin_bonus (user_id, ref, amount, by_admin, note)
    select p.id, 'all:' || p_key, p_amount, uid, txt from public.profiles p
     where p.display_name is not null and p.id <> uid and (p.approved or p.role = 'admin')
    returning user_id
  ) select array_agg(user_id) into ids from ins;
  if ids is null then raise exception 'nobody'; end if;
  perform public.notify(x, 'coins', jsonb_build_object('count', p_amount, 'note', txt)) from unnest(ids) x;
  select display_name into me from public.profiles where id = uid;
  insert into public.admin_log (admin_id, admin_name, action, target_table, details)
    values (uid, me, 'coins', 'profiles', jsonb_build_object('count', p_amount, 'note', txt, 'about', jsonb_build_object('name', 'всички (' || cardinality(ids) || ' души)')));
  return ids;
end; $$;
revoke all on function public.admin_coins_all(int, text, uuid) from public, anon;
grant execute on function public.admin_coins_all(int, text, uuid) to authenticated;

-- Предмет за всички. Който вече го има, се прескача и не получава известие.
create or replace function public.admin_gift_all(p_item text, p_note text)
returns uuid[] language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  me text;
  ids uuid[];
  it public.shop_items;
  txt text := nullif(btrim(left(coalesce(p_note, ''), 200)), '');
begin
  if uid is null or not public.is_admin() then raise exception 'not_admin'; end if;
  select * into it from public.shop_items where id = p_item and active and season is distinct from 'admin';
  if not found then raise exception 'unavailable'; end if;
  with ins as (
    insert into public.shop_owned (user_id, item_id, price)
    select p.id, p_item, 0 from public.profiles p
     where p.display_name is not null and p.id <> uid and (p.approved or p.role = 'admin')
    on conflict do nothing returning user_id
  ) select array_agg(user_id) into ids from ins;
  if ids is null then raise exception 'nobody'; end if;
  select display_name into me from public.profiles where id = uid;
  perform public.notify(x, 'gift', jsonb_build_object('author', coalesce(me, 'админ'), 'text', it.name_bg, 'ref', p_item, 'note', txt)) from unnest(ids) x;
  insert into public.admin_log (admin_id, admin_name, action, target_table, details)
    values (uid, me, 'gift', 'profiles', jsonb_build_object('text', it.name_bg, 'note', txt, 'about', jsonb_build_object('name', 'всички (' || cardinality(ids) || ' души)')));
  return ids;
end; $$;
revoke all on function public.admin_gift_all(text, text) from public, anon;
grant execute on function public.admin_gift_all(text, text) to authenticated;

-- ── 2. 🎟 Кодове за награда ──
create table if not exists public.promo_codes (
  code       text primary key,
  amount     int  not null check (amount between 1 and 10000),
  max_uses   int  check (max_uses between 1 and 100000),   -- null = колкото искат
  used       int  not null default 0,
  ends_at    timestamptz not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.promo_codes enable row level security;
drop policy if exists "promo_codes_admin" on public.promo_codes;
create policy "promo_codes_admin" on public.promo_codes for select to authenticated using ((select public.is_admin()));
revoke all on public.promo_codes from anon, authenticated;
grant select on public.promo_codes to authenticated;
grant all on public.promo_codes to service_role;

-- Сгрешените опити: най-много 10 на час, за да не се налучкват кодове
create table if not exists public.promo_tries (
  user_id uuid not null references public.profiles(id) on delete cascade,
  at      timestamptz not null default now()
);
create index if not exists promo_tries_idx on public.promo_tries (user_id, at);
alter table public.promo_tries enable row level security;
revoke all on public.promo_tries from anon, authenticated;
grant all on public.promo_tries to service_role;

-- Малки/главни букви, интервали и еднакви на вид букви (кирилско С и латинско C) не пречат
create or replace function public.promo_norm(p text)
returns text language sql immutable set search_path = '' as $$
  select translate(upper(translate(regexp_replace(left(coalesce(p, ''), 60), '\s', '', 'g'),
    'абвгдежзийклмнопрстуфхцчшщъьюя', 'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЬЮЯ')), 'АВЕКМНОРСТУХ', 'ABEKMHOPCTYX');
$$;
revoke all on function public.promo_norm(text) from public, anon, authenticated;

create or replace function public.admin_code_add(p_code text, p_amount int, p_max int, p_until date)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  me text;
  c text := public.promo_norm(p_code);
  e timestamptz := (p_until + 1)::timestamp at time zone 'Europe/Sofia';
begin
  if uid is null or not public.is_admin() then raise exception 'not_admin'; end if;
  if c !~ '^[0-9A-ZА-Я_-]{4,24}$' then raise exception 'bad_code'; end if;
  if p_amount is null or p_amount not between 1 and 10000 then raise exception 'bad_amount'; end if;
  if p_max is not null and p_max not between 1 and 100000 then raise exception 'bad_max'; end if;
  if e is null or e <= now() or e > now() + interval '400 days' then raise exception 'bad_date'; end if;
  insert into public.promo_codes (code, amount, max_uses, ends_at, created_by) values (c, p_amount, p_max, e, uid) on conflict do nothing;
  if not found then raise exception 'code_exists'; end if;
  select display_name into me from public.profiles where id = uid;
  insert into public.admin_log (admin_id, admin_name, action, target_id, details) values (uid, me, 'code_add', c, jsonb_build_object('count', p_amount));
  return c;
end; $$;
revoke all on function public.admin_code_add(text, int, int, date) from public, anon;
grant execute on function public.admin_code_add(text, int, int, date) to authenticated;

create or replace function public.admin_code_stop(p_code text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  me text;
begin
  if uid is null or not public.is_admin() then raise exception 'not_admin'; end if;
  update public.promo_codes set ends_at = now() where code = p_code and ends_at > now();
  if not found then return; end if;
  select display_name into me from public.profiles where id = uid;
  insert into public.admin_log (admin_id, admin_name, action, target_id, details) values (uid, me, 'code_stop', p_code, '{}');
end; $$;
revoke all on function public.admin_code_stop(text) from public, anon;
grant execute on function public.admin_code_stop(text) to authenticated;

-- Грешките се връщат като отговор (не с raise), за да се запази записаният неуспешен опит.
create or replace function public.redeem_code(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c public.promo_codes;
begin
  if uid is null then return jsonb_build_object('error', 'login'); end if;
  perform 1 from public.profiles where id = uid and (approved or role = 'admin') for update;
  if not found then return jsonb_build_object('error', 'not_approved'); end if;
  delete from public.promo_tries where user_id = uid and at < now() - interval '1 hour';
  if (select count(*) from public.promo_tries where user_id = uid) >= 10 then return jsonb_build_object('error', 'slow'); end if;
  select * into c from public.promo_codes where code = public.promo_norm(p_code) for update;
  if not found then
    insert into public.promo_tries (user_id) values (uid);
    return jsonb_build_object('error', 'no_code');
  end if;
  if exists (select 1 from public.coin_bonus where user_id = uid and ref = 'code:' || c.code) then return jsonb_build_object('error', 'used'); end if;
  if c.ends_at <= now() then return jsonb_build_object('error', 'expired'); end if;
  if c.max_uses is not null and c.used >= c.max_uses then return jsonb_build_object('error', 'finished'); end if;
  insert into public.coin_bonus (user_id, ref, amount) values (uid, 'code:' || c.code, c.amount);
  update public.promo_codes set used = used + 1 where code = c.code;
  return jsonb_build_object('coins', c.amount, 'total', public.coins_of(uid));
end; $$;
revoke all on function public.redeem_code(text) from public, anon;
grant execute on function public.redeem_code(text) to authenticated;

-- ── 3. 🏷 Намаления ──
create table if not exists public.shop_sales (
  id         bigint generated always as identity primary key,
  item_ids   text[],                                       -- null = целият магазин
  percent    int  not null check (percent between 5 and 90),
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.shop_sales enable row level security;
drop policy if exists "shop_sales_admin" on public.shop_sales;
create policy "shop_sales_admin" on public.shop_sales for select to authenticated using ((select public.is_admin()));
revoke all on public.shop_sales from anon, authenticated;
grant select on public.shop_sales to authenticated;
grant all on public.shop_sales to service_role;

-- Кое е намалено сега. Ако има две намаления, важи по-голямото.
create or replace function public.shop_sale_prices()
returns table (item_id text, sale_price int, sale_percent int, sale_ends timestamptz) language sql stable security definer set search_path = '' as $$
  select i.id, ceil(i.price * (100 - s.percent) / 100.0)::int, s.percent, s.ends_at
    from public.shop_items i
    cross join lateral (
      select x.percent, x.ends_at from public.shop_sales x
       where x.starts_at <= now() and x.ends_at > now() and (x.item_ids is null or i.id = any (x.item_ids))
       order by x.percent desc, x.ends_at desc limit 1) s
   where i.price > 0 and i.active;
$$;
revoke all on function public.shop_sale_prices() from public, anon;
grant execute on function public.shop_sale_prices() to authenticated;

create or replace function public.shop_price(p_item text)
returns int language sql stable security definer set search_path = '' as $$
  select coalesce((select sale_price from public.shop_sale_prices() where item_id = p_item), (select price from public.shop_items where id = p_item));
$$;
revoke all on function public.shop_price(text) from public, anon, authenticated;

create or replace function public.admin_sale_add(p_percent int, p_from date, p_until date, p_items text[])
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  me text;
  a timestamptz := p_from::timestamp at time zone 'Europe/Sofia';
  b timestamptz := (p_until + 1)::timestamp at time zone 'Europe/Sofia';
  n bigint;
begin
  if uid is null or not public.is_admin() then raise exception 'not_admin'; end if;
  if p_percent is null or p_percent not between 5 and 90 then raise exception 'bad_percent'; end if;
  if a is null or b is null or b <= a or b <= now() or b > now() + interval '400 days' then raise exception 'bad_date'; end if;
  if p_items is not null and (cardinality(p_items) = 0 or exists (
       select 1 from unnest(p_items) x where not exists (select 1 from public.shop_items i where i.id = x and i.active and i.price > 0))) then
    raise exception 'unavailable';
  end if;
  insert into public.shop_sales (item_ids, percent, starts_at, ends_at, created_by) values (p_items, p_percent, a, b, uid) returning id into n;
  select display_name into me from public.profiles where id = uid;
  insert into public.admin_log (admin_id, admin_name, action, target_id, details)
    values (uid, me, 'sale_add', n::text, jsonb_build_object('count', p_percent, 'items', cardinality(p_items)));
  return n;
end; $$;
revoke all on function public.admin_sale_add(int, date, date, text[]) from public, anon;
grant execute on function public.admin_sale_add(int, date, date, text[]) to authenticated;

create or replace function public.admin_sale_stop(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  me text;
  pc int;
begin
  if uid is null or not public.is_admin() then raise exception 'not_admin'; end if;
  update public.shop_sales set ends_at = now() where id = p_id and ends_at > now() returning percent into pc;
  if not found then return; end if;
  select display_name into me from public.profiles where id = uid;
  insert into public.admin_log (admin_id, admin_name, action, target_id, details) values (uid, me, 'sale_stop', p_id::text, jsonb_build_object('count', pc));
end; $$;
revoke all on function public.admin_sale_stop(bigint) from public, anon;
grant execute on function public.admin_sale_stop(bigint) to authenticated;

-- Купуване и подаряване по цената с намалението. p_max = цената, която човекът е видял:
-- ако намалението е свършило междувременно, не се взимат повече монети, а се връща 'price_changed'.
drop function if exists public.buy_item(text);
create or replace function public.buy_item(p_item text, p_max int default null)
returns int language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  it public.shop_items;
  have int;
  cost int;
begin
  if uid is null then raise exception 'login'; end if;
  if not exists (select 1 from public.profiles where id = uid and (approved or role = 'admin')) then raise exception 'not_approved'; end if;
  select * into it from public.shop_items where id = p_item and active;
  if not found then raise exception 'unavailable'; end if;
  if (it.sale_from is not null and now() < it.sale_from) or (it.sale_until is not null and now() > it.sale_until) then raise exception 'unavailable'; end if;
  if exists (select 1 from public.shop_owned where user_id = uid and item_id = p_item) then raise exception 'owned'; end if;
  -- заключваме профила, за да не се купят две неща наведнъж с едни и същи монети
  perform 1 from public.profiles where id = uid for update;
  cost := public.shop_price(p_item);
  if p_max is not null and cost > p_max then raise exception 'price_changed'; end if;
  have := public.coins_of(uid);
  if have < cost then raise exception 'no_coins'; end if;
  insert into public.shop_owned (user_id, item_id, price) values (uid, p_item, cost);
  return have - cost;
end; $$;
revoke all on function public.buy_item(text, int) from public, anon;
grant execute on function public.buy_item(text, int) to authenticated;

drop function if exists public.gift_item(text, uuid, text);
create or replace function public.gift_item(p_item text, p_to uuid, p_note text, p_max int default null)
returns int language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  it public.shop_items;
  have int;
  cost int;
  who text;
  txt text := nullif(btrim(left(coalesce(p_note, ''), 200)), '');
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
  cost := public.shop_price(p_item);
  if p_max is not null and cost > p_max then raise exception 'price_changed'; end if;
  have := public.coins_of(uid);
  if have < cost then raise exception 'no_coins'; end if;
  insert into public.shop_gifts (from_user, to_user, item_id, price, note) values (uid, p_to, p_item, cost, txt);
  insert into public.shop_owned (user_id, item_id, price) values (p_to, p_item, 0);
  select display_name into who from public.profiles where id = uid;
  perform public.notify(p_to, 'gift', jsonb_build_object('author', coalesce(who, 'спотър'), 'text', it.name_bg, 'ref', p_item, 'note', txt));
  return have - cost;
end; $$;
revoke all on function public.gift_item(text, uuid, text, int) from public, anon;
grant execute on function public.gift_item(text, uuid, text, int) to authenticated;

-- ── 4. 💝 Списък с желания (до 10 неща; виждат го влезлите спотъри) ──
create table if not exists public.shop_wishes (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  item_id    text not null references public.shop_items(id) on update cascade on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
alter table public.shop_wishes enable row level security;
drop policy if exists "shop_wishes_read" on public.shop_wishes;
create policy "shop_wishes_read" on public.shop_wishes for select to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.profiles me where me.id = (select auth.uid()) and (me.approved or me.role = 'admin')));
revoke all on public.shop_wishes from anon, authenticated;
grant select on public.shop_wishes to authenticated;
grant all on public.shop_wishes to service_role;

create or replace function public.set_wish(p_item text, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'login'; end if;
  if not coalesce(p_on, false) then
    delete from public.shop_wishes where user_id = uid and item_id = p_item;
    return;
  end if;
  perform 1 from public.profiles where id = uid and (approved or role = 'admin') for update;
  if not found then raise exception 'not_approved'; end if;
  if not exists (select 1 from public.shop_items where id = p_item and active and price > 0) then raise exception 'unavailable'; end if;
  if exists (select 1 from public.shop_owned where user_id = uid and item_id = p_item) then raise exception 'owned'; end if;
  if (select count(*) from public.shop_wishes where user_id = uid and item_id <> p_item) >= 10 then raise exception 'too_many'; end if;
  insert into public.shop_wishes (user_id, item_id) values (uid, p_item) on conflict do nothing;
end; $$;
revoke all on function public.set_wish(text, boolean) from public, anon;
grant execute on function public.set_wish(text, boolean) to authenticated;

-- Щом го получи (купено, подарено, от сандъчето), желанието изчезва само
create or replace function public.shop_wish_done()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.shop_wishes where user_id = new.user_id and item_id = new.item_id;
  return null;
end; $$;
revoke execute on function public.shop_wish_done() from public, anon, authenticated;
drop trigger if exists shop_wish_done on public.shop_owned;
create trigger shop_wish_done after insert on public.shop_owned for each row execute function public.shop_wish_done();
