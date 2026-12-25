-- busspotburgas · 🎧 „Диспечерската“: комплект в магазина само за админи
-- active = false → не се купува, не се подарява и не пада от сандъчето (проверяват го buy_item, gift_item, open_chest).
-- Слага го само админ: equip_item пуска за админа всеки предмет, а останалите трябва да го притежават.
-- Безопасно е да се пусне повече от веднъж.
insert into public.shop_items (id, kind, name_bg, name_en, price, rarity, season, sort, active) values
  ('fr_admin',  'frame', 'Радар',               'Radar',                  0, 'legendary', 'admin', 900, false),
  ('nm_admin',  'name',  'Светеща табела',      'Destination sign',       0, 'legendary', 'admin', 901, false),
  ('cv_admin',  'cover', 'Схема на линиите',    'Line map',               0, 'legendary', 'admin', 902, false),
  ('tt_admin',  'title', 'Дежурен диспечер',    'Dispatcher on duty',     0, 'legendary', 'admin', 903, false),
  ('tt_admin2', 'title', 'Ключът от депото',    'Keeper of the depot key',0, 'legendary', 'admin', 904, false),
  ('bd_admin',  'badge', 'Светофар',            'Traffic light',          0, 'legendary', 'admin', 905, false),
  ('bg_admin',  'bg',    'Диспечерска зала',    'Dispatch room',          0, 'legendary', 'admin', 906, false)
on conflict (id) do nothing;

-- Който спре да е админ, сваля комплекта. (zz_ – след другите пазачи на профила)
create or replace function public.profiles_admin_set()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role <> 'admin' then
    if new.equip_frame = 'fr_admin' then new.equip_frame := null; end if;
    if new.equip_name  = 'nm_admin' then new.equip_name  := null; end if;
    if new.equip_cover = 'cv_admin' then new.equip_cover := null; end if;
    if new.equip_title in ('tt_admin', 'tt_admin2') then new.equip_title := null; end if;
    if new.equip_badge = 'bd_admin' then new.equip_badge := null; end if;
    if new.equip_bg    = 'bg_admin' then new.equip_bg    := null; end if;
  end if;
  return new;
end; $$;
revoke execute on function public.profiles_admin_set() from public, anon, authenticated;
drop trigger if exists zz_profiles_admin_set on public.profiles;
create trigger zz_profiles_admin_set before update on public.profiles for each row execute function public.profiles_admin_set();
