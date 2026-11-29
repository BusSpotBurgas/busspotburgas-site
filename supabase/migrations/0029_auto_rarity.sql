-- busspotburgas · Рядкостта вече не е оценка на спотърите – сайтът я смята сам от снимките.
-- Звездичките за рядкост се махат: колоната остава (старите оценки не се губят), но не е задължителна
-- и не влиза в общата оценка (тя е от външен вид, комфорт и звук).

alter table public.vehicle_ratings alter column rarity drop not null;

create or replace view public.vehicle_rating_stats
with (security_invoker = true) as
select vehicle_id, count(*) as votes,
       round(avg(look), 2) as look, round(avg(comfort), 2) as comfort,
       round(avg(sound), 2) as sound, round(avg(rarity), 2) as rarity,
       round(avg((look + comfort + sound) / 3.0), 2) as overall
from public.vehicle_ratings group by vehicle_id;
grant select on public.vehicle_rating_stats to anon, authenticated;
