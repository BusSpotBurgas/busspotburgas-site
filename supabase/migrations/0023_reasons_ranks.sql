-- busspotburgas · Повече причини за отказ + по-трудни рангове
-- Рангове: Новак 0 → Спотър 100 → Ветеран 400 → Експерт 1200 → Легенда 3000 (преди 50/250/750/2000)

alter table public.photos drop constraint if exists photos_reject_reason_check;
alter table public.photos add constraint photos_reject_reason_check check (reject_reason in (
  'blurry', 'dark', 'low_quality', 'cropped', 'obstructed', 'wrong_number', 'wrong_line',
  'not_burgasbus', 'people', 'filters', 'duplicate', 'not_own', 'other'));

create or replace function public.rank_of(p_points int)
returns text language sql immutable set search_path = '' as $$
  select case when p_points >= 3000 then 'legend' when p_points >= 1200 then 'expert'
              when p_points >= 400 then 'veteran' when p_points >= 100 then 'spotter' else 'rookie' end;
$$;

-- Една и съща реклама, писана по различен начин („без реклама“ / „Без реклама“, „Екотерм“ / „ЕкоТерм“)
-- → най-често срещаният запис. Пазачът на снимките се спира само за тази поправка.
alter table public.photos disable trigger photos_guard;
with c as (
  select lower(btrim(ad)) as k, btrim(ad) as ad,
         row_number() over (partition by lower(btrim(ad)) order by count(*) desc, btrim(ad)) as rn
  from public.photos where ad is not null and btrim(ad) <> ''
  group by 1, 2
)
update public.photos p set ad = c.ad
from c where c.rn = 1 and lower(btrim(p.ad)) = c.k and p.ad is distinct from c.ad;
alter table public.photos enable trigger photos_guard;
