-- busspotburgas · 👁 „Кой е оценил тази кола?“ – вижда се само с разрешение от админа
-- 1) Кой каква оценка е дал вече не се чете свободно: всеки вижда само своята, админът – всички.
--    Средните оценки (vehicle_rating_stats) остават за всички.
-- 2) Титулярят иска направо от админа. Другите питат админа или титуляря; ако титулярят е съгласен, решава админът.
-- 3) Админът дава 5/10/15/20 минути или завинаги. Минутите текат от първото отваряне, не от разрешението.
-- Безопасно е да се пусне повече от веднъж.

-- ── 1. Затваряне на личните оценки ──
drop policy if exists "ratings_read" on public.vehicle_ratings;
create policy "ratings_read" on public.vehicle_ratings for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
revoke select on public.vehicle_ratings from anon;
-- Изгледът показва само средни стойности и брой, без имена
alter view public.vehicle_rating_stats set (security_invoker = false);

-- ── 2. Исканията ──
create table if not exists public.rating_requests (
  id          bigint generated always as identity primary key,
  vehicle_id  bigint not null references public.vehicles(id) on update cascade on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  is_holder   boolean not null default false,
  status      text not null default 'open' check (status in ('holder', 'open', 'granted', 'refused')),
  agreed_by   uuid references public.profiles(id) on delete set null,
  minutes     int check (minutes in (5, 10, 15, 20)),   -- празно при 'granted' = завинаги
  expires_at  timestamptz,
  decided_at  timestamptz,
  created_at  timestamptz not null default now()
);
create unique index if not exists rating_requests_one_waiting on public.rating_requests (vehicle_id, user_id) where status in ('holder', 'open');
create index if not exists rating_requests_user_idx on public.rating_requests (user_id, vehicle_id, id desc);
create index if not exists rating_requests_status_idx on public.rating_requests (status, id desc);

alter table public.rating_requests enable row level security;
drop policy if exists "rating_requests_read" on public.rating_requests;
create policy "rating_requests_read" on public.rating_requests for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin())
         or (status = 'holder' and exists (select 1 from public.vehicle_holders h where h.vehicle_id = rating_requests.vehicle_id and h.user_id = (select auth.uid()))));
revoke all on public.rating_requests from anon, authenticated;
grant select on public.rating_requests to authenticated;
grant all on public.rating_requests to service_role;

-- Искане. Връща: open | holder | has | waiting | no_holder
create or replace function public.ask_rating_view(p_vehicle bigint, p_to text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  mine boolean;
  cur record;
  st text;
begin
  if uid is null then raise exception 'login'; end if;
  perform 1 from public.profiles where id = uid and (approved or role = 'admin') for update;
  if not found then raise exception 'not_approved'; end if;
  if not exists (select 1 from public.vehicles where id = p_vehicle) then raise exception 'not_found'; end if;
  mine := exists (select 1 from public.vehicle_holders where vehicle_id = p_vehicle and user_id = uid);
  st := case when p_to = 'holder' and not mine then 'holder' else 'open' end;
  if st = 'holder' and not exists (select 1 from public.vehicle_holders where vehicle_id = p_vehicle) then return 'no_holder'; end if;
  if exists (select 1 from public.rating_requests where vehicle_id = p_vehicle and user_id = uid and status = 'granted' and (expires_at is null or expires_at > now())) then return 'has'; end if;
  select * into cur from public.rating_requests where vehicle_id = p_vehicle and user_id = uid and status in ('holder', 'open');
  if found then
    -- титулярят не отговаря → същото искане отива при админа
    if cur.status = 'holder' and st = 'open' then
      update public.rating_requests set status = 'open', is_holder = mine where id = cur.id;
      return 'open';
    end if;
    return 'waiting';
  end if;
  if (select count(*) from public.rating_requests where user_id = uid and created_at > now() - interval '1 day') >= 10 then raise exception 'rate_limit'; end if;
  insert into public.rating_requests (vehicle_id, user_id, is_holder, status) values (p_vehicle, uid, mine, st);
  return st;
end; $$;

-- Титулярят отговаря: да → при админа, не → отказано. Връща кой е питал.
create or replace function public.answer_rating_request(p_id bigint, p_yes boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  if auth.uid() is null or p_yes is null then raise exception 'login'; end if;
  update public.rating_requests r
     set status = case when p_yes then 'open' else 'refused' end,
         agreed_by = case when p_yes then auth.uid() end,
         decided_at = case when p_yes then null else now() end
   where r.id = p_id and r.status = 'holder'
     and exists (select 1 from public.vehicle_holders h where h.vehicle_id = r.vehicle_id and h.user_id = auth.uid())
  returning r.user_id into who;
  if who is null then raise exception 'gone'; end if;
  return who;
end; $$;

-- Админът решава: '5' | '10' | '15' | '20' | 'forever' | 'no' (отказва или спира дадено разрешение). Връща кой е питал.
create or replace function public.decide_rating_request(p_id bigint, p_what text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  if p_what is null or p_what not in ('5', '10', '15', '20', 'forever', 'no') then raise exception 'bad'; end if;
  update public.rating_requests
     set status = case when p_what = 'no' then 'refused' else 'granted' end,
         minutes = case when p_what in ('no', 'forever') then null else p_what::int end,
         expires_at = null, decided_at = now()
   where id = p_id and (status in ('holder', 'open') or (status = 'granted' and p_what = 'no'))
  returning user_id into who;
  if who is null then raise exception 'gone'; end if;
  return who;
end; $$;

-- Кой е оценил. Първото отваряне пуска минутите. seconds_left е празно = без край.
create or replace function public.rating_voters(p_vehicle bigint)
returns table (name text, look int, comfort int, sound int, rated_at timestamptz, seconds_left int)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  g record;
  left_s int;
begin
  if uid is null then raise exception 'login'; end if;
  if not public.is_admin() then
    select * into g from public.rating_requests r
      where r.vehicle_id = p_vehicle and r.user_id = uid and r.status = 'granted' and (r.expires_at is null or r.expires_at > now())
      order by r.id desc limit 1 for update;
    if not found then raise exception 'no_access'; end if;
    if g.minutes is not null then
      if g.expires_at is null then
        update public.rating_requests r set expires_at = now() + make_interval(mins => g.minutes) where r.id = g.id returning r.expires_at into g.expires_at;
      end if;
      left_s := greatest(1, extract(epoch from g.expires_at - now())::int);
    end if;
  end if;
  return query
    select p.display_name, v.look::int, v.comfort::int, v.sound::int, v.updated_at, left_s
      from public.vehicle_ratings v join public.profiles p on p.id = v.user_id
     where v.vehicle_id = p_vehicle order by v.updated_at desc;
end; $$;

revoke all on function public.ask_rating_view(bigint, text), public.answer_rating_request(bigint, boolean),
  public.decide_rating_request(bigint, text), public.rating_voters(bigint) from public, anon;
grant execute on function public.ask_rating_view(bigint, text), public.answer_rating_request(bigint, boolean),
  public.decide_rating_request(bigint, text), public.rating_voters(bigint) to authenticated;
