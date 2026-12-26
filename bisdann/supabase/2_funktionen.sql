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
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + get_byte(x.b, i) % 31, 1), '' order by i)
  from (select extensions.gen_random_bytes(p_laenge) as b) x, generate_series(0, p_laenge - 1) i $$;

create function bisdann.sauberer_name(t text) returns text language sql immutable set search_path = '' as $$
  select trim(regexp_replace(regexp_replace(coalesce(t, ''), '[\u0001-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]', '', 'g'), '\s+', ' ', 'g')) $$;
create function bisdann.benutzername(t text) returns text language sql immutable set search_path = '' as $$
  select lower(trim(both ' @' from coalesce(t, ''))) $$;

-- Prüfwert der IP-Adresse, jeden Tag ein anderer
create function bisdann.woher() returns text language sql stable set search_path = '' as $$
  select left(bisdann.hash((select wert from bisdann.geheim where name = 'salz') || current_date
    || coalesce(k.h->>'cf-connecting-ip', split_part(k.h->>'x-forwarded-for', ',', 1), '')), 20)
  from (select coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb as h) k $$;

create function bisdann.zu_oft(p_was text, p_hoechstens int, p_zeitraum interval) returns boolean language sql stable set search_path = '' as $$
  select count(*) >= p_hoechstens from bisdann.versuche where was = p_was and am > now() - p_zeitraum $$;
create function bisdann.merken(p_was text) returns void language sql set search_path = '' as $$
  insert into bisdann.versuche (was) values (p_was) $$;

create function bisdann.neue_sitzung(p_konto uuid) returns text language plpgsql set search_path = '' as $$
declare t text := encode(extensions.gen_random_bytes(24), 'hex'); begin
  insert into bisdann.sitzungen values (bisdann.hash(t), p_konto, now() + interval '1 year');
  return t;
end $$;

-- Wer ruft an? Die Anmeldung hält ein Jahr und verlängert sich beim Benutzen.
create function bisdann.wer(p_token text) returns uuid language plpgsql set search_path = '' as $$
declare s bisdann.sitzungen; begin
  select * into s from bisdann.sitzungen where token_hash = bisdann.hash(p_token) and ablauf > now();
  if not found then raise exception 'ABGEMELDET'; end if;
  if s.ablauf < now() + interval '11 months' then
    update bisdann.sitzungen set ablauf = now() + interval '1 year' where token_hash = s.token_hash; end if;
  return s.konto;
end $$;

create function bisdann.passwort_pruefen(p text) returns void language plpgsql immutable set search_path = '' as $$
begin if length(coalesce(p, '')) < 8 then raise exception 'Das Passwort braucht mindestens 8 Zeichen.'; end if; end $$;

