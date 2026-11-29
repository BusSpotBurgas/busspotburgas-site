-- busspotburgas · Спирки с координати (за картата на снимките)
-- Пълнят се от scripts/import-livetransport.mjs. Всички четат; пише само сървърът.

create table if not exists public.transit_stops (
  id    text primary key check (char_length(id) between 1 and 20),
  name  text not null check (char_length(name) between 1 and 80),
  lat   double precision not null check (lat between -90 and 90),
  lon   double precision not null check (lon between -180 and 180)
);
create index if not exists transit_stops_name_idx on public.transit_stops (lower(name));

alter table public.transit_stops enable row level security;
drop policy if exists "transit_stops_read" on public.transit_stops;
create policy "transit_stops_read" on public.transit_stops for select to anon, authenticated using (true);
grant select on public.transit_stops to anon, authenticated;
grant all on public.transit_stops to service_role;
