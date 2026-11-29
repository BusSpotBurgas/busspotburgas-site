-- busspotburgas · „Кратко за теб“ в профила + поправка на градовете
-- • Ново поле bio (откъде е и спотър ли е) – пише го самият спотър.
-- • Стара грешка махаше буквата „s“ от града („Burgas“ → „Burga“) → връщаме „Бургас“
--   (тригерът за града сам връща ролята от „От друг град“ към ролята по подразбиране).

alter table public.profiles add column if not exists bio text;
alter table public.profiles drop constraint if exists profiles_bio_check;
alter table public.profiles add constraint profiles_bio_check check (bio is null or char_length(bio) <= 300);
grant update (bio) on public.profiles to authenticated;

update public.profiles set city = 'Бургас'
  where lower(trim(city)) in ('burga', 'burgas', 'bourgas', 'гр. бургас', 'гр.бургас') and city <> 'Бургас';
