-- busspotburgas · Задачи между админите
-- Един админ дава задача на друг (или на себе си). Изпълнителят пише докъде е стигнал и сменя състоянието.
-- Вижда се и се пипа само от админи с вход с код (is_admin()).

create table if not exists public.admin_tasks (
  id           bigint generated always as identity primary key,
  title        text not null check (char_length(title) between 2 and 140),
  body         text check (char_length(body) <= 2000),
  assignee_id  uuid not null references public.profiles(id) on delete cascade,
  created_by   uuid references public.profiles(id) on delete set null,
  status       text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  progress     smallint not null default 0 check (progress between 0 and 100),
  due_date     date,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  done_at      timestamptz
);
create index if not exists admin_tasks_assignee_idx on public.admin_tasks (assignee_id, status);

create table if not exists public.admin_task_updates (
  id          bigint generated always as identity primary key,
  task_id     bigint not null references public.admin_tasks(id) on delete cascade,
  author_id   uuid references public.profiles(id) on delete set null,
  body        text not null default '' check (char_length(body) <= 2000),
  status      text check (status in ('todo', 'doing', 'done')),
  progress    smallint check (progress between 0 and 100),
  created_at  timestamptz not null default now()
);
create index if not exists admin_task_updates_task_idx on public.admin_task_updates (task_id, created_at);

alter table public.admin_tasks enable row level security;
alter table public.admin_task_updates enable row level security;

drop policy if exists "admin_tasks_all" on public.admin_tasks;
create policy "admin_tasks_all" on public.admin_tasks for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "admin_task_updates_read" on public.admin_task_updates;
create policy "admin_task_updates_read" on public.admin_task_updates for select to authenticated
  using ((select public.is_admin()));
drop policy if exists "admin_task_updates_insert" on public.admin_task_updates;
create policy "admin_task_updates_insert" on public.admin_task_updates for insert to authenticated
  with check ((select public.is_admin()));

grant select, insert, update, delete on public.admin_tasks to authenticated;
grant select, insert on public.admin_task_updates to authenticated;
grant all on public.admin_tasks, public.admin_task_updates to service_role;

-- Пазач: кой е създал, само админ може да е изпълнител, кога е готова
create or replace function public.admin_tasks_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles where id = new.assignee_id and role = 'admin') then
    raise exception 'assignee_not_admin';
  end if;
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.created_at := now();
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  if new.status = 'done' then
    new.progress := 100;
    new.done_at := coalesce(case when tg_op = 'UPDATE' then old.done_at end, now());
  else
    new.done_at := null;
  end if;
  return new;
end;
$$;
revoke execute on function public.admin_tasks_guard() from public, anon, authenticated;
drop trigger if exists admin_tasks_guard on public.admin_tasks;
create trigger admin_tasks_guard before insert or update on public.admin_tasks
  for each row execute function public.admin_tasks_guard();

create or replace function public.admin_task_updates_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.author_id := coalesce(auth.uid(), new.author_id);
  new.created_at := now();
  return new;
end;
$$;
revoke execute on function public.admin_task_updates_guard() from public, anon, authenticated;
drop trigger if exists admin_task_updates_guard on public.admin_task_updates;
create trigger admin_task_updates_guard before insert on public.admin_task_updates
  for each row execute function public.admin_task_updates_guard();
