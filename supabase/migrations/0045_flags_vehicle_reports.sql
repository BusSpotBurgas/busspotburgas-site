-- busspotburgas · 🎨 нова реклама, 🛠 авария/буксир при качване, ⚠️ сигнали за грешни данни на кола

-- ── 1. Отметки при качване ──
alter table public.photos add column if not exists new_ad boolean not null default false;
alter table public.photos add column if not exists breakdown boolean not null default false;
alter table public.photos add column if not exists breakdown_note text check (breakdown_note is null or char_length(breakdown_note) <= 120);

-- ── 2. Сигнали за грешни данни на кола (година, модел, гараж…) ──
create table if not exists public.vehicle_reports (
  id          bigint generated always as identity primary key,
  vehicle_id  bigint not null references public.vehicles(id) on update cascade on delete cascade,
  user_id     uuid references public.profiles(id) on delete set null,
  field       text not null check (field in ('model', 'year', 'reg', 'garage', 'status', 'since', 'tech', 'other')),
  text        text not null check (char_length(text) between 3 and 300),
  status      text not null default 'open' check (status in ('open', 'done', 'rejected')),
  admin_note  text check (char_length(admin_note) <= 200),
  created_at  timestamptz not null default now(),
  done_at     timestamptz
);
create index if not exists vehicle_reports_open_idx on public.vehicle_reports (created_at) where status = 'open';

alter table public.vehicle_reports enable row level security;
drop policy if exists "vehicle_reports_read" on public.vehicle_reports;
create policy "vehicle_reports_read" on public.vehicle_reports for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "vehicle_reports_insert" on public.vehicle_reports;
create policy "vehicle_reports_insert" on public.vehicle_reports for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "vehicle_reports_admin" on public.vehicle_reports;
create policy "vehicle_reports_admin" on public.vehicle_reports for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
grant select, insert on public.vehicle_reports to authenticated;
grant update (status, admin_note, done_at) on public.vehicle_reports to authenticated;
grant all on public.vehicle_reports to service_role;

-- Пазач: само одобрени профили, до 10 сигнала на ден
create or replace function public.vehicle_reports_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then return new; end if;
  if tg_op = 'UPDATE' then
    new.user_id := old.user_id; new.vehicle_id := old.vehicle_id; new.created_at := old.created_at;
    new.done_at := case when new.status = 'open' then null else now() end;
    return new;
  end if;
  if not exists (select 1 from public.profiles where id = uid and (approved or role = 'admin')) then raise exception 'not_approved'; end if;
  if (select count(*) from public.vehicle_reports where user_id = uid and created_at > now() - interval '1 day') >= 10 then raise exception 'rate_limit'; end if;
  new.user_id := uid; new.status := 'open'; new.created_at := now(); new.done_at := null; new.admin_note := null;
  return new;
end; $$;
revoke execute on function public.vehicle_reports_guard() from public, anon, authenticated;
drop trigger if exists vehicle_reports_guard on public.vehicle_reports;
create trigger vehicle_reports_guard before insert or update on public.vehicle_reports
  for each row execute function public.vehicle_reports_guard();
