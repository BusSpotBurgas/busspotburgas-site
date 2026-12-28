-- busspotburgas · Yutong E9 е бил записан като 7097 (грешка в първоначалния списък). На снимките табелата е A 7697 HX.
-- Снимките, оценките и спотърите са вързани към самата кола, не към номера, и остават. Безопасно е да се пусне повече от веднъж.
update public.vehicles set fleet_number = '7697'
where fleet_number = '7097' and model_id = 'y9'
  and not exists (select 1 from public.vehicles where fleet_number = '7697');
