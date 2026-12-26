-- busspotburgas · 🗑 Кошче за снимки (30 дни) и 📅 насрочени новини
-- Безопасно е да се пусне повече от веднъж.

-- ═══ 1. КОШЧЕ ═══
-- Снимка в кошчето е със статус 'rejected' + ред тук. Затова изчезва от сайта, точките ѝ се махат,
-- а нощното почистване (daily.mts) я трие с файловете ѝ 30 дни след reviewed_at.
create table if not exists public.photo_trash (
  photo_id     uuid primary key references public.photos(id) on delete cascade,
  deleted_at   timestamptz not null default now(),
  deleted_by   uuid references public.profiles(id) on delete set null,
  reason       text not null check (char_length(reason) <= 40),
  note         text check (char_length(note) <= 300),
  was          jsonb not null,                       -- какво е било: статус, преглед, причина
  points       jsonb not null default '[]'::jsonb,   -- точките за снимката, с датите им
  avatar       text                                  -- ако е била снимка на профил
);
alter table public.photo_trash enable row level security;
drop policy if exists "photo_trash_admin" on public.photo_trash;
create policy "photo_trash_admin" on public.photo_trash for select to authenticated using ((select public.is_admin()));
revoke all on public.photo_trash from anon, authenticated;
grant select on public.photo_trash to authenticated;
grant all on public.photo_trash to service_role;

create or replace function public.photo_in_trash(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.photo_trash where photo_id = p_id);
$$;
revoke all on function public.photo_in_trash(uuid) from public;
grant execute on function public.photo_in_trash(uuid) to anon, authenticated, service_role;

-- Авторът не вижда снимката си, докато е в кошчето (иначе би могъл да я прати пак като „отказана“)
drop policy if exists "photos_read" on public.photos;
create policy "photos_read" on public.photos for select to anon, authenticated
  using (status = 'approved' or (user_id = (select auth.uid()) and not public.photo_in_trash(id)) or (select public.is_admin()));

create or replace function public.trash_photo(p_id uuid, p_reason text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  p record;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  select id, user_id, status, reviewed_at, reviewed_by, reject_reason, reject_note into p from public.photos where id = p_id for update;
  if not found then raise exception 'gone'; end if;
  if public.photo_in_trash(p_id) then raise exception 'gone'; end if;
  insert into public.photo_trash (photo_id, deleted_by, reason, note, was, points, avatar)
  values (
    p_id, auth.uid(), p_reason, nullif(btrim(p_note), ''),
    jsonb_build_object('status', p.status, 'reviewed_at', p.reviewed_at, 'reviewed_by', p.reviewed_by, 'reject_reason', p.reject_reason, 'reject_note', p.reject_note),
    coalesce((select jsonb_agg(jsonb_build_object('user_id', l.user_id, 'reason', l.reason, 'amount', l.amount, 'created_at', l.created_at))
                from public.points_ledger l
               where l.ref = p_id::text and (l.reason in ('photo', 'first_photo', 'rare_vehicle') or l.reason like 'bonus_%')), '[]'::jsonb),
    (select avatar_url from public.profiles where id = p.user_id and avatar_url like '%/' || p_id::text || '/thumb')
  );
  update public.photos set status = 'rejected', reviewed_at = now(), reviewed_by = auth.uid() where id = p_id;
end; $$;

-- Връща снимката точно каквато е била. Връща автора.
create or replace function public.restore_photo(p_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  t record;
  who uuid;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  delete from public.photo_trash where photo_id = p_id returning * into t;
  if not found then raise exception 'gone'; end if;
  -- първо старите точки със старите дати: така не се дават втори път и не влизат в днешната класация
  insert into public.points_ledger (user_id, reason, ref, amount, created_at)
    select (x->>'user_id')::uuid, x->>'reason', p_id::text, (x->>'amount')::int, (x->>'created_at')::timestamptz
      from jsonb_array_elements(t.points) x
      join public.profiles pr on pr.id = (x->>'user_id')::uuid
  on conflict (user_id, reason, ref) do nothing;
  update public.photos set
    status = case t.was->>'status' when 'approved' then 'approved'::public.photo_status when 'pending' then 'pending' else 'rejected' end,
    reviewed_at = (t.was->>'reviewed_at')::timestamptz, reviewed_by = (select id from public.profiles where id = (t.was->>'reviewed_by')::uuid),
    reject_reason = t.was->>'reject_reason', reject_note = t.was->>'reject_note'
   where id = p_id returning user_id into who;
  if t.avatar is not null then update public.profiles set avatar_url = t.avatar where id = who and avatar_url is null; end if;
  return who;
end; $$;
revoke all on function public.trash_photo(uuid, text, text), public.restore_photo(uuid) from public, anon;
grant execute on function public.trash_photo(uuid, text, text), public.restore_photo(uuid) to authenticated;

-- ═══ 2. НАСРОЧЕНИ НОВИНИ ═══
create table if not exists public.scheduled_news (
  id          bigint generated always as identity primary key,
  text        text not null check (char_length(text) between 3 and 300),
  send_at     timestamptz not null,
  status      text not null default 'waiting' check (status in ('waiting', 'sent', 'cancelled')),
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  sent_count  int
);
create index if not exists scheduled_news_due_idx on public.scheduled_news (send_at) where status = 'waiting';
alter table public.scheduled_news enable row level security;
drop policy if exists "scheduled_news_admin" on public.scheduled_news;
create policy "scheduled_news_admin" on public.scheduled_news for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.scheduled_news from anon, authenticated;
grant select on public.scheduled_news to authenticated;
grant insert (text, send_at, created_by) on public.scheduled_news to authenticated;
grant update (status) on public.scheduled_news to authenticated;
grant all on public.scheduled_news to service_role;

-- Изпраща чакащите, чийто час е дошъл. Всяка новина излиза точно веднъж (заключване на реда).
-- Връща изпратените, за да ги прати сайтът и като push на телефоните.
create or replace function public.send_due_news()
returns table (id bigint, text text) language plpgsql security definer set search_path = '' as $$
declare
  n record;
  c int;
begin
  for n in select s.id, s.text from public.scheduled_news s where s.status = 'waiting' and s.send_at <= now() order by s.send_at for update skip locked loop
    insert into public.notifications (user_id, type, data) select p.id, 'news', jsonb_build_object('text', n.text) from public.profiles p;
    get diagnostics c = row_count;
    update public.scheduled_news s set status = 'sent', sent_at = now(), sent_count = c where s.id = n.id;
    id := n.id; text := n.text; return next;
  end loop;
end; $$;
revoke all on function public.send_due_news() from public, anon, authenticated;
grant execute on function public.send_due_news() to service_role;
