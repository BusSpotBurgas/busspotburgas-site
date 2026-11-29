-- busspotburgas · Любими коли, дуел на снимки, аватар от своя снимка

-- ─────────────────────────────────────────────────────────────
-- Любими коли (⭐) – всеки вижда и пипа само своите
-- ─────────────────────────────────────────────────────────────
create table if not exists public.favorites (
  user_id     uuid   not null references public.profiles(id) on delete cascade,
  vehicle_id  bigint not null references public.vehicles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, vehicle_id)
);
alter table public.favorites enable row level security;
drop policy if exists "favorites_own_read" on public.favorites;
create policy "favorites_own_read" on public.favorites for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "favorites_own_ins" on public.favorites;
create policy "favorites_own_ins" on public.favorites for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "favorites_own_del" on public.favorites;
create policy "favorites_own_del" on public.favorites for delete to authenticated using (user_id = (select auth.uid()));
grant select, insert, delete on public.favorites to authenticated;
grant all on public.favorites to service_role;

-- ─────────────────────────────────────────────────────────────
-- Дуел на снимки: коя от двете е по-хубава
-- ─────────────────────────────────────────────────────────────
create table if not exists public.duel_votes (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  winner      uuid not null references public.photos(id) on delete cascade,
  loser       uuid not null references public.photos(id) on delete cascade,
  created_at  timestamptz not null default now(),
  check (winner <> loser)
);
-- Една и съща двойка – веднъж на човек
create unique index if not exists duel_votes_pair_idx on public.duel_votes (user_id, least(winner, loser), greatest(winner, loser));
create index if not exists duel_votes_created_idx on public.duel_votes (created_at);

alter table public.duel_votes enable row level security;
drop policy if exists "duel_own_read" on public.duel_votes;
create policy "duel_own_read" on public.duel_votes for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "duel_own_ins" on public.duel_votes;
create policy "duel_own_ins" on public.duel_votes for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.has_perm('rate')));
grant select, insert on public.duel_votes to authenticated;
grant all on public.duel_votes to service_role;

create or replace function public.duel_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.user_id := auth.uid();
  new.created_at := now();
  if (select count(*) from public.duel_votes where user_id = auth.uid() and created_at > now() - interval '1 day') >= 300 then
    raise exception 'rate_limit';
  end if;
  -- И двете снимки са одобрени и нито една не е твоя
  if (select count(*) from public.photos
      where id in (new.winner, new.loser) and status = 'approved' and user_id is distinct from auth.uid()) <> 2 then
    raise exception 'bad_duel';
  end if;
  return new;
end;
$$;
revoke execute on function public.duel_guard() from public, anon, authenticated;
drop trigger if exists duel_guard on public.duel_votes;
create trigger duel_guard before insert on public.duel_votes for each row execute function public.duel_guard();

-- Класиране от дуелите (от дата p_since); поне 3 дуела на снимка
create or replace function public.duel_top(p_since timestamptz, p_limit int default 20)
returns table (photo_id uuid, wins int, games int)
language sql
stable
security definer
set search_path = ''
as $$
  select x.photo_id, sum(x.win)::int, count(*)::int
  from (
    select winner as photo_id, 1 as win from public.duel_votes where created_at >= p_since
    union all
    select loser, 0 from public.duel_votes where created_at >= p_since
  ) x
  join public.photos p on p.id = x.photo_id and p.status = 'approved'
  group by x.photo_id
  having count(*) >= 3
  order by sum(x.win)::float / count(*) desc, count(*) desc
  limit least(greatest(p_limit, 1), 50);
$$;
revoke all on function public.duel_top(timestamptz, int) from public;
grant execute on function public.duel_top(timestamptz, int) to anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- Аватар: само от своята папка в „avatars“ или своя одобрена снимка
-- ─────────────────────────────────────────────────────────────
create or replace function public.profiles_avatar_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base constant text := 'https://bvuxzdncspcqlxfacogr.supabase.co/storage/v1/object/public/';
  pid text;
begin
  if auth.uid() is null or new.avatar_url is null or new.avatar_url is not distinct from old.avatar_url then
    return new;
  end if;
  if starts_with(new.avatar_url, base || 'avatars/' || new.id::text || '/') then
    return new;
  end if;
  pid := substring(new.avatar_url from '^' || base || 'photos-public/([0-9a-f-]{36})/thumb$');
  if pid is not null and exists (
    select 1 from public.photos where id = pid::uuid and user_id = new.id and status = 'approved'
  ) then
    return new;
  end if;
  raise exception 'bad_avatar';
end;
$$;
revoke execute on function public.profiles_avatar_guard() from public, anon, authenticated;
drop trigger if exists profiles_avatar_guard on public.profiles;
create trigger profiles_avatar_guard before update of avatar_url on public.profiles
  for each row execute function public.profiles_avatar_guard();

-- Ако снимката-аватар бъде изтрита или вече не е одобрена – махаме аватара
create or replace function public.photos_clear_avatar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' or new.status <> 'approved' then
    update public.profiles set avatar_url = null
    where avatar_url like '%/storage/v1/object/public/photos-public/' || old.id::text || '/thumb';
  end if;
  return null;
end;
$$;
revoke execute on function public.photos_clear_avatar() from public, anon, authenticated;
drop trigger if exists photos_clear_avatar on public.photos;
create trigger photos_clear_avatar after update of status or delete on public.photos
  for each row execute function public.photos_clear_avatar();
