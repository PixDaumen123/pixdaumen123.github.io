-- Bis dann: Funktionen. Die App ruft nur public.bd_* auf.
-- Das Zeitschloss sitzt in bd_oeffnen: Vor oeffnet_am verlässt der Text die Datenbank nicht.

-- ===== Helfer =====
create function bisdann.hash(t text) returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(coalesce(t, ''), 'sha256'), 'hex') $$;

-- Texte liegen verschlüsselt in der Tabelle. s2k-mode=1, weil der Schlüssel schon zufällig ist.
create function bisdann.zu(t text) returns bytea language sql volatile set search_path = '' as $$
  select extensions.pgp_sym_encrypt(t, (select wert from bisdann.geheim where name = 'text'), 'cipher-algo=aes256, compress-algo=0, s2k-mode=1') $$;
create function bisdann.auf(b bytea) returns text language sql stable set search_path = '' as $$
  select extensions.pgp_sym_decrypt(b, (select wert from bisdann.geheim where name = 'text')) $$;

create function bisdann.zufall(p_laenge int) returns text language sql volatile set search_path = '' as $$
  select string_agg(substr('abcdefghjkmnpqrstuvwxyz23456789', 1 + get_byte(x.b, i) % 31, 1), '' order by i)
  from (select extensions.gen_random_bytes(p_laenge) as b) x, generate_series(0, p_laenge - 1) i $$;

-- Der Name steht in E-Mails. Hinter jedem Punkt kommt ein Leerzeichen, damit kein Mailprogramm daraus einen Link macht.
create function bisdann.absendername(t text) returns text language plpgsql immutable set search_path = '' as $$
declare n text := trim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g'),
    '[\u0001-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]', '', 'g'), '\.(?=\S)', '. ', 'g'), ' +', ' ', 'g')); begin
  if length(n) not between 1 and 40 then raise exception 'Schreib dazu, von wem die Nachricht ist, höchstens 40 Zeichen.'; end if;
  if n !~ '[^\s\d[:punct:]]' or n ~ '[<>@/\\]' or length(regexp_replace(n, '\D', '', 'g')) > 4 then
    raise exception 'Bitte gib nur einen Namen ein, keine Nummern, Adressen oder Links.'; end if;
  return n;
end $$;

-- Liefert die Adresse in einheitlicher Form oder null
create function bisdann.saubere_mail(t text) returns text language sql immutable set search_path = '' as $$
  select m from (select lower(trim(coalesce(t, ''))) as m) x
  where length(m) <= 254 and m ~ '^[a-z0-9.!#$%&''*+/=?^_`{|}~-]{1,64}@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])$' $$;
create function bisdann.mail_hash(m text) returns text language sql stable set search_path = '' as $$
  select bisdann.hash((select wert from bisdann.geheim where name = 'salz') || m) $$;
create function bisdann.abbestellt(m text) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from bisdann.stopp where email_hash = bisdann.mail_hash(m)) $$;

create function bisdann.will_post(p_adresse uuid) returns void language plpgsql stable set search_path = '' as $$
begin
  if bisdann.abbestellt((select email from bisdann.adressen where id = p_adresse)) then
    raise exception 'Du hast unsere E-Mails abbestellt. Rückgängig machen kannst du das über den Link „Keine E-Mails mehr“ in einer unserer E-Mails.'; end if;
end $$;

-- Prüfwert der IP-Adresse, jeden Tag ein anderer
create function bisdann.woher() returns text language sql stable set search_path = '' as $$
  select left(bisdann.hash((select wert from bisdann.geheim where name = 'salz') || current_date
    || coalesce(k.h->>'cf-connecting-ip', split_part(k.h->>'x-forwarded-for', ',', 1), '')), 20)
  from (select coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb as h) k $$;

create function bisdann.zu_oft(p_was text, p_hoechstens int, p_zeitraum interval) returns boolean language sql stable set search_path = '' as $$
  select count(*) >= p_hoechstens from bisdann.versuche where was = p_was and am > now() - p_zeitraum $$;
create function bisdann.merken(p_was text) returns void language sql set search_path = '' as $$
  insert into bisdann.versuche (was) values (p_was) $$;
-- Der Maildienst erlaubt 300 E-Mails am Tag, für alle Apps zusammen. Codes und Ankündigungen hören bei 200 auf, damit fällige Nachrichten immer rausgehen.
create function bisdann.post_voll() returns boolean language sql stable set search_path = '' as $$
  select bisdann.zu_oft('post', 200, '1 day') $$;

