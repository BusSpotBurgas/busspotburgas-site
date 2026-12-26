-- busspotburgas · 🧯 „Какво се чупи“: грешките при хората, събрани по страница (само за админите)
-- Без имена, без IP и без профил: само страницата, текстът на грешката, видът телефон и колко пъти.
-- Пази се 30 дни. Безопасно е да се пусне повече от веднъж.

create table if not exists public.site_errors (
  id       bigint generated always as identity primary key,
  day      date not null,
  hash     text not null,                      -- еднаквите грешки на една страница са с еднакъв знак
  kind     text not null check (kind in ('page', 'script', 'server', 'map')),
  page     text not null,
  message  text not null,
  at       text not null default '',           -- файл и ред, за да се намери причината
  device   text not null default '',
  app      boolean not null default false,
  version  text not null default '',
  hits     int not null default 1,
  last_at  timestamptz not null default now(),
  unique (day, hash, device, app)
);
create index if not exists site_errors_hash_idx on public.site_errors (hash);

alter table public.site_errors enable row level security;
drop policy if exists "site_errors_admin" on public.site_errors;
create policy "site_errors_admin" on public.site_errors for select to authenticated using ((select public.is_admin()));
revoke all on public.site_errors from anon, authenticated;
grant select on public.site_errors to authenticated;
grant all on public.site_errors to service_role;

create or replace function public.report_error(p_kind text, p_page text, p_message text, p_at text, p_device text, p_app boolean, p_version text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  d date := (now() at time zone 'Europe/Sofia')::date;
  m text := coalesce(p_message, '');
  pg text := left(split_part(split_part(coalesce(p_page, ''), '?', 1), '#', 1), 120);
  h text;
begin
  if p_kind is null or p_kind not in ('page', 'script', 'server', 'map') then return; end if;
  -- в текста може да попадне нещо лично: имейл, знак на профил, дълъг номер, адрес с параметри
  m := left(m, 2000);
  m := regexp_replace(m, '[^\s@<>"'']+@[^\s@<>"'']+', '[имейл]', 'g');
  m := regexp_replace(m, '[0-9a-fA-F]{8}-[0-9a-fA-F-]{27}', '[id]', 'g');
  m := regexp_replace(m, '\?[^\s"'')]*', '', 'g');
  m := regexp_replace(m, '[0-9]+\.[0-9]{3,}', '[номер]', 'g'); -- координати
  m := regexp_replace(m, '[0-9]{6,}', '[номер]', 'g');
  m := left(btrim(regexp_replace(m, '\s+', ' ', 'g')), 300);
  pg := regexp_replace(pg, '[0-9a-fA-F]{8}-[0-9a-fA-F-]{27}', '[id]', 'g');
  if m = '' then return; end if;
  h := md5(p_kind || '|' || pg || '|' || m);
  delete from public.site_errors where day < d - 30;
  -- таван, за да не може някой да напълни базата
  if (select count(*) from public.site_errors where day = d) >= 400
     and not exists (select 1 from public.site_errors where day = d and hash = h and device = left(coalesce(p_device, ''), 60) and app = coalesce(p_app, false)) then return; end if;
  insert into public.site_errors as e (day, hash, kind, page, message, at, device, app, version)
  values (d, h, p_kind, pg, m, left(split_part(coalesce(p_at, ''), '?', 1), 160), left(coalesce(p_device, ''), 60), coalesce(p_app, false), left(coalesce(p_version, ''), 12))
  on conflict (day, hash, device, app) do update set hits = least(e.hits + 1, 100000), last_at = now(), at = excluded.at, version = excluded.version;
end; $$;
revoke all on function public.report_error(text, text, text, text, text, boolean, text) from public;
grant execute on function public.report_error(text, text, text, text, text, boolean, text) to anon, authenticated, service_role;

-- „Оправено“: маха грешката от списъка. Ако се случи пак, се появява наново.
create or replace function public.clear_site_error(p_hash text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  delete from public.site_errors where hash = p_hash;
end; $$;
revoke all on function public.clear_site_error(text) from public, anon;
grant execute on function public.clear_site_error(text) to authenticated;
