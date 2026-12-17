-- busspotburgas · 🚫 Старите снимки, на които за реклама е написано „Без Реклама“ / „No Advertisemt“ → отметката „Без реклама“
update public.photos set ad = null, no_ad = true, new_ad = false
where ad is not null and lower(btrim(ad)) in ('без реклама', 'няма реклама', 'no advertisemt', 'no advertisement');