-- ===== Konto =====
create function public.bd_registrieren(p_name text, p_benutzer text, p_passwort text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n text := bisdann.sauberer_name(p_name); b text := bisdann.benutzername(p_benutzer); c text := bisdann.zufall(12); k uuid; begin
  if length(n) not between 1 and 40 then raise exception 'Bitte gib deinen Namen ein, höchstens 40 Zeichen.'; end if;
  if b !~ '^[a-z0-9][a-z0-9._-]{2,23}$' then raise exception 'Der Benutzername braucht 3 bis 24 Zeichen: kleine Buchstaben, Ziffern, Punkt oder Strich.'; end if;
  perform bisdann.passwort_pruefen(p_passwort);
  if exists (select 1 from bisdann.konten where benutzer = b) then raise exception 'Diesen Benutzernamen gibt es schon.'; end if;
  if bisdann.zu_oft('neu:' || bisdann.woher(), 40, '1 hour') or bisdann.zu_oft('neu', 400, '1 hour') then
    raise exception 'Gerade werden sehr viele Konten angelegt. Versuch es in einer Stunde noch einmal.'; end if;
  insert into bisdann.konten (benutzer, name, pw_hash, ersatz_hash)
    values (b, n, extensions.crypt(p_passwort, extensions.gen_salt('bf', 10)), extensions.crypt(c, extensions.gen_salt('bf', 8)))
    on conflict (benutzer) do nothing returning id into k;
  if k is null then raise exception 'Diesen Benutzernamen gibt es schon.'; end if;
  perform bisdann.merken('neu'), bisdann.merken('neu:' || bisdann.woher());
  return jsonb_build_object('token', bisdann.neue_sitzung(k), 'ersatzcode', c);
end $$;

create function public.bd_anmelden(p_benutzer text, p_passwort text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b text := bisdann.benutzername(p_benutzer); hier text := 'pw:' || b || ':' || bisdann.woher(); r bisdann.konten; begin
  if bisdann.zu_oft(hier, 8, '10 minutes') or bisdann.zu_oft('pw:' || b, 60, '1 hour') then
    return jsonb_build_object('fehler', 'Zu viele Versuche. Warte bitte zehn Minuten.'); end if;
  select * into r from bisdann.konten where benutzer = b;
  if not found or r.pw_hash <> extensions.crypt(coalesce(p_passwort, ''), r.pw_hash) then
    perform bisdann.merken(hier), bisdann.merken('pw:' || b);
    return jsonb_build_object('fehler', 'Benutzername oder Passwort stimmt nicht.'); end if;
  if r.gesperrt then return jsonb_build_object('fehler', 'Dieses Konto ist gesperrt.'); end if;
  return jsonb_build_object('token', bisdann.neue_sitzung(r.id));
end $$;

-- Passwort vergessen: Der Ersatzcode gilt einmal, danach gibt es einen neuen.
create function public.bd_neues_passwort(p_benutzer text, p_code text, p_neu text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b text := bisdann.benutzername(p_benutzer); hier text := 'code:' || b || ':' || bisdann.woher(); r bisdann.konten; c text := bisdann.zufall(12); begin
  perform bisdann.passwort_pruefen(p_neu);
  if bisdann.zu_oft(hier, 8, '10 minutes') or bisdann.zu_oft('code:' || b, 30, '1 hour') then
    return jsonb_build_object('fehler', 'Zu viele Versuche. Warte bitte zehn Minuten.'); end if;
  select * into r from bisdann.konten where benutzer = b;
  if not found or r.gesperrt or r.ersatz_hash <> extensions.crypt(upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')), r.ersatz_hash) then
    perform bisdann.merken(hier), bisdann.merken('code:' || b);
    return jsonb_build_object('fehler', 'Benutzername und Ersatzcode passen nicht zusammen.'); end if;
  update bisdann.konten set pw_hash = extensions.crypt(p_neu, extensions.gen_salt('bf', 10)), ersatz_hash = extensions.crypt(c, extensions.gen_salt('bf', 8)) where id = r.id;
  delete from bisdann.sitzungen where konto = r.id;
  return jsonb_build_object('token', bisdann.neue_sitzung(r.id), 'ersatzcode', c);
end $$;

-- Passwort bestätigen, mit Schutz gegen Durchprobieren. Liefert einen Fehlertext oder null.
create function bisdann.bestaetigen(p_konto uuid, p_passwort text) returns text language plpgsql set search_path = '' as $$
begin
  if bisdann.zu_oft('ja:' || p_konto, 8, '10 minutes') then return 'Zu viele Versuche. Warte bitte zehn Minuten.'; end if;
  if exists (select 1 from bisdann.konten where id = p_konto and pw_hash = extensions.crypt(coalesce(p_passwort, ''), pw_hash)) then return null; end if;
  perform bisdann.merken('ja:' || p_konto);
  return 'Das Passwort stimmt nicht.';
end $$;

create function public.bd_passwort(p_token text, p_alt text, p_neu text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); f text; begin
  perform bisdann.passwort_pruefen(p_neu);
  f := bisdann.bestaetigen(k, p_alt);
  if f is not null then return jsonb_build_object('fehler', f); end if;
  update bisdann.konten set pw_hash = extensions.crypt(p_neu, extensions.gen_salt('bf', 10)) where id = k;
  delete from bisdann.sitzungen where konto = k and token_hash <> bisdann.hash(p_token);
  return jsonb_build_object('ok', true);
end $$;

create function public.bd_ersatzcode(p_token text, p_passwort text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); f text := bisdann.bestaetigen(k, p_passwort); c text := bisdann.zufall(12); begin
  if f is not null then return jsonb_build_object('fehler', f); end if;
  update bisdann.konten set ersatz_hash = extensions.crypt(c, extensions.gen_salt('bf', 8)) where id = k;
  return jsonb_build_object('ersatzcode', c);
end $$;

create function public.bd_name(p_token text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); n text := bisdann.sauberer_name(p_name); begin
  if length(n) not between 1 and 40 then raise exception 'Bitte gib deinen Namen ein, höchstens 40 Zeichen.'; end if;
  update bisdann.konten set name = n where id = k;
  return jsonb_build_object('name', n);
end $$;

create function public.bd_abmelden(p_token text, p_adresse text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  delete from bisdann.geraete g using bisdann.sitzungen s where s.token_hash = bisdann.hash(p_token) and g.konto = s.konto and g.adresse = p_adresse;
  delete from bisdann.sitzungen where token_hash = bisdann.hash(p_token);
  return jsonb_build_object('ok', true);
end $$;

-- Löscht das Konto mit allem, was daran hängt: Nachrichten von und an diese Person, Geräte, Sitzungen.
create function public.bd_konto_loeschen(p_token text, p_passwort text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); f text := bisdann.bestaetigen(k, p_passwort); begin
  if f is not null then return jsonb_build_object('fehler', f); end if;
  delete from bisdann.konten where id = k;
  return jsonb_build_object('ok', true);
end $$;

-- ===== Nachrichten =====
-- Alles für die Listen. Geschlossene Nachrichten kommen ohne Text und ohne Hinweis auf ihre Länge.
create function public.bd_start(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); begin
  return jsonb_build_object(
    'jetzt', now(),
    'ich', (select jsonb_build_object('name', c.name, 'benutzer', c.benutzer, 'leitung', c.leitung,
      'meldungen', case when c.leitung then (select count(*) from bisdann.meldungen where erledigt_am is null) end) from bisdann.konten c where c.id = k),
    'fuer_dich', coalesce((select jsonb_agg(x.j order by x.o) from (
      select n.oeffnet_am o, jsonb_build_object('id', n.id, 'von', c.name, 'benutzer', c.benutzer, 'selbst', n.von = k,
        'oeffnet_am', n.oeffnet_am, 'geschickt_am', n.geschickt_am, 'geoeffnet_am', n.geoeffnet_am,
        'anfang', case when n.geoeffnet_am is not null then left(bisdann.auf(n.inhalt), 90) end) j
      from bisdann.nachrichten n join bisdann.konten c on c.id = n.von
      where n.an = k and not n.weg_an order by n.geoeffnet_am desc nulls first, n.oeffnet_am limit 400) x), '[]'),
    'von_dir', coalesce((select jsonb_agg(x.j order by x.g desc) from (
      select n.geschickt_am g, jsonb_build_object('id', n.id, 'an', c.name, 'benutzer', c.benutzer, 'link', n.link,
        'oeffnet_am', n.oeffnet_am, 'geschickt_am', n.geschickt_am, 'geoeffnet_am', n.geoeffnet_am, 'anfang', left(bisdann.auf(n.inhalt), 90)) j
      from bisdann.nachrichten n left join bisdann.konten c on c.id = n.an
      where n.von = k and n.an is distinct from k and not n.weg_von order by n.geschickt_am desc limit 400) x), '[]'),
    'kontakte', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'benutzer', c.benutzer) order by x.z desc) from (
        select case when n.von = k then n.an else n.von end wer, max(n.geschickt_am) z from bisdann.nachrichten n
        where (n.von = k and n.an <> k) or (n.an = k and n.von <> k and not n.weg_an) group by 1 order by 2 desc limit 6) x
      join bisdann.konten c on c.id = x.wer
      where not c.gesperrt and not exists (select 1 from bisdann.blockiert b where b.konto = k and b.wen = c.id)), '[]'),
    'blockiert', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'benutzer', c.benutzer) order by c.name)
      from bisdann.blockiert b join bisdann.konten c on c.id = b.wen where b.konto = k), '[]'));
