-- busspotburgas · 📊 Кой как е гласувал в анкетите се вижда само от админите (и всеки – своя глас)
-- Броят гласове се смята на сървъра, затова това се пуска СЛЕД качването на новия код.
drop policy if exists "poll_votes_read" on public.poll_votes;
create policy "poll_votes_read" on public.poll_votes for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
revoke select on public.poll_votes from anon;
