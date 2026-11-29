-- busspotburgas · Идеи за сайта
-- Всеки влязъл спотър праща идея; вижда само своите. Админът вижда всички, сменя статуса и отговаря.

create table if not exists public.ideas (
  id          bigint generated always as identity primary key,
  user_id     uuid references public.profiles(id) on delete set null,
  text        text not null check (char_length(text) between 5 and 500),
  status      text not null default 'new' check (status in ('new', 'planned', 'done', 'rejected')),
  admin_note  text check (char_length(admin_note) <= 300),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists ideas_user_idx on public.ideas (user_id, created_at desc);
create index if not exists ideas_status_idx on public.ideas (status, created_at desc);

alter table public.ideas enable row level security;
drop policy if exists "ideas_read" on public.ideas;
create policy "ideas_read" on public.ideas for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "ideas_insert" on public.ideas;
create policy "ideas_insert" on public.ideas for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "ideas_admin_update" on public.ideas;
create policy "ideas_admin_update" on public.ideas for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists "ideas_admin_delete" on public.ideas;
create policy "ideas_admin_delete" on public.ideas for delete to authenticated
  using ((select public.is_admin()));
grant select, insert, update, delete on public.ideas to authenticated;
grant all on public.ideas to service_role;

-- Защита: при нова идея статусът е винаги „new“, без бележка; лимит 5 идеи на ден.
-- При промяна от админ – само статус и бележка.
create or replace function public.ideas_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then return new; end if;  -- сървърът (service role)
  if tg_op = 'INSERT' then
    if (select count(*) from public.ideas where user_id = auth.uid() and created_at > now() - interval '1 day') >= 5 then
      raise exception 'rate_limit';
    end if;
    new.user_id := auth.uid();
    new.status := 'new';
    new.admin_note := null;
    new.created_at := now();
    new.updated_at := now();
  else
    new.id := old.id;
    new.user_id := old.user_id;
    new.text := old.text;
    new.created_at := old.created_at;
    new.updated_at := now();
  end if;
  return new;
end;
$$;
revoke execute on function public.ideas_guard() from public, anon, authenticated;
drop trigger if exists ideas_guard on public.ideas;
create trigger ideas_guard before insert or update on public.ideas
  for each row execute function public.ideas_guard();