end $$;

-- Findet Personen nur über den genauen Benutzernamen
create function public.bd_person(p_token text, p_benutzer text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); begin
  if bisdann.zu_oft('person:' || k, 120, '1 hour') then return jsonb_build_object('fehler', 'Das waren sehr viele Suchen. Versuch es in einer Stunde noch einmal.'); end if;
  perform bisdann.merken('person:' || k);
  return coalesce((select jsonb_build_object('name', name, 'benutzer', benutzer) from bisdann.konten
    where benutzer = bisdann.benutzername(p_benutzer) and not gesperrt), '{}');
end $$;

-- p_an leer: Versand per Link
create function public.bd_schicken(p_token text, p_id uuid, p_an text, p_text text, p_oeffnet_am timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); t text := trim(both E' \n\t' from replace(coalesce(p_text, ''), E'\r\n', E'\n'));
  a bisdann.nachrichten; e uuid; c text; still boolean := false; begin
  select * into a from bisdann.nachrichten where id = p_id;
  if found then
    if a.von <> k then raise exception 'Das hat nicht geklappt. Schick die Nachricht bitte noch einmal ab.'; end if;
    return jsonb_build_object('id', a.id, 'link', a.link);          -- schon angekommen, nichts verdoppeln
  end if;
  if p_id is null then raise exception 'Das hat nicht geklappt. Schick die Nachricht bitte noch einmal ab.'; end if;
  if length(t) = 0 then raise exception 'Schreib erst etwas hinein.'; end if;
  if length(t) > 5000 then raise exception 'Der Text ist zu lang. Höchstens 5000 Zeichen.'; end if;
  if p_oeffnet_am is null or p_oeffnet_am < now() + interval '20 seconds' then raise exception 'Der Zeitpunkt liegt nicht mehr in der Zukunft. Wähl einen späteren.'; end if;
  if p_oeffnet_am > now() + interval '50 years' then raise exception 'Das ist zu weit weg. Höchstens 50 Jahre.'; end if;
  if nullif(trim(p_an), '') is null then
    c := lower(bisdann.zufall(16));
  else
    select id into e from bisdann.konten where benutzer = bisdann.benutzername(p_an) and not gesperrt;
    if e is null then raise exception 'Diesen Benutzernamen gibt es nicht.'; end if;
    still := exists (select 1 from bisdann.blockiert where konto = e and wen = k);
    if e <> k and (select count(*) from bisdann.nachrichten where von = k and an = e and geoeffnet_am is null) >= 60 then
      raise exception 'Bei dieser Person liegen schon 60 ungeöffnete Nachrichten von dir.'; end if;
  end if;
  if bisdann.zu_oft('schicken:' || k, 100, '1 day') then return jsonb_build_object('fehler', 'Das waren heute schon 100 Nachrichten. Morgen geht es weiter.'); end if;
  perform bisdann.merken('schicken:' || k);
  insert into bisdann.nachrichten (id, von, an, link, inhalt, oeffnet_am, weg_an, hinweis_neu, hinweis_offen)
    values (p_id, k, e, c, bisdann.zu(t), p_oeffnet_am, still, case when still or e = k then now() end, case when still then now() end);
  return jsonb_build_object('id', p_id, 'link', c);
