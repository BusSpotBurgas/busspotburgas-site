-- busspotburgas · 😍 Реакции: харесването може да е и 🔥 😮 😂 👏 (пуска се ПРЕДИ качването на новия код)
-- Всяка реакция пак се брои за едно харесване, затова гласуванията и класациите не се променят.
alter table public.photo_likes add column if not exists reaction text not null default 'heart';
alter table public.photo_likes drop constraint if exists photo_likes_reaction_ok;
alter table public.photo_likes add constraint photo_likes_reaction_ok check (reaction in ('heart', 'fire', 'wow', 'laugh', 'clap'));
drop policy if exists "likes_own_upd" on public.photo_likes;
create policy "likes_own_upd" on public.photo_likes for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (select public.has_perm('comment')));
revoke update on public.photo_likes from anon, authenticated;
grant update (reaction) on public.photo_likes to authenticated;
