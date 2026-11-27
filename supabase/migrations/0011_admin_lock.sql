-- busspotburgas · Админ само за двата акаунта на собственика
-- Дори ако някой някак получи role = 'admin', базата не го признава за админ,
-- а и самото записване на role = 'admin' за друг акаунт е забранено.

create table if not exists public.admin_allowlist (
  id uuid primary key references public.profiles(id) on delete cascade,
  note text
);
alter table public.admin_allowlist enable row level security;
-- Никакви правила = никой през API не може да го чете или пише (само собственикът в SQL Editor)
revoke all on public.admin_allowlist from anon, authenticated;
grant all on public.admin_allowlist to service_role;

insert into public.admin_allowlist (id, note) values
  ('d13fbfec-7660-4356-bd97-1452bf00e059', 'Plamen'),
  ('222e9ab1-5661-4b55-ac85-627aadf7d178', 'Plamen 2')
on conflict (id) do nothing;

-- Админ = в списъка + роля admin + влязъл с код (2FA)
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt()->>'aal'), '') = 'aal2'
     and exists (
       select 1 from public.profiles p
       join public.admin_allowlist a on a.id = p.id
       where p.id = (select auth.uid()) and p.role = 'admin'
     );
$$;

-- Пазач: role = 'admin' може да има само акаунт от списъка
create or replace function public.profiles_admin_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'admin' and not exists (select 1 from public.admin_allowlist where id = new.id) then
    raise exception 'admin_not_allowed';
  end if;
  return new;
end;
$$;
revoke execute on function public.profiles_admin_guard() from public, anon, authenticated;

drop trigger if exists profiles_admin_guard on public.profiles;
create trigger profiles_admin_guard before insert or update of role on public.profiles
  for each row execute function public.profiles_admin_guard();

-- Ако някой друг вече е бил admin – става обикновен спотър
update public.profiles set role = 'spotter'
where role = 'admin' and id not in (select id from public.admin_allowlist);
