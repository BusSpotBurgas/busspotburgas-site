-- busspotburgas · 🪙 Админ дава и маха монети за магазина и 🎁 подарява предмети безплатно
-- Монетите от админ са в coin_bonus (НЕ в points_ledger), затова рангът, класациите и точките не се променят.
-- Безопасно е да се пусне повече от веднъж. (изисква 0043)

alter table public.coin_bonus add column if not exists by_admin uuid references public.profiles(id) on delete set null;
alter table public.coin_bonus add column if not exists note text;
create index if not exists coin_bonus_admin_idx on public.coin_bonus (created_at desc) where ref like 'admin:%';

-- p_amount > 0 дава, < 0 маха. Не може да остане под нулата. Връща новия брой монети.
create or replace function public.admin_coins(p_to uuid, p_amount int, p_note text)
returns int language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  who text;
  me text;
  have int;
  txt text := nullif(btrim(left(coalesce(p_note, ''), 200)), '');
begin
  if uid is null or not public.is_admin() then raise exception 'not_admin'; end if;
  if p_to = uid then raise exception 'self'; end if;
  if p_amount is null or p_amount = 0 or p_amount not between -100000 and 100000 then raise exception 'bad_amount'; end if;
  -- същото заключване като при купуване, за да не се разминат монетите
  select display_name into who from public.profiles where id = p_to and display_name is not null for update;
  if not found then raise exception 'no_user'; end if;
  have := public.coins_of(p_to);
  if p_amount < 0 and have + p_amount < 0 then raise exception 'no_coins'; end if;
  insert into public.coin_bonus (user_id, ref, amount, by_admin, note) values (p_to, 'admin:' || gen_random_uuid(), p_amount, uid, txt);
  select display_name into me from public.profiles where id = uid;
  insert into public.admin_log (admin_id, admin_name, action, target_table, target_id, details)
    values (uid, me, 'coins', 'profiles', p_to::text, jsonb_build_object('count', p_amount, 'note', txt, 'about', jsonb_build_object('name', who)));
  perform public.notify(p_to, 'coins', jsonb_build_object('count', p_amount, 'note', txt));
  return have + p_amount;
end; $$;
revoke all on function public.admin_coins(uuid, int, text) from public, anon;
grant execute on function public.admin_coins(uuid, int, text) to authenticated;

-- Подарък от админ: монетите му не намаляват. Може и предмет извън сезона, но не и от комплекта само за админи.
create or replace function public.admin_gift_item(p_item text, p_to uuid, p_note text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  it public.shop_items;
  who text;
  me text;
  txt text := nullif(btrim(left(coalesce(p_note, ''), 200)), '');
begin
  if uid is null or not public.is_admin() then raise exception 'not_admin'; end if;
  if p_to = uid then raise exception 'self'; end if;
  select display_name into who from public.profiles where id = p_to and display_name is not null;
  if not found then raise exception 'no_user'; end if;
  select * into it from public.shop_items where id = p_item and active and season is distinct from 'admin';
  if not found then raise exception 'unavailable'; end if;
  insert into public.shop_owned (user_id, item_id, price) values (p_to, p_item, 0) on conflict do nothing;
  if not found then raise exception 'has_it'; end if;
  insert into public.shop_gifts (from_user, to_user, item_id, price, note) values (uid, p_to, p_item, 0, txt);
  select display_name into me from public.profiles where id = uid;
  insert into public.admin_log (admin_id, admin_name, action, target_table, target_id, details)
    values (uid, me, 'gift', 'profiles', p_to::text, jsonb_build_object('text', it.name_bg, 'note', txt, 'about', jsonb_build_object('name', who)));
  perform public.notify(p_to, 'gift', jsonb_build_object('author', coalesce(me, 'админ'), 'text', it.name_bg, 'ref', p_item, 'note', txt));
  return it.name_bg;
end; $$;
revoke all on function public.admin_gift_item(text, uuid, text) from public, anon;
grant execute on function public.admin_gift_item(text, uuid, text) to authenticated;

-- Колко монети има всеки (само за админи)
create or replace function public.admin_coin_balances()
returns table (user_id uuid, coins int) language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return query select p.id, public.coins_of(p.id) from public.profiles p where p.display_name is not null order by p.id;
end; $$;
revoke all on function public.admin_coin_balances() from public, anon;
grant execute on function public.admin_coin_balances() to authenticated;
