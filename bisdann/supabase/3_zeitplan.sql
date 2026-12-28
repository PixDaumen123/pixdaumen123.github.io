-- Bis dann: Zeitplan. Die Dienste werden nur gerufen, wenn wirklich etwas zu tun ist.
select cron.schedule('bisdann-post', '* * * * *', $$
  select bisdann.anstossen('bisdann-post')
  where exists (select 1 from bisdann.post where gesendet_am is null and aufgegeben_am is null and faellig_am <= now() and (in_arbeit_bis is null or in_arbeit_bis < now()))
     or exists (select 1 from bisdann.post where pruefen_ab <= now())
$$);
select cron.schedule('bisdann-push', '* * * * *', $$ select bisdann.anstossen('bisdann-push') where exists (select 1 from bisdann.faellig) $$);
select cron.schedule('bisdann-aufraeumen', '23 4 * * *', $$ select bisdann.aufraeumen() $$);

insert into verwaltung.apps (schema_name, anzeige_name, repo, webseite, notiz) values ('bisdann', 'Bis dann', 'PixDaumen123/pixdaumen123.github.io', 'https://pixdaumen123.github.io/bisdann/',
  'Nachrichten mit Zeitschloss, ohne Konto nutzbar: Versand per Link ohne alles, per E-Mail nach einmaligem Code. Nur über RPCs public.bd_*. Texte verschlüsselt, Schlüssel in bisdann.geheim (beim Umzug mitnehmen, dort steht auch die Adresse der Dienste). Edge Functions bisdann-post (E-Mails über Brevo, Secret BREVO_API_KEY, Absender optional BISDANN_MAIL_FROM) und bisdann-push, Cron bisdann-post, bisdann-push und bisdann-aufraeumen. SQL im Repo unter bisdann/supabase. Leitung (sieht Meldungen): update bisdann.adressen set leitung = true.')
on conflict (schema_name) do update set notiz = excluded.notiz;
