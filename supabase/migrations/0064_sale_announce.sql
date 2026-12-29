-- busspotburgas · 🏷 Намалението се обявява: известие, телефон и имейл до всички спотъри, точно веднъж.
-- Пуснатите преди това намаления не се обявяват. Безопасно е да се пусне повече от веднъж. (изисква 0061)

alter table public.shop_sales add column if not exists announce boolean not null default false;
alter table public.shop_sales add column if not exists announced_at timestamptz;

drop function if exists public.admin_sale_add(int, date, date, text[]);
create or replace function public.admin_sale_add(p_percent int, p_from date, p_until date, p_items text[], p_announce boolean default false)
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
  insert into public.shop_sales (item_ids, percent, starts_at, ends_at, created_by, announce)
    values (p_items, p_percent, a, b, uid, coalesce(p_announce, false)) returning id into n;
  select display_name into me from public.profiles where id = uid;
  insert into public.admin_log (admin_id, admin_name, action, target_id, details)
    values (uid, me, 'sale_add', n::text, jsonb_build_object('count', p_percent, 'items', cardinality(p_items)));
  return n;
end; $$;
revoke all on function public.admin_sale_add(int, date, date, text[], boolean) from public, anon;
grant execute on function public.admin_sale_add(int, date, date, text[], boolean) to authenticated;

-- Взима намаленията, които вече текат и още не са обявени, и ги отбелязва. Втори път не ги връща.
create or replace function public.claim_sales(p_id bigint default null)
returns setof public.shop_sales language sql security definer set search_path = '' as $$
  update public.shop_sales set announced_at = now()
   where announce and announced_at is null and starts_at <= now() and ends_at > now() and (p_id is null or id = p_id)
  returning *;
$$;
revoke all on function public.claim_sales(bigint) from public, anon, authenticated;
grant execute on function public.claim_sales(bigint) to service_role;