-- Weckt den Postdienst sofort. Klappt das nicht, holt es der Zeitplan in der nächsten Minute nach.
create function bisdann.anstossen(p_dienst text default 'bisdann-post') returns void language plpgsql set search_path = '' as $$
begin
  perform net.http_post(url := (select wert from bisdann.geheim where name = 'dienste') || p_dienst, body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron', (select wert from bisdann.geheim where name = 'cron')), timeout_milliseconds := 55000);
exception when others then raise warning 'bisdann.anstossen: %', sqlerrm;
end $$;

-- Wer ruft an? Die Bestätigung hält ein Jahr und verlängert sich beim Benutzen.
create function bisdann.wer(p_token text) returns uuid language plpgsql set search_path = '' as $$
declare s bisdann.sitzungen; begin
  select * into s from bisdann.sitzungen where token_hash = bisdann.hash(p_token) and ablauf > now();
  if not found then raise exception 'ABGEMELDET'; end if;
  if s.ablauf < now() + interval '11 months' then
    update bisdann.sitzungen set ablauf = now() + interval '1 year' where token_hash = s.token_hash; end if;
  return s.adresse;
end $$;
create function bisdann.vielleicht(p_token text) returns uuid language sql stable set search_path = '' as $$
  select adresse from bisdann.sitzungen where token_hash = bisdann.hash(p_token) and ablauf > now() $$;

-- Eine selbst geschriebene Nachricht, ausgewiesen durch die bestätigte Adresse oder das Gerät, auf dem sie entstand
create function bisdann.meine(p_id uuid, p_token text, p_geheim text) returns bisdann.nachrichten language plpgsql set search_path = '' as $$
declare n bisdann.nachrichten; begin
  select * into n from bisdann.nachrichten where id = p_id and (von = bisdann.vielleicht(p_token) or (p_geheim ~ '^[0-9a-f]{32}$' and geheim_hash = bisdann.hash(p_geheim)));
  if not found and p_token is not null then perform bisdann.wer(p_token); end if;
  return n;
end $$;

-- ===== Adresse bestätigen =====
create function public.bd_code(p_email text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m text := bisdann.saubere_mail(p_email); a bisdann.adressen; c text; begin
  if m is null then raise exception 'Diese E-Mail-Adresse stimmt so nicht. Schau noch einmal drüber.'; end if;
  if bisdann.abbestellt(m) then return jsonb_build_object('fehler', 'Diese Adresse hat unsere E-Mails abbestellt. Rückgängig machen kannst du das über den Link „Keine E-Mails mehr“ in einer unserer E-Mails.'); end if;
  if bisdann.zu_oft('code:' || bisdann.woher(), 60, '1 hour') or bisdann.zu_oft('code:' || bisdann.mail_hash(m), 5, '1 hour') or bisdann.zu_oft('code:' || bisdann.mail_hash(m), 12, '1 day') then
    return jsonb_build_object('fehler', 'Das waren sehr viele Codes hintereinander. Versuch es in einer Stunde noch einmal.'); end if;
  if bisdann.post_voll() then return jsonb_build_object('fehler', 'Heute sind schon sehr viele E-Mails verschickt worden. Per Link geht es sofort, per E-Mail morgen wieder.'); end if;
  insert into bisdann.adressen (email) values (m) on conflict (email) do update set email = excluded.email returning * into a;
  if a.gesperrt then return jsonb_build_object('fehler', 'Diese Adresse ist gesperrt.'); end if;
  c := lpad(((('x' || encode(extensions.gen_random_bytes(6), 'hex'))::bit(48)::bigint) % 1000000)::text, 6, '0');
  insert into bisdann.codes values (a.id, bisdann.hash(a.id || c), 0, now() + interval '15 minutes')
    on conflict (adresse) do update set code_hash = excluded.code_hash, versuche = 0, ablauf = excluded.ablauf;
  delete from bisdann.post where adresse = a.id and art = 'code';
  insert into bisdann.post (art, adresse, code) values ('code', a.id, c);
  perform bisdann.merken('post'), bisdann.merken('code:' || bisdann.woher()), bisdann.merken('code:' || bisdann.mail_hash(m)), bisdann.anstossen();
  return jsonb_build_object('email', m);
end $$;

-- p_geheime: Was auf diesem Gerät schon per Link verschickt wurde, gehört ab jetzt zu dieser Adresse
create function public.bd_bestaetigen(p_email text, p_code text, p_geheime text[] default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a bisdann.adressen; c bisdann.codes; hier text := 'falsch:' || bisdann.woher(); t text; begin
  if bisdann.zu_oft(hier, 60, '1 hour') then return jsonb_build_object('fehler', 'Zu viele Versuche. Versuch es in einer Stunde noch einmal.'); end if;
  select * into a from bisdann.adressen where email = bisdann.saubere_mail(p_email);
  select * into c from bisdann.codes where adresse = a.id for update;
  if not found or c.ablauf < now() or c.versuche >= 5 or a.gesperrt then
    return jsonb_build_object('fehler', 'Dieser Code gilt nicht mehr. Lass dir einen neuen schicken.'); end if;
  if c.code_hash <> bisdann.hash(a.id || regexp_replace(coalesce(p_code, ''), '\D', '', 'g')) then
    update bisdann.codes set versuche = versuche + 1 where adresse = a.id;
    perform bisdann.merken(hier);
    return jsonb_build_object('fehler', 'Der Code stimmt nicht. Schau noch einmal in die E-Mail.'); end if;
  delete from bisdann.codes where adresse = a.id;
  delete from bisdann.post where adresse = a.id and art = 'code';
  update bisdann.adressen set bestaetigt_am = coalesce(bestaetigt_am, now()) where id = a.id;
  update bisdann.nachrichten set von = a.id where von is null and geheim_hash in (select bisdann.hash(x) from unnest(p_geheime[1:300]) x where x ~ '^[0-9a-f]{32}$');
  t := encode(extensions.gen_random_bytes(24), 'hex');
  insert into bisdann.sitzungen values (bisdann.hash(t), a.id, now() + interval '1 year');
  return jsonb_build_object('token', t, 'email', a.email);
end $$;

create function public.bd_abmelden(p_token text, p_endpunkt text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  delete from bisdann.geraete g using bisdann.sitzungen s where s.token_hash = bisdann.hash(p_token) and g.adresse = s.adresse and g.endpunkt = p_endpunkt;
  delete from bisdann.sitzungen where token_hash = bisdann.hash(p_token);
  return jsonb_build_object('ok', true);
end $$;

-- Löscht die Adresse mit allem, was daran hängt: Nachrichten von ihr und an sie, geplante E-Mails, Geräte, Sitzungen.
create function public.bd_alles_loeschen(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); begin
  delete from bisdann.adressen where id = k;
  return jsonb_build_object('ok', true);
end $$;

-- ===== Schreiben =====
-- p_art: 'link' geht ohne alles, 'mail' und 'selbst' nur mit bestätigter eigener Adresse
create function public.bd_schreiben(p_id uuid, p_geheim text, p_art text, p_name text, p_text text, p_oeffnet_am timestamptz,
  p_zone text default null, p_an text default null, p_token text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid; e uuid; m text; n text := ''; c text; a bisdann.nachrichten; still boolean := false; ansagen boolean := false;
  t text := trim(both E' \n\t' from replace(coalesce(p_text, ''), E'\r\n', E'\n')); begin
  if p_id is null or coalesce(p_geheim, '') !~ '^[0-9a-f]{32}$' or coalesce(p_art, '') not in ('mail', 'link', 'selbst') then
    raise exception 'Das hat nicht geklappt. Lade die Seite neu und versuch es noch einmal.'; end if;
  select * into a from bisdann.nachrichten where id = p_id;
  if found then
    if a.geheim_hash <> bisdann.hash(p_geheim) then raise exception 'Das hat nicht geklappt. Schick die Nachricht bitte noch einmal ab.'; end if;
    return jsonb_build_object('id', a.id, 'code', a.code);          -- schon angekommen, nichts verdoppeln
  end if;
  if p_art <> 'link' or p_token is not null then k := bisdann.wer(p_token); end if;
  if length(t) = 0 then raise exception 'Schreib erst etwas hinein.'; end if;
  if length(t) > 5000 then raise exception 'Der Text ist zu lang. Höchstens 5000 Zeichen.'; end if;
  if p_oeffnet_am is null or p_oeffnet_am < now() + interval '20 seconds' then raise exception 'Der Zeitpunkt liegt nicht mehr in der Zukunft. Wähl einen späteren.'; end if;
  if p_oeffnet_am > now() + interval '50 years' then raise exception 'Das ist zu weit weg. Höchstens 50 Jahre.'; end if;
  if p_art <> 'selbst' then n := bisdann.absendername(p_name); end if;

  if p_art = 'selbst' then e := k; perform bisdann.will_post(k);
  elsif p_art = 'mail' then
    m := bisdann.saubere_mail(p_an);
    if m is null then raise exception 'Die E-Mail-Adresse der anderen Person stimmt so nicht. Schau noch einmal drüber.'; end if;
    if bisdann.abbestellt(m) then raise exception 'An diese Adresse können wir nichts schicken. Nimm stattdessen den Link.'; end if;
    insert into bisdann.adressen (email) values (m) on conflict (email) do update set email = excluded.email returning id into e;
  end if;
  if e <> k then
    if bisdann.zu_oft('mail:' || k, 30, '1 day') then raise exception 'Das waren heute schon 30 Nachrichten per E-Mail. Per Link geht es sofort weiter, per E-Mail morgen.'; end if;
    if (select count(*) from bisdann.nachrichten where von = k and an = e and geoeffnet_am is null) >= 60 then raise exception 'Bei dieser Person liegen schon 60 ungeöffnete Nachrichten von dir.'; end if;
    still := exists (select 1 from bisdann.blockiert where adresse = e and wen = k);
    -- Wer zehn Nachrichten auf einmal bekommt, soll nicht zehn Ankündigungen im Postfach haben. Zugestellt wird jede.
    ansagen := not still and not bisdann.post_voll() and not bisdann.zu_oft('ansage:' || k || e, 3, '1 day') and not bisdann.zu_oft('ansage:' || e, 10, '1 day');
    perform bisdann.merken('mail:' || k);
    if ansagen then perform bisdann.merken('ansage:' || k || e), bisdann.merken('ansage:' || e), bisdann.merken('post'); end if;
  else
    -- Ohne Adresse zählt der Anschluss. Dort sitzt vielleicht eine ganze Schulklasse, deshalb die höhere Grenze.
    if bisdann.zu_oft('schreiben:' || coalesce(k::text, bisdann.woher()), case when k is null then 300 else 60 end, '1 day') then
      raise exception 'Heute sind von hier schon sehr viele Nachrichten gekommen. Morgen geht es weiter.'; end if;
    perform bisdann.merken('schreiben:' || coalesce(k::text, bisdann.woher()));
  end if;

  c := bisdann.zufall(16);
  insert into bisdann.nachrichten (id, code, geheim_hash, von, von_name, an, inhalt, zone, oeffnet_am, weg_an)
    values (p_id, c, bisdann.hash(p_geheim), k, n, e, bisdann.zu(t),
      case when length(p_zone) <= 40 and p_zone ~ '^[A-Za-z_]+(/[A-Za-z0-9_+-]+){0,2}$' then p_zone else 'Europe/Berlin' end, p_oeffnet_am, still);
  if e is not null and not still then
    insert into bisdann.post (art, adresse, nachricht, faellig_am) values ('offen', e, p_id, p_oeffnet_am);
    if ansagen then insert into bisdann.post (art, adresse, nachricht) values ('neu', e, p_id); perform bisdann.anstossen(); end if;
  end if;
  return jsonb_build_object('id', p_id, 'code', c, 'angekuendigt', ansagen or still);         -- wer blockiert ist, merkt auch hier nichts
end $$;

-- Was sieht, wer einen Link öffnet? Name und Zeitpunkt, nie den Text.
create function public.bd_ansehen(p_code text, p_token text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n bisdann.nachrichten; k uuid := bisdann.vielleicht(p_token); begin
  if bisdann.zu_oft('link:' || bisdann.woher(), 900, '1 hour') then return jsonb_build_object('fehler', 'Zu viele Aufrufe. Versuch es in einer Stunde noch einmal.'); end if;
  perform bisdann.merken('link:' || bisdann.woher());
  select * into n from bisdann.nachrichten where code = lower(trim(p_code));
  if not found then return jsonb_build_object('stand', 'weg', 'jetzt', now()); end if;
  return jsonb_build_object('stand', 'da', 'jetzt', now(), 'code', n.code, 'von', n.von_name, 'selbst', coalesce(n.von = n.an, false),
    'oeffnet_am', n.oeffnet_am, 'geschickt_am', n.geschickt_am, 'geoeffnet_am', case when n.an = k then n.geoeffnet_am end,
    'per_mail', exists (select 1 from bisdann.post where nachricht = n.id and adresse = n.an and art = 'offen' and gesendet_am is null),
    'bescheid', exists (select 1 from bisdann.post where nachricht = n.id and adresse = k and art = 'offen'));
end $$;

-- Das Zeitschloss
create function public.bd_oeffnen(p_code text, p_token text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n bisdann.nachrichten; k uuid := bisdann.vielleicht(p_token); begin
  select * into n from bisdann.nachrichten where code = lower(trim(p_code));
  if not found then raise exception 'Diese Nachricht gibt es nicht mehr.'; end if;
  if now() < n.oeffnet_am then return jsonb_build_object('zu', true, 'jetzt', now(), 'oeffnet_am', n.oeffnet_am); end if;
  if n.geoeffnet_am is null and (n.von is distinct from k or k is null or n.an = k) then
    update bisdann.nachrichten set geoeffnet_am = now() where id = n.id returning geoeffnet_am into n.geoeffnet_am;
    update bisdann.post set gesendet_am = now() where nachricht = n.id and adresse = n.an and art = 'offen' and gesendet_am is null;   -- die E-Mail dazu ist überflüssig
  end if;
  return jsonb_build_object('text', bisdann.auf(n.inhalt), 'geoeffnet_am', n.geoeffnet_am, 'jetzt', now());
end $$;

-- Wer eine Nachricht per Link bekommen hat, kann sich zum Zeitpunkt schreiben lassen
create function public.bd_erinnern(p_token text, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); n bisdann.nachrichten; begin
  select * into n from bisdann.nachrichten where code = lower(trim(p_code));
  if not found then raise exception 'Diese Nachricht gibt es nicht mehr.'; end if;
  perform bisdann.will_post(k);
  if n.oeffnet_am > now() and not exists (select 1 from bisdann.post where nachricht = n.id and adresse = k and art = 'offen') then
    insert into bisdann.post (art, adresse, nachricht, faellig_am) values ('offen', k, n.id, n.oeffnet_am); end if;
  return jsonb_build_object('email', (select email from bisdann.adressen where id = k));
end $$;

-- ===== Eigene Listen =====
-- Alles zu dieser Adresse, dazu was dieses Gerät geschrieben (p_geheime) oder über einen Link angesehen hat (p_codes).
-- Geschlossene Nachrichten kommen ohne Text und ohne Hinweis auf ihre Länge.
create function public.bd_liste(p_token text default null, p_geheime text[] default '{}', p_codes text[] default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := case when p_token is not null then bisdann.wer(p_token) end; c text[] := coalesce(p_codes[1:300], '{}');
  g text[] := array(select bisdann.hash(x) from unnest(p_geheime[1:300]) x where x ~ '^[0-9a-f]{32}$'); begin
  return jsonb_build_object(
    'jetzt', now(),
    'ich', (select jsonb_build_object('email', a.email, 'leitung', a.leitung,
      'meldungen', case when a.leitung then (select count(*) from bisdann.meldungen where erledigt_am is null) end) from bisdann.adressen a where a.id = k),
    'fuer_dich', coalesce((select jsonb_agg(x.j order by x.o) from (
      select n.oeffnet_am o, jsonb_build_object('code', n.code, 'von', n.von_name, 'selbst', coalesce(n.von = n.an, false), 'direkt', coalesce(n.an = k, false),
        'oeffnet_am', n.oeffnet_am, 'geschickt_am', n.geschickt_am, 'geoeffnet_am', n.geoeffnet_am,
        'anfang', case when n.geoeffnet_am is not null then left(bisdann.auf(n.inhalt), 90) end) j
      from bisdann.nachrichten n
      where n.id in (select id from bisdann.nachrichten where an = k union select nachricht from bisdann.post where adresse = k and art = 'offen' union select id from bisdann.nachrichten where code = any (c))
        and (n.an = k and n.weg_an) is not true and (n.von = k and n.an is distinct from k) is not true
      order by n.geoeffnet_am desc nulls first, n.oeffnet_am limit 400) x), '[]'),
    'von_dir', coalesce((select jsonb_agg(x.j order by x.g desc) from (
      select n.geschickt_am g, jsonb_build_object('id', n.id, 'code', n.code, 'an', e.email, 'unzustellbar', n.unzustellbar,
        'oeffnet_am', n.oeffnet_am, 'geschickt_am', n.geschickt_am, 'geoeffnet_am', n.geoeffnet_am, 'anfang', left(bisdann.auf(n.inhalt), 90)) j
      from bisdann.nachrichten n left join bisdann.adressen e on e.id = n.an
      where (n.von = k or n.geheim_hash = any (g)) and not n.weg_von and coalesce(n.von <> n.an, true) order by n.geschickt_am desc limit 400) x), '[]'),
    'blockiert', coalesce((select jsonb_agg(jsonb_build_object('id', b.wen, 'email', a.email) order by a.email)
      from bisdann.blockiert b join bisdann.adressen a on a.id = b.wen where b.adresse = k), '[]'));
end $$;

-- Der eigene Text. Bei Nachrichten an sich selbst gilt das Zeitschloss auch hier.
create function public.bd_eigene(p_id uuid, p_token text default null, p_geheim text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n bisdann.nachrichten := bisdann.meine(p_id, p_token, p_geheim); begin
  if n.id is null then raise exception 'Diese Nachricht gibt es nicht mehr.'; end if;
  if n.von = n.an and now() < n.oeffnet_am then return jsonb_build_object('zu', true); end if;
  return jsonb_build_object('text', bisdann.auf(n.inhalt));
end $$;

-- Vor dem Öffnen verschwindet die Nachricht ganz, danach nur aus der eigenen Liste
create function public.bd_zurueckziehen(p_id uuid, p_token text default null, p_geheim text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n bisdann.nachrichten := bisdann.meine(p_id, p_token, p_geheim); begin
  if n.geoeffnet_am is null or n.weg_an then delete from bisdann.nachrichten where id = n.id;
  else update bisdann.nachrichten set weg_von = true where id = n.id; end if;
  return jsonb_build_object('ok', true);
end $$;

-- Aus „Für dich“ entfernen
create function public.bd_weglegen(p_token text, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); n bisdann.nachrichten; begin
  select * into n from bisdann.nachrichten where code = lower(trim(p_code)) for update;
  if n.an = k and (n.von = k or n.von is null or n.weg_von) then delete from bisdann.nachrichten where id = n.id;
  else
    update bisdann.nachrichten set weg_an = true where id = n.id and an = k;
    delete from bisdann.post where nachricht = n.id and adresse = k;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ===== Schutz: blockieren, melden, abbestellen =====
create function bisdann.blockieren(p_adresse uuid, p_wen uuid) returns void language sql set search_path = '' as $$
  insert into bisdann.blockiert (adresse, wen) values (p_adresse, p_wen) on conflict do nothing;
  delete from bisdann.post p using bisdann.nachrichten n where n.id = p.nachricht and n.an = p_adresse and n.von = p_wen and p.adresse = p_adresse;
  update bisdann.nachrichten set weg_an = true where an = p_adresse and von = p_wen and geoeffnet_am is null $$;

-- Wer blockiert ist, erfährt nichts davon
create function public.bd_blockieren(p_token text, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); n bisdann.nachrichten; begin
  select * into n from bisdann.nachrichten where code = lower(trim(p_code)) and an = k and von <> k;
  if not found then raise exception 'Diese Nachricht gibt es nicht mehr.'; end if;
  perform bisdann.blockieren(k, n.von);
  update bisdann.nachrichten set weg_an = true where id = n.id;
  return jsonb_build_object('ok', true);
end $$;
create function public.bd_freigeben(p_token text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); begin
  delete from bisdann.blockiert where adresse = k and wen = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- Melden geht erst mit gelesenem Text und ohne eigene Adresse
create function public.bd_melden(p_code text, p_token text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n bisdann.nachrichten; begin
  if bisdann.zu_oft('melden:' || bisdann.woher(), 20, '1 day') then return jsonb_build_object('fehler', 'Heute kamen von hier schon sehr viele Meldungen. Versuch es morgen noch einmal.'); end if;
  perform bisdann.merken('melden:' || bisdann.woher());
  select * into n from bisdann.nachrichten where code = lower(trim(p_code)) and geoeffnet_am is not null;
  if not found then raise exception 'Melden kannst du eine Nachricht, sobald du sie gelesen hast.'; end if;
  if exists (select 1 from bisdann.meldungen where nachricht = n.id and erledigt_am is null) then return jsonb_build_object('ok', true); end if;
  insert into bisdann.meldungen (nachricht, von, gegen, gegen_name, inhalt) values (n.id, bisdann.vielleicht(p_token), n.von, n.von_name, n.inhalt);
  insert into bisdann.post (art, adresse) select 'meldung', a.id from bisdann.adressen a
    where a.leitung and not exists (select 1 from bisdann.post p where p.adresse = a.id and p.art = 'meldung' and p.erstellt_am > now() - interval '1 hour');
  perform bisdann.anstossen();
  return jsonb_build_object('ok', true);
end $$;

-- Die Seite hinter „Keine E-Mails mehr“. Ausweis ist der Link aus der E-Mail.
create function public.bd_stopp_lesen(p_stopp text, p_code text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a bisdann.adressen; begin
  if exists (select 1 from bisdann.stopp where token = p_stopp) then return jsonb_build_object('aus', true); end if;
  select * into a from bisdann.adressen where stopp = p_stopp;
  if not found then raise exception 'Dieser Link gilt nicht mehr.'; end if;
  return jsonb_build_object('aus', false, 'email', regexp_replace(a.email, '^(.)[^@]*', '\1***'),
    'von', (select n.von_name from bisdann.nachrichten n where n.code = p_code and n.an = a.id and n.von <> a.id));
end $$;

-- Eine Adresse, die sich nie bestätigt hat, wird dabei gelöscht. Übrig bleibt nur ihr Prüfwert, damit niemand ihr wieder schreibt.
create function bisdann.abbestellen(p_adresse uuid) returns void language plpgsql set search_path = '' as $$
declare a bisdann.adressen; begin
  select * into a from bisdann.adressen where id = p_adresse;
  if not found then return; end if;
  insert into bisdann.stopp (email_hash, token) values (bisdann.mail_hash(a.email), a.stopp) on conflict do nothing;
  delete from bisdann.post where adresse = a.id and gesendet_am is null;
  with u as (update bisdann.nachrichten set unzustellbar = true where an = a.id and von <> a.id and geoeffnet_am is null and not unzustellbar and not weg_an returning id, von)
    insert into bisdann.post (art, adresse, nachricht) select 'zurueck', von, id from u;      -- der Absender kann dann den Link schicken
  if a.bestaetigt_am is null then
    update bisdann.nachrichten set an = null where an = a.id;
    delete from bisdann.adressen where id = a.id;
  end if;
end $$;
create function public.bd_stopp(p_stopp text, p_was text, p_code text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a bisdann.adressen; w uuid; begin
  if p_was = 'wieder' then delete from bisdann.stopp where token = p_stopp; return jsonb_build_object('ok', true); end if;
  select * into a from bisdann.adressen where stopp = p_stopp;
  if not found then
    if exists (select 1 from bisdann.stopp where token = p_stopp) then return jsonb_build_object('ok', true); end if;
    raise exception 'Dieser Link gilt nicht mehr.';
  end if;
  if p_was = 'person' then
    select von into w from bisdann.nachrichten where code = p_code and an = a.id and von <> a.id;
    if w is null then raise exception 'Diese Nachricht gibt es nicht mehr.'; end if;
    perform bisdann.blockieren(a.id, w);
  else perform bisdann.abbestellen(a.id); end if;
  return jsonb_build_object('ok', true);
end $$;

-- ===== Leitung: gemeldete Nachrichten =====
create function public.bd_meldungen(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); begin
  if not (select leitung from bisdann.adressen where id = k) then raise exception 'Das darf nur die Leitung sehen.'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'am', m.am, 'text', bisdann.auf(m.inhalt), 'name', m.gegen_name,
      'email', g.email, 'da', m.nachricht is not null) order by m.am)
    from bisdann.meldungen m left join bisdann.adressen g on g.id = m.gegen where m.erledigt_am is null), '[]');
end $$;
-- p_was: 'erledigt', 'loeschen' (die Nachricht) oder 'sperren' (dazu die Adresse und alles Ungeöffnete von ihr)
create function public.bd_meldung_erledigen(p_token text, p_id uuid, p_was text default 'erledigt') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); m bisdann.meldungen; begin
  if not (select leitung from bisdann.adressen where id = k) then raise exception 'Das darf nur die Leitung.'; end if;
  update bisdann.meldungen set erledigt_am = now() where id = p_id returning * into m;
  if p_was in ('loeschen', 'sperren') then delete from bisdann.nachrichten where id = m.nachricht; end if;
  if p_was = 'sperren' and m.gegen is not null and m.gegen <> k then
    update bisdann.adressen set gesperrt = true where id = m.gegen;
    delete from bisdann.sitzungen where adresse = m.gegen;
    delete from bisdann.geraete where adresse = m.gegen;
    delete from bisdann.nachrichten where von = m.gegen and geoeffnet_am is null;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ===== Postdienst: verschickt, was in bisdann.post fällig ist =====
create function public.bd_post_abholen() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb; begin
  delete from bisdann.post where art = 'code' and gesendet_am is null and erstellt_am < now() - interval '15 minutes';
  with f as materialized (select p.id from bisdann.post p where p.gesendet_am is null and p.aufgegeben_am is null and p.faellig_am <= now() and (p.in_arbeit_bis is null or p.in_arbeit_bis < now())
      order by p.art = 'code' desc, p.faellig_am limit 40 for update skip locked),
  a as (update bisdann.post p set in_arbeit_bis = now() + interval '3 minutes', versuche = p.versuche + 1 from f where p.id = f.id returning p.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'art', a.art, 'an', e.email, 'stopp', e.stopp, 'code', a.code, 'link', n.code, 'von', n.von_name, 'von_email', v.email,
      'ziel', z.email, 'selbst', coalesce(n.von = n.an, false), 'oeffnet_am', n.oeffnet_am, 'geschickt_am', n.geschickt_am, 'zone', n.zone)), '[]') into r
    from a join bisdann.adressen e on e.id = a.adresse left join bisdann.nachrichten n on n.id = a.nachricht
      left join bisdann.adressen v on v.id = n.von left join bisdann.adressen z on z.id = n.an;
  return r;
end $$;

-- Die E-Mail an die andere Person kam nicht an: merken und dem Absender schreiben
create function bisdann.kam_nicht_an(p_id bigint) returns void language plpgsql set search_path = '' as $$
declare p bisdann.post; n bisdann.nachrichten; begin
  select * into p from bisdann.post where id = p_id;
  update bisdann.nachrichten set unzustellbar = true where id = p.nachricht and an = p.adresse and von <> an and geoeffnet_am is null and not unzustellbar returning * into n;
  if n.id is null then return; end if;
  delete from bisdann.post where nachricht = n.id and adresse = n.an and gesendet_am is null and id <> p_id;
  insert into bisdann.post (art, adresse, nachricht) values ('zurueck', n.von, n.id);
end $$;

-- p_ergebnis: 'da', 'nochmal' (später wieder versuchen) oder 'abgelehnt' (die Adresse gibt es nicht)
create function public.bd_post_fertig(p_id bigint, p_ergebnis text, p_kennung text default null, p_fehler text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_ergebnis = 'da' then
    update bisdann.post set gesendet_am = now(), in_arbeit_bis = null, code = null, fehler = null, kennung = p_kennung,
      pruefen_ab = case when art in ('neu', 'offen') and p_kennung is not null then now() + interval '3 minutes' end where id = p_id;
  elsif p_ergebnis = 'abgelehnt' then
    update bisdann.post set aufgegeben_am = now(), in_arbeit_bis = null, code = null, fehler = left(p_fehler, 300) where id = p_id;
    perform bisdann.kam_nicht_an(p_id);
  else
    update bisdann.post set in_arbeit_bis = null, fehler = left(p_fehler, 300),
      faellig_am = now() + case when art = 'code' then interval '15 seconds' when versuche < 4 then interval '2 minutes' when versuche < 8 then interval '30 minutes' when versuche < 12 then interval '6 hours' else interval '1 day' end,
      aufgegeben_am = case when versuche >= 60 then now() end where id = p_id;
  end if;
end $$;

-- Welche E-Mails sind draußen, aber noch ohne Bestätigung, dass sie ankamen?
create function public.bd_post_pruefen() returns jsonb
language sql security definer set search_path = '' as $$
  with f as materialized (select id from bisdann.post where pruefen_ab <= now() order by pruefen_ab limit 20 for update skip locked),
  a as (update bisdann.post p set pruefen_ab = case when p.gesendet_am > now() - interval '15 minutes' then now() + interval '10 minutes' when p.gesendet_am > now() - interval '3 hours' then now() + interval '1 hour'
      when p.gesendet_am > now() - interval '3 days' then now() + interval '12 hours' end from f where p.id = f.id returning p.id, p.kennung)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'kennung', kennung)), '[]') from a $$;
-- p_ereignis: 'angekommen', 'unzustellbar' oder 'abbestellt' (als Spam markiert oder im Mailprogramm abbestellt)
create function public.bd_post_geprueft(p_id bigint, p_ereignis text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update bisdann.post set pruefen_ab = null where id = p_id;
  if p_ereignis = 'unzustellbar' then perform bisdann.kam_nicht_an(p_id);
  elsif p_ereignis = 'abbestellt' then perform bisdann.abbestellen((select adresse from bisdann.post where id = p_id)); end if;
end $$;

-- ===== Benachrichtigungen auf Geräten =====
create function public.bd_push_an(p_token text, p_endpunkt text, p_p256dh text, p_auth text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); begin
  insert into bisdann.geraete (endpunkt, adresse, p256dh, auth) values (p_endpunkt, k, p_p256dh, p_auth)
    on conflict (endpunkt) do update set adresse = k, p256dh = excluded.p256dh, auth = excluded.auth, seit = now();
  delete from bisdann.geraete where adresse = k and endpunkt not in (select endpunkt from bisdann.geraete where adresse = k order by seit desc limit 10);
  return jsonb_build_object('ok', true);
exception when check_violation then raise exception 'Dieser Browser wird für Benachrichtigungen nicht unterstützt.';
end $$;
create function public.bd_push_aus(p_token text, p_endpunkt text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); begin
  delete from bisdann.geraete where adresse = k and endpunkt = p_endpunkt;
  return jsonb_build_object('ok', true);
end $$;

-- Dieselben Anlässe wie bei den E-Mails, für Adressen mit eingeschalteten Benachrichtigungen
create view bisdann.faellig with (security_invoker = true) as
  select p.id, p.art, p.adresse, n.id as nachricht, n.code, n.von_name, coalesce(n.von = n.an, false) as selbst, n.oeffnet_am
  from bisdann.post p join bisdann.nachrichten n on n.id = p.nachricht
  where p.art in ('neu', 'offen') and p.push_am is null and p.faellig_am <= now() and p.faellig_am > now() - interval '1 day' and n.geoeffnet_am is null
    and exists (select 1 from bisdann.geraete g where g.adresse = p.adresse);
revoke all on bisdann.faellig from public, anon, authenticated;

-- Holt die fälligen Hinweise ab und hakt sie ab. Mehrere neue Nachrichten einer Person werden ein Hinweis.
create function public.bd_push_abholen() returns jsonb
language sql security definer set search_path = '' as $$
  with f as materialized (select * from bisdann.faellig order by oeffnet_am limit 400),
  a as (update bisdann.post p set push_am = now() from f where p.id = f.id and p.push_am is null returning f.*),
  h as (
    select adresse, jsonb_build_object('art', 'offen', 'id', nachricht, 'code', code, 'von', von_name, 'selbst', selbst) as inhalt from a where art = 'offen'
    union all
    select adresse, jsonb_build_object('art', 'neu', 'id', (array_agg(nachricht order by oeffnet_am))[1], 'code', (array_agg(code order by oeffnet_am))[1], 'von', von_name, 'anzahl', count(*), 'zeit', min(oeffnet_am))
      from a where art = 'neu' group by adresse, von_name)
  select coalesce(jsonb_agg(jsonb_build_object('endpunkt', g.endpunkt, 'p256dh', g.p256dh, 'auth', g.auth, 'inhalt', h.inhalt)), '[]')
  from h join bisdann.geraete g on g.adresse = h.adresse $$;
create function public.bd_push_weg(p_endpunkt text) returns void language sql security definer set search_path = '' as $$
  delete from bisdann.geraete where endpunkt = p_endpunkt $$;
-- Liest einen Schlüssel oder legt ihn beim ersten Mal an
create function public.bd_push_schluessel(p_name text, p_wert text default null) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if p_wert is not null then insert into bisdann.geheim values (p_name, p_wert) on conflict do nothing; end if;
  return (select wert from bisdann.geheim where name = p_name);
end $$;

-- ===== Aufräumen, einmal am Tag =====
create function bisdann.aufraeumen() returns void language sql set search_path = '' as $$
  delete from bisdann.versuche where am < now() - interval '1 day';
  delete from bisdann.sitzungen where ablauf < now();
  delete from bisdann.codes where ablauf < now();
  delete from bisdann.post where art in ('code', 'zurueck', 'meldung') and erstellt_am < now() - interval '30 days' or art = 'code' and erstellt_am < now() - interval '1 day';
  delete from bisdann.nachrichten where geoeffnet_am is null and oeffnet_am < now() - interval '1 year';
  delete from bisdann.meldungen where erledigt_am < now() - interval '90 days';
  delete from bisdann.adressen a where erstellt_am < now() - interval '1 day' and not leitung and not gesperrt
    and not exists (select 1 from bisdann.sitzungen where adresse = a.id) and not exists (select 1 from bisdann.post where adresse = a.id)
    and not exists (select 1 from bisdann.nachrichten where von = a.id or an = a.id) and not exists (select 1 from bisdann.blockiert where adresse = a.id or wen = a.id) $$;

-- ===== Rechte =====
revoke all on all functions in schema bisdann from public, anon, authenticated;
do $$ declare f record; begin
  for f in select p.oid::regprocedure as wer, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'bd\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.wer);
    if f.proname in ('bd_push_abholen', 'bd_push_weg', 'bd_push_schluessel', 'bd_post_abholen', 'bd_post_fertig', 'bd_post_pruefen', 'bd_post_geprueft')
      then execute format('grant execute on function %s to service_role', f.wer);
    else execute format('grant execute on function %s to anon, authenticated, service_role', f.wer); end if;
  end loop;
end $$;
