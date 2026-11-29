-- busspotburgas · Дата на снимане, няколко автобуса на една снимка, обединени реклами

-- 1) Дата на снимане (само ден, без час – по избор на спотъра, предложена от снимката)
alter table public.photos add column if not exists shot_on date;
alter table public.photos drop constraint if exists photos_shot_on_check;
alter table public.photos add constraint photos_shot_on_check
  check (shot_on is null or shot_on >= date '2000-01-01'); -- „не в бъдещето“ проверява сайтът

-- 2) Още автобуси на снимката (освен главния) – номерата им, до 4
alter table public.photos add column if not exists also_fleet text[] not null default '{}';
alter table public.photos drop constraint if exists photos_also_fleet_check;
alter table public.photos add constraint photos_also_fleet_check check (cardinality(also_fleet) <= 4);
create index if not exists photos_also_fleet_idx on public.photos using gin (also_fleet);

-- 3) Една и съща реклама, писана различно (главни/малки букви, кавички, интервали) → една.
--    Взема се най-честият запис; „No ad“, „-“, „няма“ → „Без реклама“.
alter table public.photos disable trigger photos_guard;
update public.photos set ad = 'Без реклама'
  where lower(btrim(ad)) in ('no ad', 'noad', '-', '—', 'няма', 'няма реклама', 'без', 'none');
with keyed as (
  select id, btrim(ad) as ad,
         regexp_replace(lower(ad), '["''„“”″«»`[:space:]]', '', 'g') as k
  from public.photos where ad is not null and btrim(ad) <> ''
), best as (
  select distinct on (k) k, ad
  from (select k, ad, count(*) as n from keyed group by k, ad) x
  order by k, n desc, (ad ~ '["''„“”″«»`]') , length(ad), ad
)
update public.photos p set ad = b.ad
from keyed kk join best b on b.k = kk.k
where p.id = kk.id and p.ad is distinct from b.ad;
alter table public.photos enable trigger photos_guard;
