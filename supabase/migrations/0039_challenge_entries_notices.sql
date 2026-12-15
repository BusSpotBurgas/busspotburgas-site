-- busspotburgas · Участие в предизвикателства при качване + съобщения от админа за целия сайт

-- ── 1. Участие: спотърът избира при качване в кои предизвикателства участва снимката ──
alter table public.photos add column if not exists challenge_ids bigint[] not null default '{}';
create index if not exists photos_challenge_ids_idx on public.photos using gin (challenge_ids);

-- Отделен пазач (не пипаме photos_guard): при качване – само активни предизвикателства, до 5;
-- след одобрение авторът не може да добавя участие (за да не се „нагласят“ точки).
create or replace function public.photos_challenge_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Europe/Sofia')::date;
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if tg_op = 'UPDATE' then
    if old.status = 'approved' then new.challenge_ids := old.challenge_ids; end if;
    return new;
  end if;
  new.challenge_ids := coalesce((
    select array_agg(c.id) from public.challenges c
    where c.id = any(new.challenge_ids) and today between c.starts_on and c.ends_on
  ), '{}');
  if cardinality(new.challenge_ids) > 5 then new.challenge_ids := new.challenge_ids[1:5]; end if;
  return new;
end; $$;
revoke execute on function public.photos_challenge_guard() from public, anon, authenticated;
drop trigger if exists photos_challenge_guard on public.photos;
create trigger photos_challenge_guard before insert or update on public.photos
  for each row execute function public.photos_challenge_guard();

-- Точки само за участниците: брои се снимка, отбелязана за предизвикателството.
-- Снимките отпреди това обновяване се броят както досега (за да не загуби никой напредък).
create or replace function public.challenge_done(p_user uuid, c public.challenges)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select count(distinct p.vehicle_id)::int
  from public.photos p
  join public.vehicles v on v.id = p.vehicle_id
  where p.user_id = p_user
    and p.status = 'approved'
    and (p.created_at at time zone 'Europe/Sofia')::date between c.starts_on and c.ends_on
    and (c.id = any(p.challenge_ids) or p.created_at < timestamptz '2026-12-16 00:00:00+02')
    and case c.kind
          when 'vehicles' then true
          when 'model'    then v.model_id = c.param
          when 'line'     then upper(replace(p.line, ' ', '')) = upper(replace(coalesce(c.param, ''), ' ', ''))
          when 'kind'     then p.kind::text = c.param
          when 'night'    then p.is_night
          else false
        end;
$$;
revoke all on function public.challenge_done(uuid, public.challenges) from public, anon, authenticated;

drop function if exists public.my_challenges();
create function public.my_challenges()
returns table (challenge_id bigint, done int, pending int)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id,
         public.challenge_done((select auth.uid()), c),
         (select count(distinct p.vehicle_id)::int
            from public.photos p
            join public.vehicles v on v.id = p.vehicle_id
           where p.user_id = (select auth.uid())
             and p.status = 'pending'
             and c.id = any(p.challenge_ids)
             and (p.created_at at time zone 'Europe/Sofia')::date between c.starts_on and c.ends_on
             and not exists (select 1 from public.photos a
                              where a.user_id = p.user_id and a.vehicle_id = p.vehicle_id and a.status = 'approved'
                                and c.id = any(a.challenge_ids)
                                and (a.created_at at time zone 'Europe/Sofia')::date between c.starts_on and c.ends_on)
             and case c.kind
                   when 'vehicles' then true
                   when 'model'    then v.model_id = c.param
                   when 'line'     then upper(replace(p.line, ' ', '')) = upper(replace(coalesce(c.param, ''), ' ', ''))
                   when 'kind'     then p.kind::text = c.param
                   when 'night'    then false
                   else false
                 end)
  from public.challenges c
  where (select auth.uid()) is not null
    and c.ends_on >= (now() at time zone 'Europe/Sofia')::date - 30;
$$;
revoke all on function public.my_challenges() from public, anon;
grant execute on function public.my_challenges() to authenticated;

-- ── 2. Съобщения за целия сайт (обновяване, новина, „Какво ново“) – пуска ги админът ──
create table if not exists public.site_notices (
  id             bigint generated always as identity primary key,
  kind           text not null default 'info' check (kind in ('maintenance', 'info', 'popup')),
  title          text not null check (char_length(title) between 2 and 120),
  body           text check (char_length(body) <= 500),
  link_url       text check (link_url is null or char_length(link_url) <= 300),
  link_label     text check (link_label is null or char_length(link_label) <= 40),
  starts_at      timestamptz not null default now(),
  ends_at        timestamptz not null,
  block_uploads  boolean not null default false,
  created_by     uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists site_notices_time_idx on public.site_notices (ends_at);

alter table public.site_notices enable row level security;
drop policy if exists "site_notices_read" on public.site_notices;
create policy "site_notices_read" on public.site_notices for select to anon, authenticated
  using (ends_at > now() or (select public.is_admin()));
drop policy if exists "site_notices_admin" on public.site_notices;
create policy "site_notices_admin" on public.site_notices for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
grant select on public.site_notices to anon, authenticated;
grant insert, update, delete on public.site_notices to authenticated;
grant all on public.site_notices to service_role;

create or replace function public.site_notices_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.created_by := coalesce(auth.uid(), new.created_by); new.created_at := now(); end if;
  return new;
end; $$;
revoke execute on function public.site_notices_guard() from public, anon, authenticated;
drop trigger if exists site_notices_guard on public.site_notices;
create trigger site_notices_guard before insert on public.site_notices
  for each row execute function public.site_notices_guard();

-- Докато тече обновяване със „спри качването“ – базата не приема нови снимки (освен от админ)
create or replace function public.photos_pause_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if exists (select 1 from public.site_notices where block_uploads and now() between starts_at and ends_at) then
    raise exception 'uploads_paused';
  end if;
  return new;
end; $$;
revoke execute on function public.photos_pause_guard() from public, anon, authenticated;
drop trigger if exists photos_pause_guard on public.photos;
create trigger photos_pause_guard before insert on public.photos
  for each row execute function public.photos_pause_guard();

-- Прозорецът „Сайтът е обновен!“ за обновяването от 15.12 (до 29.12)
insert into public.site_notices (kind, title, body, link_url, link_label, starts_at, ends_at)
select 'popup', '✨ Сайтът е обновен!',
       'Има нови неща: 🟢 онлайн статус, 📜 хроника на колите, 🏷 стикер с QR код, 🎁 подаръци за топ спотърите, 🎯 участие в предизвикателства при качване и още.',
       '/updates', 'Виж какво е новото →', now(), timestamptz '2026-12-29 23:59:00+02'
where not exists (select 1 from public.site_notices where kind = 'popup' and link_url = '/updates');