end $$;

-- Was sieht, wer einen Link öffnet? Name und Zeitpunkt, nie den Text.
create function public.bd_link(p_code text, p_token text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n bisdann.nachrichten; k uuid; begin
  if bisdann.zu_oft('link:' || bisdann.woher(), 600, '1 hour') then return jsonb_build_object('fehler', 'Zu viele Aufrufe. Versuch es in einer Stunde noch einmal.'); end if;
  perform bisdann.merken('link:' || bisdann.woher());
  select * into n from bisdann.nachrichten where link = lower(trim(p_code));
  if not found then return jsonb_build_object('stand', 'weg', 'jetzt', now()); end if;
  select konto into k from bisdann.sitzungen where token_hash = bisdann.hash(p_token) and ablauf > now();
  if n.an is not null and n.an is distinct from k and n.von is distinct from k then return jsonb_build_object('stand', 'vergeben', 'jetzt', now()); end if;
  return jsonb_build_object('stand', case when n.von = k then 'eigen' when n.an is null then 'frei' else 'deine' end, 'jetzt', now(),
    'id', case when k in (n.von, n.an) then n.id end, 'von', (select name from bisdann.konten where id = n.von), 'oeffnet_am', n.oeffnet_am);
end $$;

-- Wer den Link zuerst annimmt, bekommt die Nachricht
create function public.bd_annehmen(p_token text, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); i uuid; begin
  update bisdann.nachrichten set an = k, hinweis_neu = now(), hinweis_offen = case when oeffnet_am <= now() then now() end where link = lower(trim(p_code)) and an is null and von <> k returning id into i;
  if i is null then select id into i from bisdann.nachrichten where link = lower(trim(p_code)) and k in (an, von); end if;
  if i is null then raise exception 'Diese Nachricht hat schon jemand angenommen, oder sie wurde zurückgezogen.'; end if;
  return jsonb_build_object('id', i);
end $$;

-- Das Zeitschloss. Wer die Nachricht geschrieben hat, darf den eigenen Text lesen, außer bei Nachrichten an sich selbst.
create function public.bd_oeffnen(p_token text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); n bisdann.nachrichten; begin
  select * into n from bisdann.nachrichten where id = p_id and ((an = k and not weg_an) or (von = k and not weg_von));
  if not found then raise exception 'Diese Nachricht gibt es nicht mehr.'; end if;
  if n.an = k then
    if now() < n.oeffnet_am then return jsonb_build_object('zu', true, 'jetzt', now(), 'oeffnet_am', n.oeffnet_am); end if;
    if n.geoeffnet_am is null then
      update bisdann.nachrichten set geoeffnet_am = now() where id = n.id returning geoeffnet_am into n.geoeffnet_am; end if;
  end if;
  return jsonb_build_object('text', bisdann.auf(n.inhalt), 'geoeffnet_am', n.geoeffnet_am, 'jetzt', now());
end $$;

-- Vor dem Öffnen kann man eine geschickte Nachricht zurückziehen, danach nur noch aus der eigenen Liste nehmen.
create function public.bd_entfernen(p_token text, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); n bisdann.nachrichten; begin
  select * into n from bisdann.nachrichten where id = p_id and k in (von, an) for update;
  if not found then return jsonb_build_object('ok', true); end if;
  if (n.von = k and (n.geoeffnet_am is null or n.weg_an or n.an = k)) or (n.an = k and n.weg_von) then
    delete from bisdann.nachrichten where id = n.id;
  else
    update bisdann.nachrichten set weg_von = weg_von or von = k, weg_an = weg_an or an = k where id = n.id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Blockiert, wer diese Nachricht geschickt hat. Melden geht nur mit gelesenem Text.
create function public.bd_blockieren(p_token text, p_id uuid, p_melden boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); n bisdann.nachrichten; begin
  select * into n from bisdann.nachrichten where id = p_id and an = k and von <> k;
  if not found then raise exception 'Diese Nachricht gibt es nicht mehr.'; end if;
  if p_melden and n.geoeffnet_am is not null and not bisdann.zu_oft('melden:' || k, 20, '1 day') then
    perform bisdann.merken('melden:' || k);
    insert into bisdann.meldungen (von, gegen, nachricht, inhalt) values (k, n.von, n.id, n.inhalt);
  end if;
  insert into bisdann.blockiert (konto, wen) values (k, n.von) on conflict do nothing;
  update bisdann.nachrichten set weg_an = true where an = k and von = n.von and (geoeffnet_am is null or id = n.id);
  return jsonb_build_object('ok', true);
end $$;
create function public.bd_freigeben(p_token text, p_benutzer text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); begin
  delete from bisdann.blockiert b using bisdann.konten c where b.konto = k and c.id = b.wen and c.benutzer = bisdann.benutzername(p_benutzer);
  return jsonb_build_object('ok', true);
end $$;

-- ===== Leitung: gemeldete Nachrichten =====
create function public.bd_meldungen(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); begin
  if not (select leitung from bisdann.konten where id = k) then raise exception 'Das darf nur die Leitung sehen.'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'am', m.am, 'text', bisdann.auf(m.inhalt),
      'gegen', g.name, 'gegen_benutzer', g.benutzer, 'von', v.name, 'von_benutzer', v.benutzer) order by m.am)
    from bisdann.meldungen m join bisdann.konten g on g.id = m.gegen left join bisdann.konten v on v.id = m.von where m.erledigt_am is null), '[]');
