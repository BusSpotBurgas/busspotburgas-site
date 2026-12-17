-- busspotburgas · 📌 Витрина: изтрита или отказана снимка не заема място
-- Досега изтрита закачена снимка оставаше в списъка и витрината можеше да се „запълни“ завинаги.
create or replace function public.pin_photo(p_photo uuid, p_on boolean)
returns uuid[] language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cur uuid[];
begin
  if uid is null then raise exception 'login'; end if;
  -- само снимките, които още са мои и одобрени (редът се пази)
  select coalesce(array_agg(x.id order by x.ord), '{}') into cur
    from public.profiles pr
    cross join lateral unnest(pr.pinned_photos) with ordinality as x(id, ord)
    join public.photos ph on ph.id = x.id and ph.user_id = uid and ph.status = 'approved'
   where pr.id = uid;
  if p_on then
    if not exists (select 1 from public.photos where id = p_photo and user_id = uid and status = 'approved') then raise exception 'not_yours'; end if;
    if not (p_photo = any(cur)) then
      if cardinality(cur) >= 3 then raise exception 'full'; end if;
      cur := cur || p_photo;
    end if;
  else
    cur := array_remove(cur, p_photo);
  end if;
  update public.profiles set pinned_photos = cur where id = uid;
  return cur;
end; $$;
revoke all on function public.pin_photo(uuid, boolean) from public, anon;
grant execute on function public.pin_photo(uuid, boolean) to authenticated;
