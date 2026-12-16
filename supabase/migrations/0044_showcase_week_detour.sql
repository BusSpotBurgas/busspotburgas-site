-- busspotburgas · 📌 витрина в профила, 🏅 снимка на седмицата, 🚧 линия по променен маршрут

-- ── 1. Витрина: до 3 закачени снимки най-отгоре в профила ──
alter table public.profiles add column if not exists pinned_photos uuid[] not null default '{}';

create or replace function public.pin_photo(p_photo uuid, p_on boolean)
returns uuid[] language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cur uuid[];
begin
  if uid is null then raise exception 'login'; end if;
  select pinned_photos into cur from public.profiles where id = uid;
  if p_on then
    if not exists (select 1 from public.photos where id = p_photo and user_id = uid and status = 'approved') then raise exception 'not_yours'; end if;
    if p_photo = any(cur) then return cur; end if;
    if cardinality(cur) >= 3 then raise exception 'full'; end if;
    cur := cur || p_photo;
  else
    cur := array_remove(cur, p_photo);
  end if;
  update public.profiles set pinned_photos = cur where id = uid;
  return cur;
end; $$;
revoke all on function public.pin_photo(uuid, boolean) from public, anon;
grant execute on function public.pin_photo(uuid, boolean) to authenticated;

-- ── 2. 🚧 Линия по променен маршрут (обход, ремонт, събитие) ──
alter table public.photos add column if not exists detour boolean not null default false;
alter table public.photos add column if not exists detour_note text check (detour_note is null or char_length(detour_note) <= 120);

-- ── 3. 🏅 Снимка на седмицата ──
create table if not exists public.potw_votes (
  week       date not null,                 -- понеделникът на седмицата
  user_id    uuid not null references public.profiles(id) on delete cascade,
  photo_id   uuid not null references public.photos(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (week, user_id)
);
create index if not exists potw_votes_photo_idx on public.potw_votes (week, photo_id);
create table if not exists public.weekly_awards (
  week        date primary key,
  photo_id    uuid references public.photos(id) on delete set null,
  user_id     uuid references public.profiles(id) on delete set null,
  votes       int not null default 0,
  decided_at  timestamptz not null default now()
);
alter table public.potw_votes enable row level security;
alter table public.weekly_awards enable row level security;
drop policy if exists "potw_votes_read" on public.potw_votes;
create policy "potw_votes_read" on public.potw_votes for select to anon, authenticated using (true);
drop policy if exists "weekly_awards_read" on public.weekly_awards;
create policy "weekly_awards_read" on public.weekly_awards for select to anon, authenticated using (true);
grant select on public.potw_votes, public.weekly_awards to anon, authenticated;
grant all on public.potw_votes, public.weekly_awards to service_role;

-- Понеделникът на текущата седмица (българско време)
create or replace function public.potw_week()
returns date language sql stable set search_path = '' as $$
  select date_trunc('week', now() at time zone 'Europe/Sofia')::date;
$$;
grant execute on function public.potw_week() to anon, authenticated;

-- Гласуване: за снимка, одобрена тази седмица; не за своя; 1 глас на седмица (може да се смени)
create or replace function public.vote_potw(p_photo uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  wk date := public.potw_week();
  p record;
begin
  if uid is null then raise exception 'login'; end if;
  if not exists (select 1 from public.profiles where id = uid and (approved or role = 'admin')) then raise exception 'not_approved'; end if;
  select id, user_id, coalesce(reviewed_at, created_at) as at into p from public.photos where id = p_photo and status = 'approved';
  if not found then raise exception 'not_candidate'; end if;
  if (p.at at time zone 'Europe/Sofia')::date < wk or (p.at at time zone 'Europe/Sofia')::date >= wk + 7 then raise exception 'not_candidate'; end if;
  if p.user_id = uid then raise exception 'own'; end if;
  insert into public.potw_votes (week, user_id, photo_id) values (wk, uid, p_photo)
    on conflict (week, user_id) do update set photo_id = excluded.photo_id, created_at = now();
  return 'ok';
end; $$;
revoke all on function public.vote_potw(uuid) from public, anon;
grant execute on function public.vote_potw(uuid) to authenticated;

-- Решаване на седмицата (нощната задача в понеделник; може и админът): +20 т. за автора
create or replace function public.decide_week(p_week date)
returns text language plpgsql security definer set search_path = '' as $$
declare
  win record;
  fleet text;
begin
  if not (public.is_admin() or coalesce((select auth.role()), '') = 'service_role') then raise exception 'not_allowed'; end if;
  if exists (select 1 from public.weekly_awards where week = p_week) then return 'already'; end if;
  select v.photo_id, p.user_id, count(*)::int as votes,
         (select count(*) from public.photo_likes l where l.photo_id = v.photo_id) as likes, min(p.created_at) as at
    into win
    from public.potw_votes v join public.photos p on p.id = v.photo_id and p.status = 'approved'
   where v.week = p_week
   group by v.photo_id, p.user_id
   order by votes desc, likes desc, at
   limit 1;
  if win.photo_id is null then return 'no_votes'; end if;
  insert into public.weekly_awards (week, photo_id, user_id, votes) values (p_week, win.photo_id, win.user_id, win.votes);
  if win.user_id is not null then
    perform public.award(win.user_id, 'photo_of_week', to_char(p_week, 'IYYY-"W"IW'), 20);
    select v.fleet_number into fleet from public.photos p join public.vehicles v on v.id = p.vehicle_id where p.id = win.photo_id;
    perform public.notify(win.user_id, 'photo_of_week', jsonb_build_object('photo', win.photo_id::text, 'fleet', fleet, 'count', win.votes));
  end if;
  return 'ok';
end; $$;
revoke all on function public.decide_week(date) from public, anon;
grant execute on function public.decide_week(date) to authenticated, service_role;
