-- busspotburgas · 📱 Кой отваря лайв картата и кой ползва сайта като приложение (само за админите) + брой непрочетени за иконата
-- Влезлите: по един ред на ден с името. Гостите: само обща бройка за деня, без нищо за човека.
-- Пази се 90 дни. Безопасно е да се пусне повече от веднъж.

create table if not exists public.app_usage (
  day        date not null,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  app        boolean not null,              -- true = отворен като приложение, false = в браузър
  map_opens  int not null default 0,
  map_at     timestamptz,
  last_at    timestamptz not null default now(),
  primary key (day, user_id, app)
);
create index if not exists app_usage_user_idx on public.app_usage (user_id);

create table if not exists public.app_usage_guests (
  day     date not null,
  app     boolean not null,
  visits  int not null default 0,
  maps    int not null default 0,
  primary key (day, app)
);

alter table public.app_usage enable row level security;
alter table public.app_usage_guests enable row level security;
drop policy if exists "app_usage_admin" on public.app_usage;
create policy "app_usage_admin" on public.app_usage for select to authenticated using ((select public.is_admin()));
drop policy if exists "app_usage_guests_admin" on public.app_usage_guests;
create policy "app_usage_guests_admin" on public.app_usage_guests for select to authenticated using ((select public.is_admin()));
revoke all on public.app_usage, public.app_usage_guests from anon, authenticated;
grant select on public.app_usage, public.app_usage_guests to authenticated;
grant all on public.app_usage, public.app_usage_guests to service_role;

create or replace function public.track_use(p_visit boolean, p_map boolean, p_app boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  d date := (now() at time zone 'Europe/Sofia')::date;
  v int := case when p_visit then 1 else 0 end;
  m int := case when p_map then 1 else 0 end;
begin
  if p_app is null or v + m = 0 then return; end if;
  if uid is null then
    insert into public.app_usage_guests as g (day, app, visits, maps) values (d, p_app, v, m)
    on conflict (day, app) do update set visits = least(g.visits + v, 1000000), maps = least(g.maps + m, 1000000);
  else
    if not exists (select 1 from public.profiles where id = uid) then return; end if;
    insert into public.app_usage as u (day, user_id, app, map_opens, map_at) values (d, uid, p_app, m, case when m = 1 then now() end)
    on conflict (day, user_id, app) do update set
      last_at = now(),
      -- едно отваряне на 5 минути, за да не се трупат презарежданията
      map_opens = u.map_opens + case when m = 1 and (u.map_at is null or u.map_at < now() - interval '5 minutes') then 1 else 0 end,
      map_at = case when m = 1 and (u.map_at is null or u.map_at < now() - interval '5 minutes') then now() else u.map_at end;
  end if;
  delete from public.app_usage where day < d - 90;
  delete from public.app_usage_guests where day < d - 90;
end; $$;
revoke all on function public.track_use(boolean, boolean, boolean) from public;
grant execute on function public.track_use(boolean, boolean, boolean) to anon, authenticated;

-- Непрочетените известия на няколко души наведнъж (за числото върху иконата)
create or replace function public.unread_counts(p_ids uuid[])
returns table (user_id uuid, n int) language sql stable security definer set search_path = '' as $$
  select x.user_id, count(*)::int from public.notifications x where x.user_id = any(p_ids) and x.read_at is null group by x.user_id;
$$;
revoke all on function public.unread_counts(uuid[]) from public, anon, authenticated;
grant execute on function public.unread_counts(uuid[]) to service_role;
