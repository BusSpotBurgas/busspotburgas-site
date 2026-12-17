-- busspotburgas · 🚫 Старите снимки, на които за реклама е написано „Без Реклама“ / „No Advertisemt“ → отметката „Без реклама“
update public.photos set ad = null, no_ad = true, new_ad = false
where ad is not null and lower(btrim(ad)) in ('без реклама', 'няма реклама', 'no advertisemt', 'no advertisement');

-- Снимки без реклама и без отметка (рекламата е изтрита при редакция) → „Без реклама“
update public.photos set no_ad = true where ad is null and not no_ad;
