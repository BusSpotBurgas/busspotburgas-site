-- busspotburgas · Албуми, запазени снимки (❤️ „Запази“) и воден знак по избор.

-- ─────────────────────────────────────────────────────────────
-- Албуми: спотърът подрежда своите одобрени снимки. Всеки вижда албумите, пипа само авторът.
-- ─────────────────────────────────────────────────────────────
create table if not exists public.albums (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 60),
  created_at  timestamptz not null default now()
);
create index if not exists albums_user_idx on public.albums (user_id, created_at desc);

create table if not exists public.album_photos (
  album_id    bigint not null references public.albums(id) on delete cascade,
  photo_id    uuid   not null references public.photos(id) on delete cascade,
  added_at    timestamptz not null default now(),
  primary key (album_id, photo_id)
);
create index if not exists album_photos_photo_idx on public.album_photos (photo_id);

alter table public.albums enable row level security;
alter table public.album_photos enable row level security;

drop policy if exists "albums_read" on public.albums;
create policy "albums_read" on public.albums for select to anon, authenticated using (true);
drop policy if exists "albums_own" on public.albums;
create policy "albums_own" on public.albums for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "album_photos_read" on public.album_photos;
create policy "album_photos_read" on public.album_photos for select to anon, authenticated using (true);
-- В своя албум и само своя одобрена снимка
drop policy if exists "album_photos_own" on public.album_photos;
create policy "album_photos_own" on public.album_photos for all to authenticated
  using (exists (select 1 from public.albums a where a.id = album_id and a.user_id = (select auth.uid())))
  with check (
    exists (select 1 from public.albums a where a.id = album_id and a.user_id = (select auth.uid()))
    and exists (select 1 from public.photos p where p.id = photo_id and p.user_id = (select auth.uid()) and p.status = 'approved')
  );

grant select on public.albums, public.album_photos to anon, authenticated;
grant insert, update, delete on public.albums, public.album_photos to authenticated;
grant all on public.albums, public.album_photos to service_role;

-- ─────────────────────────────────────────────────────────────
-- Запазени снимки (❤️ „Запази“) – лични, никой друг не ги вижда
-- ─────────────────────────────────────────────────────────────
create table if not exists public.photo_saves (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  photo_id    uuid not null references public.photos(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, photo_id)
);
alter table public.photo_saves enable row level security;
drop policy if exists "photo_saves_own" on public.photo_saves;
create policy "photo_saves_own" on public.photo_saves for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, delete on public.photo_saves to authenticated;
grant all on public.photo_saves to service_role;

-- ─────────────────────────────────────────────────────────────
-- Воден знак: къде да е името на снимката и колко голямо
-- ─────────────────────────────────────────────────────────────
alter table public.profiles add column if not exists watermark_pos text not null default 'br'
  check (watermark_pos in ('br', 'bl', 'tr', 'tl'));
alter table public.profiles add column if not exists watermark_size text not null default 'm'
  check (watermark_size in ('s', 'm', 'l'));
grant update (watermark_pos, watermark_size) on public.profiles to authenticated;
