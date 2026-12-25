-- busspotburgas · 🛤 Измисли своя линия: измислени линии и гласове „бих се возил/а“
-- Таблиците са затворени; всичко минава през функциите по-долу.

create table if not exists public.own_lines (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  number     text not null check (char_length(number) between 1 and 4),
  note       text check (char_length(note) <= 140),
  color      text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  model      text not null check (model ~ '^[a-z0-9]{1,8}$'),
  headway    int  not null check (headway between 3 and 120),
  stops      text[] not null check (array_length(stops, 1) between 2 and 60),
  km         numeric(5, 1) not null check (km between 0 and 200),
  minutes    int  not null check (minutes between 0 and 600),
  created_at timestamptz not null default now()
);
create index if not exists own_lines_user_idx on public.own_lines (user_id, created_at desc);

create table if not exists public.own_line_votes (
  line_id    bigint not null references public.own_lines(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  yes        boolean not null,
  created_at timestamptz not null default now(),
  primary key (line_id, user_id)
);
create index if not exists own_line_votes_user_idx on public.own_line_votes (user_id);

alter table public.own_lines enable row level security;
alter table public.own_line_votes enable row level security;
revoke all on public.own_lines, public.own_line_votes from anon, authenticated;
grant all on public.own_lines, public.own_line_votes to service_role;

-- Последните 60 линии с броя гласове и моя глас
create or replace function public.own_lines_list()
returns table (id bigint, number text, note text, color text, model text, headway int, stops text[], km numeric, minutes int,
               author text, mine boolean, yes int, no int, my_vote boolean)
language sql stable security definer set search_path = '' as $$
  select l.id, l.number, l.note, l.color, l.model, l.headway, l.stops, l.km, l.minutes,
         p.display_name, l.user_id = auth.uid(),
         (select count(*) from public.own_line_votes v where v.line_id = l.id and v.yes)::int,
         (select count(*) from public.own_line_votes v where v.line_id = l.id and not v.yes)::int,
         (select v.yes from public.own_line_votes v where v.line_id = l.id and v.user_id = auth.uid())
    from public.own_lines l join public.profiles p on p.id = l.user_id
   where auth.uid() is not null
   order by l.created_at desc limit 60;
$$;

-- Нова линия: само одобрени спотъри, до 5 на ден
create or replace function public.save_own_line(p_number text, p_note text, p_color text, p_model text, p_headway int, p_stops text[], p_km numeric, p_minutes int)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  new_id bigint;
begin
  if uid is null then raise exception 'login'; end if;
  perform 1 from public.profiles where id = uid and (approved or role = 'admin') for update;
  if not found then raise exception 'not_approved'; end if;
  if (select count(*) from public.own_lines where user_id = uid and created_at > now() - interval '1 day') >= 5 then raise exception 'rate_limit'; end if;
  if exists (select 1 from unnest(p_stops) s where s is null or char_length(s) > 20) then raise exception 'bad'; end if;
  insert into public.own_lines (user_id, number, note, color, model, headway, stops, km, minutes)
  values (uid, btrim(p_number), nullif(btrim(p_note), ''), p_color, p_model, p_headway, p_stops, p_km, p_minutes)
  returning id into new_id;
  return new_id;
end; $$;

-- Глас: да, не или null (маха гласа). За своята линия не се гласува.
create or replace function public.vote_own_line(p_id bigint, p_yes boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'login'; end if;
  if not exists (select 1 from public.profiles where id = uid and (approved or role = 'admin')) then raise exception 'not_approved'; end if;
  if not exists (select 1 from public.own_lines where id = p_id and user_id <> uid) then raise exception 'own'; end if;
  if p_yes is null then
    delete from public.own_line_votes where line_id = p_id and user_id = uid;
  else
    insert into public.own_line_votes (line_id, user_id, yes) values (p_id, uid, p_yes)
    on conflict (line_id, user_id) do update set yes = excluded.yes;
  end if;
end; $$;

-- Маха линия: авторът своята, админът всяка
create or replace function public.delete_own_line(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'login'; end if;
  delete from public.own_lines where id = p_id and (user_id = auth.uid() or public.is_admin());
end; $$;

revoke all on function public.own_lines_list() from public, anon;
revoke all on function public.save_own_line(text, text, text, text, int, text[], numeric, int) from public, anon;
revoke all on function public.vote_own_line(bigint, boolean) from public, anon;
revoke all on function public.delete_own_line(bigint) from public, anon;
grant execute on function public.own_lines_list(), public.save_own_line(text, text, text, text, int, text[], numeric, int),
  public.vote_own_line(bigint, boolean), public.delete_own_line(bigint) to authenticated;