end $$;
create function public.bd_meldung_erledigen(p_token text, p_id uuid, p_sperren boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); g uuid; begin
  if not (select leitung from bisdann.konten where id = k) then raise exception 'Das darf nur die Leitung.'; end if;
  update bisdann.meldungen set erledigt_am = now() where id = p_id returning gegen into g;
  if p_sperren and g is not null and g <> k then
    update bisdann.konten set gesperrt = true where id = g;
    delete from bisdann.sitzungen where konto = g;
    delete from bisdann.geraete where konto = g;
    update bisdann.nachrichten set weg_an = true where von = g and geoeffnet_am is null;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ===== Benachrichtigungen =====
create function public.bd_push_an(p_token text, p_adresse text, p_p256dh text, p_auth text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); begin
  insert into bisdann.geraete (adresse, konto, p256dh, auth) values (p_adresse, k, p_p256dh, p_auth)
    on conflict (adresse) do update set konto = k, p256dh = excluded.p256dh, auth = excluded.auth, seit = now();
  delete from bisdann.geraete where konto = k and adresse not in (select adresse from bisdann.geraete where konto = k order by seit desc limit 10);
  return jsonb_build_object('ok', true);
exception when check_violation then raise exception 'Dieser Browser wird für Benachrichtigungen nicht unterstützt.';
end $$;
create function public.bd_push_aus(p_token text, p_adresse text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid := bisdann.wer(p_token); begin
  delete from bisdann.geraete where konto = k and adresse = p_adresse;
  return jsonb_build_object('ok', true);
end $$;

-- Worüber ist jemand noch zu benachrichtigen? Der Zeitplan fragt das jede Minute.
create view bisdann.faellig with (security_invoker = true) as
  select n.id, n.von, n.an, n.oeffnet_am, 'offen' as art from bisdann.nachrichten n
    where n.hinweis_offen is null and n.an is not null and n.oeffnet_am <= now() and n.oeffnet_am > now() - interval '1 day'
      and n.geoeffnet_am is null and not n.weg_an and exists (select 1 from bisdann.geraete g where g.konto = n.an)
  union all
  select n.id, n.von, n.an, n.oeffnet_am, 'neu' from bisdann.nachrichten n
    where n.hinweis_neu is null and n.an is not null and n.geschickt_am > now() - interval '1 day' and n.oeffnet_am > now()
      and n.geoeffnet_am is null and not n.weg_an and exists (select 1 from bisdann.geraete g where g.konto = n.an);
revoke all on bisdann.faellig from public, anon, authenticated;

-- Holt die fälligen Hinweise ab und hakt sie ab. Mehrere neue Nachrichten einer Person werden ein Hinweis.
create function public.bd_push_abholen() returns jsonb
language sql security definer set search_path = '' as $$
  with f as materialized (select * from bisdann.faellig order by oeffnet_am limit 400),
  a as (update bisdann.nachrichten n set hinweis_offen = case when f.art = 'offen' then now() else n.hinweis_offen end,
          hinweis_neu = case when f.art = 'neu' then now() else n.hinweis_neu end
        from f where n.id = f.id and case when f.art = 'offen' then n.hinweis_offen is null else n.hinweis_neu is null end
        returning n.id, n.von, n.an, n.oeffnet_am, f.art),
  p as (
    select a.an, jsonb_build_object('art', 'offen', 'id', a.id, 'von', c.name, 'selbst', a.von = a.an) as inhalt
      from a join bisdann.konten c on c.id = a.von where a.art = 'offen'
    union all
    select a.an, jsonb_build_object('art', 'neu', 'id', (array_agg(a.id order by a.oeffnet_am))[1], 'von', c.name, 'anzahl', count(*), 'zeit', min(a.oeffnet_am))
      from a join bisdann.konten c on c.id = a.von where a.art = 'neu' group by a.an, a.von, c.name)
  select coalesce(jsonb_agg(jsonb_build_object('adresse', g.adresse, 'p256dh', g.p256dh, 'auth', g.auth, 'inhalt', p.inhalt)), '[]')
  from p join bisdann.geraete g on g.konto = p.an $$;
create function public.bd_push_weg(p_adresse text) returns void language sql security definer set search_path = '' as $$
  delete from bisdann.geraete where adresse = p_adresse $$;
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
  delete from bisdann.nachrichten where an is null and greatest(oeffnet_am, geschickt_am) < now() - interval '1 year';
  delete from bisdann.meldungen where erledigt_am < now() - interval '90 days' $$;

-- ===== Rechte =====
revoke all on all functions in schema bisdann from public, anon, authenticated;
do $$ declare f record; begin
  for f in select p.oid::regprocedure as wer, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'bd\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.wer);
    if f.proname in ('bd_push_abholen', 'bd_push_weg', 'bd_push_schluessel') then execute format('grant execute on function %s to service_role', f.wer);
    else execute format('grant execute on function %s to anon, authenticated, service_role', f.wer); end if;
  end loop;
end $$;
