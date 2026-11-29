-- busspotburgas · Точка на картата за снимка (по избор – от спотъра при качване или от админа)
alter table public.photos add column if not exists lat double precision;
alter table public.photos add column if not exists lon double precision;
alter table public.photos drop constraint if exists photos_point_check;
alter table public.photos add constraint photos_point_check check (
  (lat is null and lon is null) or (lat between 41.2 and 44.3 and lon between 22.3 and 28.7));
