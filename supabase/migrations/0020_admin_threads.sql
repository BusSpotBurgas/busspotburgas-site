-- busspotburgas · Разговори админ ↔ спотър
-- Админът пише на спотър; спотърът може да ОТГОВОРИ (но не и да започне разговор). Спотърите не си пишат помежду си.

create table if not exists public.admin_messages (
  id               bigint generated always as identity primary key,
  user_id          uuid not null references public.profiles(id) on delete cascade,  -- спотърът (разговорът е негов)
  from_admin       boolean not null,
  author_id        uuid references public.profiles(id) on delete set null,
  body             text not null check (char_length(body) between 1 and 1000),
  created_at       timestamptz not null default now(),
  read_by_user_at  timestamptz,
  read_by_admin_at timestamptz
);
create index if not exists admin_messages_thread_idx on public.admin_messages (user_id, created_at);

alter table public.admin_messages enable row level security;
drop policy if exists "admin_messages_read" on public.admin_messages;
create policy "admin_messages_read" on public.admin_messages for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "admin_messages_insert" on public.admin_messages;
create policy "admin_messages_insert" on public.admin_messages for insert to authenticated
  with check (user_id = (select auth.uid()) or (select public.is_admin()));
grant select, insert on public.admin_messages to authenticated;
grant all on public.admin_messages to service_role;

-- Защита: кой пише, от чие име и колко често
create or replace function public.admin_messages_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then return new; end if;   -- сървърът
  new.author_id := uid;
  new.created_at := now();
  new.read_by_user_at := null;
  new.read_by_admin_at := null;
  if public.is_admin() and new.user_id <> uid then
    new.from_admin := true;
    new.read_by_admin_at := now();
    return new;
  end if;
  -- Спотър: само в своя разговор, само като отговор и не повече от 20 на час
  if new.user_id <> uid then raise exception 'not_allowed'; end if;
  if not exists (select 1 from public.admin_messages where user_id = uid and from_admin) then
    raise exception 'no_thread';
  end if;
  if (select count(*) from public.admin_messages where user_id = uid and not from_admin and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'rate_limit';
  end if;
  new.from_admin := false;
  new.read_by_user_at := now();
  return new;
end;
$$;
revoke execute on function public.admin_messages_guard() from public, anon, authenticated;
drop trigger if exists admin_messages_guard on public.admin_messages;
create trigger admin_messages_guard before insert on public.admin_messages
  for each row execute function public.admin_messages_guard();

-- Прочетено: спотърът отбелязва писмата на админа, админът – отговорите на спотъра
create or replace function public.mark_thread_read(p_user uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then return; end if;
  if p_user is not null and public.is_admin() then
    update public.admin_messages set read_by_admin_at = now() where user_id = p_user and not from_admin and read_by_admin_at is null;
  else
    update public.admin_messages set read_by_user_at = now() where user_id = uid and from_admin and read_by_user_at is null;
  end if;
end;
$$;
revoke all on function public.mark_thread_read(uuid) from public, anon;
grant execute on function public.mark_thread_read(uuid) to authenticated;
