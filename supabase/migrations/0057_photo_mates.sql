-- busspotburgas · 🤝 „Снимахме заедно“: при качване авторът отбелязва с кого е бил
-- 1) До трима души на снимка. Името излиза чак когато човекът сам потвърди.
-- 2) Питат се след одобрението на снимката, за да могат да я видят.
-- 3) Всеки може по всяко време да се махне. Точките остават за автора.
-- Безопасно е да се пусне повече от веднъж.

create table if not exists public.photo_mates (
  id          bigint generated always as identity primary key,
  photo_id    uuid not null references public.photos(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  status      text not null default 'asked' check (status in ('asked', 'yes', 'no')),
  notified_at timestamptz,
  answered_at timestamptz,
  created_at  timestamptz not null default now(),
  unique (photo_id, user_id)
);
create index if not exists photo_mates_user_idx on public.photo_mates (user_id, status, id desc);

alter table public.photo_mates enable row level security;
drop policy if exists "photo_mates_read" on public.photo_mates;
create policy "photo_mates_read" on public.photo_mates for select to anon, authenticated
  using ((status = 'yes' and exists (select 1 from public.photos p where p.id = photo_id and p.status = 'approved'))
         or user_id = (select auth.uid())
         or exists (select 1 from public.photos p where p.id = photo_id and p.user_id = (select auth.uid()))
         or (select public.is_admin()));
revoke all on public.photo_mates from anon, authenticated;
grant select on public.photo_mates to anon, authenticated;
grant all on public.photo_mates to service_role;

-- Авторът отбелязва с кого е снимал. Непознати, себе си и неодобрени профили се пропускат. Връща колко са записани.
create or replace function public.tag_mates(p_photo uuid, p_users uuid[])
returns int language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  n int;
begin
  perform 1 from public.photos where id = p_photo and user_id = uid for update;
  if uid is null or not found then raise exception 'not_owner'; end if;
  insert into public.photo_mates (photo_id, user_id)
    select p_photo, p.id from public.profiles p
     where p.id = any (p_users) and p.id <> uid and p.display_name is not null and (p.approved or p.role = 'admin')
       and not exists (select 1 from public.photo_mates m where m.photo_id = p_photo and m.user_id = p.id)
     order by p.id
     limit greatest(0, 3 - (select count(*) from public.photo_mates where photo_id = p_photo));
  get diagnostics n = row_count;
  return n;
end; $$;

-- Отговорът на отбелязания: да или не. Може да се промени по-късно. Връща автора.
create or replace function public.answer_mate(p_photo uuid, p_yes boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  author uuid;
begin
  select user_id into author from public.photos where id = p_photo and status = 'approved';
  if not found then raise exception 'gone'; end if;
  update public.photo_mates set status = case when p_yes then 'yes' else 'no' end, answered_at = now()
   where photo_id = p_photo and user_id = auth.uid();
  if not found then raise exception 'gone'; end if;
  return author;
end; $$;

-- Авторът (или админ) маха отбелязан човек
create or replace function public.untag_mate(p_photo uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() and not exists (select 1 from public.photos where id = p_photo and user_id = auth.uid()) then raise exception 'not_owner'; end if;
  -- отказалият остава записан, за да не може да бъде питан отново
  delete from public.photo_mates where photo_id = p_photo and user_id = p_user and status <> 'no';
end; $$;

revoke all on function public.tag_mates(uuid, uuid[]) from public, anon;
revoke all on function public.answer_mate(uuid, boolean) from public, anon;
revoke all on function public.untag_mate(uuid, uuid) from public, anon;
grant execute on function public.tag_mates(uuid, uuid[]) to authenticated;
grant execute on function public.answer_mate(uuid, boolean) to authenticated;
grant execute on function public.untag_mate(uuid, uuid) to authenticated;
