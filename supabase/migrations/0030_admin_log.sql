-- busspotburgas · Дневник на админите: всяка промяна, направена от админ, се записва автоматично.
-- Вижда се от админите, но НИКОЙ не може да го променя или трие (няма права за това, дори админ).

create table if not exists public.admin_log (
  id           bigint generated always as identity primary key,
  admin_id     uuid references public.profiles(id) on delete set null,
  admin_name   text,
  action       text not null,        -- insert / update / delete / login / news / delete_user …
  target_table text,
  target_id    text,
  details      jsonb not null default '{}',
  created_at   timestamptz not null default now()
);
create index if not exists admin_log_time_idx on public.admin_log (created_at desc);
create index if not exists admin_log_admin_idx on public.admin_log (admin_id, created_at desc);

alter table public.admin_log enable row level security;
drop policy if exists "admin_log_read" on public.admin_log;
create policy "admin_log_read" on public.admin_log for select to authenticated using ((select public.is_admin()));
revoke all on public.admin_log from anon, authenticated;
grant select on public.admin_log to authenticated;

-- Записът: кой админ, коя таблица, какво (при промяна – само променените полета „от → до“)
create or replace function public.log_admin_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  o jsonb;
  n jsonb;
  r jsonb;
  diff jsonb;
  ctx jsonb;
  tid text;
begin
  if uid is null or not public.is_admin() then return coalesce(new, old); end if;
  if tg_op <> 'INSERT' then o := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new); end if;
  r := coalesce(n, o);

  if tg_op = 'UPDATE' then
    select jsonb_object_agg(key, jsonb_build_object('from', o -> key, 'to', value)) into diff
    from jsonb_each(n)
    where (o -> key) is distinct from value and key not in ('updated_at', 'search');
    if diff is null then return new; end if;
  else
    diff := r - 'search';
  end if;

  -- за какво става дума (за да се чете лесно, без да се отваря нищо друго)
  ctx := jsonb_strip_nulls(jsonb_build_object(
    'fleet', coalesce(r ->> 'fleet_number',
                      (select v.fleet_number from public.vehicles v where v.id = nullif(r ->> 'vehicle_id', '')::bigint)),
    'name', coalesce(r ->> 'display_name', r ->> 'name', r ->> 'title'),
    'user', (select p.display_name from public.profiles p where p.id::text = coalesce(r ->> 'user_id', r ->> 'requester_id'))
  ));

  tid := coalesce(r ->> 'id', r ->> 'photo_id', r ->> 'vehicle_id', r ->> 'user_id');

  insert into public.admin_log (admin_id, admin_name, action, target_table, target_id, details)
  values (uid, (select display_name from public.profiles where id = uid), lower(tg_op), tg_table_name, tid,
          jsonb_build_object('changes', diff, 'about', ctx));
  return coalesce(new, old);
end;
$$;
revoke execute on function public.log_admin_change() from public, anon, authenticated;

-- Таблиците, които админите променят (без големи служебни таблици като разписанията и точките)
do $$
declare t text;
begin
  foreach t in array array[
    'photos', 'profiles', 'roles', 'vehicles', 'models', 'vehicle_holders', 'model_no_holder',
    'challenges', 'ideas', 'photo_comments', 'videos', 'reports', 'photo_claims', 'owner_elections',
    'monthly_awards', 'admin_messages', 'vehicle_descriptions', 'admin_allowlist', 'blocked_email_domains',
    'holder_invites'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists zz_admin_log on public.%I', t);
      execute format('create trigger zz_admin_log after insert or update or delete on public.%I
                      for each row execute function public.log_admin_change()', t);
    end if;
  end loop;
end $$;
