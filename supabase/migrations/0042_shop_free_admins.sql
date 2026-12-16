-- busspotburgas · 🛍 Магазин: всичко е безплатно за админите
-- Админът (с вход с код) може да сложи всеки предмет от магазина, без да го купува и без монети.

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
    elsif public.is_admin() then
      -- админ: всеки предмет от магазина, само да е от правилния вид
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
    equip_badge = case when p_slot = 'badge' then p_item else equip_badge end
  where id = uid;
end; $$;
revoke all on function public.equip_item(text, text) from public, anon;
grant execute on function public.equip_item(text, text) to authenticated;
