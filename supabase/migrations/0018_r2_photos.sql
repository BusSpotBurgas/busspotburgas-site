-- busspotburgas · Снимките се местят в Cloudflare R2
-- Аватарът „от моя снимка“ вече може да е и от R2 (публичния адрес на кофата busspot-photos).

create or replace function public.profiles_avatar_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base constant text := 'https://bvuxzdncspcqlxfacogr.supabase.co/storage/v1/object/public/';
  r2   constant text := 'https://pub-b888089ba53c4bddb6e16c44c1ee7cf3.r2.dev/';
  pid text;
begin
  if auth.uid() is null or new.avatar_url is null or new.avatar_url is not distinct from old.avatar_url then
    return new;
  end if;
  if starts_with(new.avatar_url, base || 'avatars/' || new.id::text || '/') then
    return new;
  end if;
  pid := coalesce(
    substring(new.avatar_url from '^' || base || 'photos-public/([0-9a-f-]{36})/thumb$'),
    substring(new.avatar_url from '^' || r2 || '([0-9a-f-]{36})/thumb$')
  );
  if pid is not null and exists (
    select 1 from public.photos where id = pid::uuid and user_id = new.id and status = 'approved'
  ) then
    return new;
  end if;
  raise exception 'bad_avatar';
end;
$$;
revoke execute on function public.profiles_avatar_guard() from public, anon, authenticated;

-- Снимката-аватар е изтрита или вече не е одобрена → махаме аватара (и за адресите в R2)
create or replace function public.photos_clear_avatar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' or new.status <> 'approved' then
    update public.profiles set avatar_url = null
    where avatar_url like '%/' || old.id::text || '/thumb';
  end if;
  return null;
end;
$$;
revoke execute on function public.photos_clear_avatar() from public, anon, authenticated;

-- Аватарите, които сочат към старото място на снимките, сочат към R2
update public.profiles
set avatar_url = 'https://pub-b888089ba53c4bddb6e16c44c1ee7cf3.r2.dev/' ||
  substring(avatar_url from '/photos-public/([0-9a-f-]{36}/thumb)$')
where avatar_url ~ '^https://bvuxzdncspcqlxfacogr\.supabase\.co/storage/v1/object/public/photos-public/[0-9a-f-]{36}/thumb$';
