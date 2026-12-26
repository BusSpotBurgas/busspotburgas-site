-- busspotburgas · 👀 „Погледнете пак“: спотърът иска втори поглед за отказана снимка
-- 1) По веднъж за всяка снимка, само за своя и само докато е отказана.
-- 2) Решава друг админ, не този, който я е отказал. Ако друг админ няма, решава същият.
-- 3) Ако междувременно снимката бъде поправена, изпратена пак или одобрена, молбата се затваря сама.
-- Пуска се след 0053 (кошчето). Безопасно е да се пусне повече от веднъж.

create table if not exists public.photo_appeals (
  photo_id    uuid primary key references public.photos(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  text        text not null check (char_length(text) between 5 and 300),
  status      text not null default 'open' check (status in ('open', 'accepted', 'refused', 'closed')),
  rejected_by uuid references public.profiles(id) on delete set null,
  decided_by  uuid references public.profiles(id) on delete set null,
  decided_at  timestamptz,
  note        text check (char_length(note) <= 300),
  created_at  timestamptz not null default now()
);
create index if not exists photo_appeals_open_idx on public.photo_appeals (created_at) where status = 'open';
create index if not exists photo_appeals_user_idx on public.photo_appeals (user_id);

alter table public.photo_appeals enable row level security;
drop policy if exists "photo_appeals_read" on public.photo_appeals;
create policy "photo_appeals_read" on public.photo_appeals for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
revoke all on public.photo_appeals from anon, authenticated;
grant select on public.photo_appeals to authenticated;
grant all on public.photo_appeals to service_role;

-- Молбата. Записва се и кой е отказал снимката, за да не решава той.
create or replace function public.ask_second_look(p_photo uuid, p_text text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  t text := btrim(regexp_replace(coalesce(p_text, ''), '\s+', ' ', 'g'));
  p record;
begin
  if uid is null then raise exception 'login'; end if;
  if char_length(t) not between 5 and 300 then raise exception 'text'; end if;
  select user_id, status, reviewed_by into p from public.photos where id = p_photo for update;
  if not found or p.user_id is distinct from uid or public.photo_in_trash(p_photo) then raise exception 'not_found'; end if;
  if p.status <> 'rejected' then raise exception 'not_rejected'; end if;
  insert into public.photo_appeals (photo_id, user_id, text, rejected_by) values (p_photo, uid, t, p.reviewed_by)
    on conflict (photo_id) do nothing;
  if not found then raise exception 'already'; end if;
end; $$;

-- Решението на админа: да → снимката се одобрява, не → остава отказана. Връща автора.
create or replace function public.judge_second_look(p_photo uuid, p_yes boolean, p_note text, p_night boolean, p_rain boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  a record;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  -- първо снимката, после молбата: същият ред като при тригера, за да не се чакат взаимно
  perform 1 from public.photos where id = p_photo and status = 'rejected' for update;
  if not found or public.photo_in_trash(p_photo) then raise exception 'gone'; end if;
  select user_id, rejected_by into a from public.photo_appeals where photo_id = p_photo and status = 'open' for update;
  if not found then raise exception 'gone'; end if;
  if a.rejected_by = uid and exists (select 1 from public.profiles where role = 'admin' and id <> uid) then raise exception 'same_admin'; end if;
  update public.photo_appeals
     set status = case when p_yes then 'accepted' else 'refused' end, decided_by = uid, decided_at = now(),
         note = nullif(left(btrim(coalesce(p_note, '')), 300), '')
   where photo_id = p_photo;
  if p_yes then
    update public.photos
       set status = 'approved', reviewed_at = now(), reviewed_by = uid, reject_reason = null, reject_note = null,
           is_night = coalesce(p_night, false), is_rain = coalesce(p_rain, false)
     where id = p_photo;
  end if;
  return a.user_id;
end; $$;

-- Снимката вече не е отказана (поправена и пратена пак, или одобрена) → чакащата молба се затваря
create or replace function public.close_photo_appeal()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.photo_appeals set status = 'closed', decided_at = now() where photo_id = new.id and status = 'open';
  return null;
end; $$;
drop trigger if exists photos_close_appeal on public.photos;
create trigger photos_close_appeal after update of status on public.photos
  for each row when (old.status = 'rejected' and new.status <> 'rejected') execute function public.close_photo_appeal();

revoke all on function public.ask_second_look(uuid, text) from public, anon;
revoke all on function public.judge_second_look(uuid, boolean, text, boolean, boolean) from public, anon;
revoke all on function public.close_photo_appeal() from public, anon, authenticated;
grant execute on function public.ask_second_look(uuid, text) to authenticated;
grant execute on function public.judge_second_look(uuid, boolean, text, boolean, boolean) to authenticated;

-- Решенията влизат и в дневника на админите
drop trigger if exists zz_admin_log on public.photo_appeals;
create trigger zz_admin_log after update on public.photo_appeals for each row execute function public.log_admin_change();
