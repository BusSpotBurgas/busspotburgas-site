-- busspotburgas · Заявки за снимка
-- Спотър пише „Някой да снима 3921 с новата реклама“. Първата ОДОБРЕНА снимка на тази кола,
-- качена след заявката (и не от автора ѝ), я изпълнява: качилият взима +15 т., авторът – известие.

create table if not exists public.photo_requests (
  id            bigint generated always as identity primary key,
  vehicle_id    bigint not null references public.vehicles(id) on update cascade on delete cascade,
  user_id       uuid references public.profiles(id) on delete set null,
  text          text not null check (char_length(text) between 3 and 200),
  status        text not null default 'open' check (status in ('open', 'done', 'cancelled')),
  photo_id      uuid references public.photos(id) on delete set null,
  fulfilled_by  uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  done_at       timestamptz
);
create index if not exists photo_requests_open_idx on public.photo_requests (vehicle_id) where status = 'open';
create index if not exists photo_requests_created_idx on public.photo_requests (created_at desc);

alter table public.photo_requests enable row level security;
drop policy if exists "photo_requests_read" on public.photo_requests;
create policy "photo_requests_read" on public.photo_requests for select to anon, authenticated using (true);
drop policy if exists "photo_requests_insert" on public.photo_requests;
create policy "photo_requests_insert" on public.photo_requests for insert to authenticated
  with check (user_id = (select auth.uid()));
-- Отказ: авторът (или админ) може само да я откаже
drop policy if exists "photo_requests_cancel" on public.photo_requests;
create policy "photo_requests_cancel" on public.photo_requests for update to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()))
  with check (status = 'cancelled');
grant select on public.photo_requests to anon, authenticated;
grant insert, update (status) on public.photo_requests to authenticated;
grant all on public.photo_requests to service_role;

-- Пазач: одобрен профил с потвърден имейл, най-много 3 отворени заявки, без дубликат за същата кола
create or replace function public.photo_requests_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if tg_op = 'UPDATE' then
    if old.status <> 'open' then raise exception 'not_open'; end if;
    new.done_at := now();
    return new;
  end if;
  if uid is null then return new; end if;
  if not exists (select 1 from public.profiles where id = uid and (approved or role = 'admin')) then raise exception 'not_approved'; end if;
  new.user_id := uid;
  new.status := 'open';
  new.photo_id := null;
  new.fulfilled_by := null;
  new.done_at := null;
  new.created_at := now();
  if (select count(*) from public.photo_requests where user_id = uid and status = 'open') >= 3 then
    raise exception 'too_many';
  end if;
  if exists (select 1 from public.photo_requests where user_id = uid and vehicle_id = new.vehicle_id and status = 'open') then
    raise exception 'duplicate';
  end if;
  return new;
end; $$;
revoke execute on function public.photo_requests_guard() from public, anon, authenticated;
drop trigger if exists photo_requests_guard on public.photo_requests;
create trigger photo_requests_guard before insert or update on public.photo_requests
  for each row execute function public.photo_requests_guard();

-- При одобрена снимка: изпълнява отворените заявки за колата
create or replace function public.photos_fulfil_requests()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r record;
  fleet text;
begin
  if new.user_id is null or new.status <> 'approved' or (tg_op = 'UPDATE' and old.status = 'approved') then return new; end if;
  select fleet_number into fleet from public.vehicles where id = new.vehicle_id;
  for r in
    select id, user_id from public.photo_requests
    where vehicle_id = new.vehicle_id and status = 'open'
      and created_at < new.created_at
      and user_id is distinct from new.user_id
    for update
  loop
    update public.photo_requests set status = 'done', photo_id = new.id, fulfilled_by = new.user_id, done_at = now() where id = r.id;
    perform public.award(new.user_id, 'request', r.id::text, 15);
    perform public.notify(r.user_id, 'request_done', jsonb_build_object('fleet', fleet, 'photo', new.id::text));
    perform public.notify(new.user_id, 'request_bonus', jsonb_build_object('fleet', fleet, 'photo', new.id::text, 'count', 15));
  end loop;
  return new;
end; $$;
revoke execute on function public.photos_fulfil_requests() from public, anon, authenticated;
drop trigger if exists photos_fulfil_requests on public.photos;
create trigger photos_fulfil_requests after insert or update of status on public.photos
  for each row execute function public.photos_fulfil_requests();
