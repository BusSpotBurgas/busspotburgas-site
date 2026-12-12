-- busspotburgas · Кой админ е одобрил/отхвърлил по-старите снимки.
-- Досега одобряването от опашката не записваше reviewed_by (сайтът вече го записва).
-- Попълваме го от дневника на админите (има го от миграция 0030): последната смяна на статуса
-- към „одобрена“ или „отхвърлена“. Снимките отпреди дневника остават без име.

update public.photos p
set reviewed_by = l.admin_id
from (
  select distinct on (target_id) target_id, admin_id
  from public.admin_log
  where target_table = 'photos'
    and action = 'update'
    and admin_id is not null
    and details -> 'changes' -> 'status' ->> 'to' in ('approved', 'rejected')
  order by target_id, created_at desc
) l
where p.id::text = l.target_id
  and p.reviewed_by is null
  and p.status in ('approved', 'rejected');
