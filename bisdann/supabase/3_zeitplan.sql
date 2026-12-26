-- Bis dann: Zeitplan. Der Push-Dienst wird nur gerufen, wenn wirklich jemand zu benachrichtigen ist.
select cron.schedule('bisdann-push', '* * * * *', $$
  select net.http_post(
    url := 'https://ikjcmqlafpynogzirndz.supabase.co/functions/v1/bisdann-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron', (select wert from bisdann.geheim where name = 'cron')),
    body := '{}'::jsonb)
  where exists (select 1 from bisdann.faellig)
$$);
select cron.schedule('bisdann-aufraeumen', '23 4 * * *', $$ select bisdann.aufraeumen() $$);

insert into verwaltung.apps (schema_name, anzeige_name, repo, webseite, notiz) values ('bisdann', 'Bis dann', 'PixDaumen123/pixdaumen123.github.io', 'https://pixdaumen123.github.io/bisdann/',
  'Nachrichten mit Zeitschloss. Konto: Benutzername+Passwort, Ersatzcode statt E-Mail. Nur über RPCs public.bd_*. Texte verschlüsselt, Schlüssel in bisdann.geheim (beim Umzug mitnehmen). Edge Function bisdann-push, Cron bisdann-push und bisdann-aufraeumen. SQL im Repo unter bisdann/supabase. Leitung (sieht Meldungen): update bisdann.konten set leitung = true.');
