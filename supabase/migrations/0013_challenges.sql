-- busspotburgas · Седмични предизвикателства (админът ги задава, точките се дават автоматично)
-- Брои се: различни коли от одобрените снимки на спотъра, качени в периода на предизвикателството.
-- Видове: vehicles (всякакви коли), model (модел = param), line (линия = param),
--         kind (снимка отвътре/кабина/депо = param), night (нощни снимки)

create table if not exists public.challenges (
  id          bigint generated always as identity primary key,
  title       text not null check (char_length(title) between 3 and 80),
  description text check (char_length(description) <= 300),
  kind        text not null check (kind in ('vehicles', 'model', 'line', 'kind', 'night')),
  param       text check (char_length(param) <= 40),
  target      int  not null check (target between 1 and 100),
  points      int  not null check (points between 1 and 1000),
  starts_on   date not null,
  ends_on     date not null,
  created_at  timestamptz not null default now(),
  check (ends_on >= starts_on)
);
create index if not exists challenges_dates_idx on public.challenges (starts_on, ends_on);

alter table public.challenges enable row level security;
drop policy if exists "challenges_read" on public.challenges;
create policy "challenges_read" on public.challenges for select to anon, authenticated using (true);
drop policy if exists "challenges_admin" on public.challenges;
create policy "challenges_admin" on public.challenges for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
grant select on public.challenges to anon, authenticated;
grant insert, update, delete on public.challenges to authenticated;
grant all on public.challenges to service_role;

-- Докъде е стигнал спотърът в едно предизвикателство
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

-- Моят напредък (за страницата „Предизвикателства“)
create or replace function public.my_challenges()
returns table (challenge_id bigint, done int)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, public.challenge_done((select auth.uid()), c)
  from public.challenges c
  where (select auth.uid()) is not null
    and c.ends_on >= (now() at time zone 'Europe/Sofia')::date - 30;
$$;
revoke all on function public.my_challenges() from public, anon;
grant execute on function public.my_challenges() to authenticated;

-- Проверка и награда: вика се при всяка одобрена снимка
create or replace function public.check_challenges(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.challenges;
begin
  if p_user is null then return; end if;
  for c in
    select * from public.challenges
    where (now() at time zone 'Europe/Sofia')::date between starts_on and ends_on + 1
  loop
    if public.challenge_done(p_user, c) >= c.target then
      perform public.award(p_user, 'challenge', c.id::text, c.points);  -- веднъж (unique)
    end if;
  end loop;
end;
$$;
revoke all on function public.check_challenges(uuid) from public, anon, authenticated;

create or replace function public.photos_challenges()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status <> 'approved') then
    perform public.check_challenges(new.user_id);
  end if;
  return new;
end;
$$;
revoke execute on function public.photos_challenges() from public, anon, authenticated;
drop trigger if exists photos_challenges on public.photos;
create trigger photos_challenges after insert or update of status on public.photos
  for each row execute function public.photos_challenges();
