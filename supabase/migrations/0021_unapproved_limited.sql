-- busspotburgas · Неодобрен профил = само автопарк
-- Докато админът не одобри профила, важат разрешенията на ролята „Само автопарк“ (не тези на собствената роля).
-- След одобрение – автоматично собствената роля (Пълен достъп / От друг град / …). Админите – винаги всичко.

create or replace function public.has_perm(p text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select public.is_admin())
      or exists (
        select 1 from public.profiles pr
        join public.roles r on r.id = case
          when pr.approved then coalesce(pr.role_id, (select id from public.roles where is_default limit 1))
          else (select id from public.roles where name = 'Само автопарк' limit 1)
        end
        where pr.id = (select auth.uid()) and p = any (r.perms)
      );
$$;
revoke all on function public.has_perm(text) from public;
grant execute on function public.has_perm(text) to authenticated;
