-- busspotburgas · 👁 Гледания на снимката: колко души са я отворили. Числото го вижда само авторът.
-- Влезлите се броят по веднъж завинаги. За гостите се пази само обща бройка. Кой точно е гледал не се показва на никого.
-- Безопасно е да се пусне повече от веднъж.

create table if not exists public.photo_viewers (
  photo_id uuid not null references public.photos(id) on delete cascade,
  user_id  uuid not null references public.profiles(id) on delete cascade,
  primary key (photo_id, user_id)
);
create index if not exists photo_viewers_user_idx on public.photo_viewers (user_id);

create table if not exists public.photo_guest_views (
  photo_id uuid primary key references public.photos(id) on delete cascade,
  n        int not null default 0
);

alter table public.photo_viewers enable row level security;
alter table public.photo_guest_views enable row level security;
revoke all on public.photo_viewers, public.photo_guest_views from anon, authenticated;
grant all on public.photo_viewers, public.photo_guest_views to service_role;

create or replace function public.track_view(p_photo uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  author uuid;
begin
  select user_id into author from public.photos where id = p_photo and status = 'approved';
  if not found or author is null or author = uid then return; end if;
  if uid is null then
    insert into public.photo_guest_views as g (photo_id, n) values (p_photo, 1)
    on conflict (photo_id) do update set n = least(g.n + 1, 1000000);
  elsif exists (select 1 from public.profiles where id = uid) then
    insert into public.photo_viewers (photo_id, user_id) values (p_photo, uid) on conflict do nothing;
  end if;
end; $$;
revoke all on function public.track_view(uuid) from public;
grant execute on function public.track_view(uuid) to anon, authenticated;

-- Само за собствените снимки: {"<снимка>": брой}. Без снимка = всички мои.
create or replace function public.my_photo_views(p_photo uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(x.id, x.n), '{}'::jsonb) from (
    select p.id, (select count(*) from public.photo_viewers v where v.photo_id = p.id)
               + coalesce((select g.n from public.photo_guest_views g where g.photo_id = p.id), 0) as n
    from public.photos p
    where p.user_id = auth.uid() and p.status = 'approved' and (p_photo is null or p.id = p_photo)
  ) x;
$$;
revoke all on function public.my_photo_views(uuid) from public, anon;
grant execute on function public.my_photo_views(uuid) to authenticated;
