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
