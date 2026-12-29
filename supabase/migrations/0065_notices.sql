-- busspotburgas · ⏳ Последен ден на намалението, ✉️ новина и по имейл, 👀 колко са видели новината.
-- Безопасно е да се пусне повече от веднъж. (изисква 0053, 0061 и 0064)

-- ═══ 1. ПОСЛЕДЕН ДЕН ═══
alter table public.shop_sales add column if not exists reminded_at timestamptz;

-- Обявените намаления, които свършват до 10 часа и текат поне от предния ден. Всяко излиза точно веднъж.
-- Известие получава само спотър, на когото монетите стигат за нещо намалено, което още няма.
create or replace function public.claim_sale_reminders()
returns table (user_id uuid, percent int, items int) language plpgsql security definer set search_path = '' as $$
declare
  ids bigint[];
begin
  with c as (
    update public.shop_sales s set reminded_at = now()
     where s.announced_at is not null and s.reminded_at is null
       and s.ends_at > now() and s.ends_at <= now() + interval '10 hours' and s.starts_at < now() - interval '20 hours'
    returning s.id
  ) select array_agg(c.id) into ids from c;
  if ids is null then return; end if;
  return query
  with on_sale as (
    select i.id, max(s.percent) as pc, min(sp.sale_price) as cost
      from public.shop_sales s
      join public.shop_items i on (s.item_ids is null or i.id = any (s.item_ids))
      join public.shop_sale_prices() sp on sp.item_id = i.id
     where s.id = any (ids) and i.active and i.price > 0 and i.season is distinct from 'admin'
       and (i.sale_from is null or i.sale_from <= now()) and (i.sale_until is null or i.sale_until > now())
     group by i.id
  ), who as (
    select p.id, public.coins_of(p.id) as have from public.profiles p
     where p.display_name is not null and (p.approved or p.role = 'admin')
  ), hit as (
    select w.id, max(o.pc)::int as pc, count(*)::int as n
      from who w join on_sale o on o.cost <= w.have
     where not exists (select 1 from public.shop_owned x where x.user_id = w.id and x.item_id = o.id)
     group by w.id
  ), ins as (
    insert into public.notifications (user_id, type, data)
    select h.id, 'sale_end', jsonb_build_object('count', h.pc, 'items', h.n) from hit h
  ) select h.id, h.pc, h.n from hit h;
end; $$;
revoke all on function public.claim_sale_reminders() from public, anon, authenticated;
grant execute on function public.claim_sale_reminders() to service_role;
grant execute on function public.shop_sale_prices() to service_role;

-- ═══ 2. НОВИНА И ПО ИМЕЙЛ ═══
alter table public.scheduled_news add column if not exists email boolean not null default false;
grant insert (email) on public.scheduled_news to authenticated;

drop function if exists public.send_due_news();
create function public.send_due_news()
returns table (id bigint, text text, email boolean) language plpgsql security definer set search_path = '' as $$
declare
  n record;
  c int;
begin
  for n in select s.id, s.text, s.email from public.scheduled_news s where s.status = 'waiting' and s.send_at <= now() order by s.send_at for update skip locked loop
    insert into public.notifications (user_id, type, data) select p.id, 'news', jsonb_build_object('text', n.text) from public.profiles p;
    get diagnostics c = row_count;
    update public.scheduled_news s set status = 'sent', sent_at = now(), sent_count = c where s.id = n.id;
    id := n.id; text := n.text; email := n.email; return next;
  end loop;
end; $$;
revoke all on function public.send_due_news() from public, anon, authenticated;
grant execute on function public.send_due_news() to service_role;

-- ═══ 3. КОЛКО СА Я ВИДЕЛИ ═══
-- Една новина се записва наведнъж за всички, затова часът и текстът ѝ я определят. Само бройки, без имена.
create or replace function public.admin_news_stats()
returns table (text text, sent_at timestamptz, total int, seen int) language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return query
    select n.data->>'text', n.created_at, count(*)::int, count(n.read_at)::int
      from public.notifications n where n.type = 'news'
     group by 1, 2 order by 2 desc limit 20;
end; $$;
revoke all on function public.admin_news_stats() from public, anon;
grant execute on function public.admin_news_stats() to authenticated;
notify pgrst, 'reload schema';
