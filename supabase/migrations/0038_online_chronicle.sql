-- busspotburgas · Онлайн статус + хроника на колата + „без реклама“ при снимките

-- ── 1. Онлайн: кога спотърът е бил последно в сайта ──
alter table public.profiles add column if not exists last_seen_at timestamptz;

-- Спотърът отбелязва себе си (най-често веднъж на 2 минути, за да не пише постоянно)
create or replace function public.touch_seen()
returns void language sql security definer set search_path = '' as $$
  update public.profiles set last_seen_at = now()
  where id = auth.uid() and (last_seen_at is null or last_seen_at < now() - interval '2 minutes');
$$;
revoke execute on function public.touch_seen() from public, anon;
grant execute on function public.touch_seen() to authenticated;

-- ── 2. Хроника на колата: катастрофи, ремонти, боядисване, реклами… ──
create table if not exists public.vehicle_events (
  id           bigint generated always as identity primary key,
  vehicle_id   bigint not null references public.vehicles(id) on update cascade on delete cascade,
  event_date   date not null,
  kind         text not null check (kind in ('accident', 'repair', 'repaint', 'ad', 'route', 'other')),
  text         text not null check (char_length(text) between 3 and 300),
  -- връзка за потвърждение (новина, пост…) – по желание
  source_url   text check (source_url is null or (source_url ~* '^https?://' and char_length(source_url) <= 500)),
  user_id      uuid references public.profiles(id) on delete set null,
  status       text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by  uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index if not exists vehicle_events_vehicle_idx on public.vehicle_events (vehicle_id, event_date desc);
create index if not exists vehicle_events_pending_idx on public.vehicle_events (created_at) where status = 'pending';

alter table public.vehicle_events enable row level security;
drop policy if exists "vehicle_events_read" on public.vehicle_events;
create policy "vehicle_events_read" on public.vehicle_events for select to anon, authenticated
  using (status = 'approved' or user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "vehicle_events_insert" on public.vehicle_events;
create policy "vehicle_events_insert" on public.vehicle_events for insert to authenticated
  with check (true);  -- кой може – решава пазачът долу
drop policy if exists "vehicle_events_admin_update" on public.vehicle_events;
create policy "vehicle_events_admin_update" on public.vehicle_events for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "vehicle_events_delete" on public.vehicle_events;
create policy "vehicle_events_delete" on public.vehicle_events for delete to authenticated
  using ((select public.is_admin()) or (user_id = (select auth.uid()) and status = 'pending'));
grant select on public.vehicle_events to anon, authenticated;
grant insert, delete on public.vehicle_events to authenticated;
grant update (status, reviewed_by, event_date, kind, text, source_url) on public.vehicle_events to authenticated;
grant all on public.vehicle_events to service_role;

-- Пазач: пишат само титулярите на колата и админите; от титуляр → чака одобрение
create or replace function public.vehicle_events_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then return new; end if;  -- сървърът
  if tg_op = 'UPDATE' then
    new.user_id := old.user_id;
    new.vehicle_id := old.vehicle_id;
    new.created_at := old.created_at;
    new.reviewed_by := uid;
    return new;
  end if;
  new.user_id := uid;
  new.created_at := now();
  new.reviewed_by := null;
  if new.event_date > (now() at time zone 'Europe/Sofia')::date then raise exception 'future_date'; end if;
  if public.is_admin() then
    new.status := 'approved';
    new.reviewed_by := uid;
    return new;
  end if;
  if not exists (select 1 from public.vehicle_holders where vehicle_id = new.vehicle_id and user_id = uid) then
    raise exception 'not_holder';
  end if;
  if (select count(*) from public.vehicle_events where user_id = uid and created_at > now() - interval '1 day') >= 20 then
    raise exception 'rate_limit';
  end if;
  new.status := 'pending';
  return new;
end; $$;
revoke execute on function public.vehicle_events_guard() from public, anon, authenticated;
drop trigger if exists vehicle_events_guard on public.vehicle_events;
create trigger vehicle_events_guard before insert or update on public.vehicle_events
  for each row execute function public.vehicle_events_guard();

-- ── 3. Реклама: задължително или изрично „без реклама“ ──
alter table public.photos add column if not exists no_ad boolean not null default false;
-- Ръчно написаното „без реклама“ (и подобни) става отметката, а не реклама
update public.photos set no_ad = true, ad = null
  where lower(btrim(ad, ' .-–—"„“')) in ('без реклама', 'няма реклама', 'без', 'няма', 'no ad', 'none', '');
-- Досегашните снимки без написана реклама стават „без реклама“
update public.photos set no_ad = true where ad is null and not no_ad;
