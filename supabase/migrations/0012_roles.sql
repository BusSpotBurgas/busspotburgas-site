-- busspotburgas · Роли: админът решава до какво има достъп всеки спотър.
-- Автопаркът и снимките са винаги отворени (виждат ги и гостите).
-- Разрешения: lines, rankings, signs, search, spotters, upload, comment, rate
-- Админите (само двата акаунта) имат всичко и не зависят от ролите.

create table if not exists public.roles (
  id          bigint generated always as identity primary key,
  name        text not null unique check (char_length(name) between 1 and 40),
  perms       text[] not null default '{}'
              check (perms <@ array['lines','rankings','signs','search','spotters','upload','comment','rate']::text[]),
  is_default  boolean not null default false,
  created_at  timestamptz not null default now()
);
-- Само една роля може да е по подразбиране
create unique index if not exists roles_one_default on public.roles (is_default) where is_default;

alter table public.roles enable row level security;
drop policy if exists "roles_read" on public.roles;
create policy "roles_read" on public.roles for select to authenticated using (true);
drop policy if exists "roles_admin" on public.roles;
create policy "roles_admin" on public.roles for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.roles from anon;
grant select, insert, update, delete on public.roles to authenticated;
grant all on public.roles to service_role;

-- Двете начални роли
insert into public.roles (name, perms, is_default)
values ('Пълен достъп', array['lines','rankings','signs','search','spotters','upload','comment','rate'], true)
on conflict (name) do nothing;
insert into public.roles (name, perms, is_default)
values ('Само автопарк', array[]::text[], false)
on conflict (name) do nothing;

-- Ролята на всеки спотър (спотърът сам НЕ може да я сменя – колоната не е в разрешените за него)
alter table public.profiles add column if not exists role_id bigint references public.roles(id) on delete set null;
update public.profiles set role_id = (select id from public.roles where is_default) where role_id is null;

-- Нов профил → ролята по подразбиране
create or replace function public.profiles_default_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role_id is null then
    new.role_id := (select id from public.roles where is_default limit 1);
  end if;
  return new;
end;
$$;
revoke execute on function public.profiles_default_role() from public, anon, authenticated;
drop trigger if exists profiles_default_role on public.profiles;
create trigger profiles_default_role before insert on public.profiles
  for each row execute function public.profiles_default_role();

-- Има ли влезлият спотър дадено разрешение? (админът – винаги)
create or replace function public.has_perm(p text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select public.is_admin())
      or exists (
        select 1 from public.profiles pr
        join public.roles r on r.id = coalesce(pr.role_id, (select id from public.roles where is_default limit 1))
        where pr.id = (select auth.uid()) and p = any (r.perms)
      );
$$;
revoke all on function public.has_perm(text) from public;
grant execute on function public.has_perm(text) to authenticated;

-- Базата също проверява: качване, коментари/харесвания, оценки
drop policy if exists "photos_insert_own" on public.photos;
create policy "photos_insert_own" on public.photos for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.has_perm('upload')));

drop policy if exists "comments_ins" on public.photo_comments;
create policy "comments_ins" on public.photo_comments for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.has_perm('comment')));

drop policy if exists "likes_own_ins" on public.photo_likes;
create policy "likes_own_ins" on public.photo_likes for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.has_perm('comment'))
              and exists (select 1 from public.photos p where p.id = photo_id and p.status = 'approved'));

drop policy if exists "ratings_own" on public.vehicle_ratings;
create policy "ratings_own" on public.vehicle_ratings for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.has_perm('rate')));
drop policy if exists "ratings_own_upd" on public.vehicle_ratings;
create policy "ratings_own_upd" on public.vehicle_ratings for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and (select public.has_perm('rate')));

-- Админът сменя ролята на спотър
create or replace function public.admin_set_user_role(p_user uuid, p_role bigint)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then return 'not_admin'; end if;
  if not exists (select 1 from public.roles where id = p_role) then return 'no_role'; end if;
  update public.profiles set role_id = p_role where id = p_user;
  return 'ok';
end;
$$;
revoke all on function public.admin_set_user_role(uuid, bigint) from public, anon;
grant execute on function public.admin_set_user_role(uuid, bigint) to authenticated;

-- Админът прави друга роля „по подразбиране“
create or replace function public.admin_set_default_role(p_role bigint)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then return 'not_admin'; end if;
  if not exists (select 1 from public.roles where id = p_role) then return 'no_role'; end if;
  update public.roles set is_default = false where is_default and id <> p_role;
  update public.roles set is_default = true where id = p_role;
  return 'ok';
end;
$$;
revoke all on function public.admin_set_default_role(bigint) from public, anon;
grant execute on function public.admin_set_default_role(bigint) to authenticated;

-- При изтриване на роля спотърите ѝ минават на ролята по подразбиране
create or replace function public.roles_before_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.is_default then raise exception 'cannot_delete_default'; end if;
  update public.profiles set role_id = (select id from public.roles where is_default limit 1) where role_id = old.id;
  return old;
end;
$$;
revoke execute on function public.roles_before_delete() from public, anon, authenticated;
drop trigger if exists roles_before_delete on public.roles;
create trigger roles_before_delete before delete on public.roles
  for each row execute function public.roles_before_delete();
