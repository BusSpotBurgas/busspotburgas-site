-- busspotburgas · ⚡ Всички бройки за „Нужда от внимание“ с ЕДНА заявка (досега 13 отделни)
-- Пуска се ПРЕДИ качването на новия код. Вика се само от сървъра (секретния ключ) след проверка за админ.
create or replace function public.admin_counts(p_user uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'photos',       (select count(*) from public.photos where status = 'pending'),
    'users',        (select count(*) from public.profiles where approved = false and role <> 'admin'),
    'messages',     (select count(*) from public.admin_messages where from_admin = false and read_by_admin_at is null),
    'claims',       (select count(*) from public.photo_claims where resolved = false),
    'comments',     (select count(*) from public.photo_comments where status = 'pending'),
    'videos',       (select count(*) from public.videos where status = 'pending'),
    'reports',      (select count(*) from public.reports where resolved = false),
    'ideas',        (select count(*) from public.ideas where status = 'new'),
    'descriptions', (select count(*) from public.vehicle_descriptions where pending is not null),
    'elections',    (select count(*) from public.owner_elections where status = 'admin'),
    'chronicle',    (select count(*) from public.vehicle_events where status = 'pending'),
    'vreports',     (select count(*) from public.vehicle_reports where status = 'open'),
    'tasks',        (select count(*) from public.admin_tasks where assignee_id = p_user and status <> 'done')
  );
$$;
revoke all on function public.admin_counts(uuid) from public, anon, authenticated;
grant execute on function public.admin_counts(uuid) to service_role;
