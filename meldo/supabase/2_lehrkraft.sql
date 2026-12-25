-- Meldo: Hilfsfunktionen und Lehrkraft
create function meldo.hash(t text) returns text language sql immutable set search_path = meldo, extensions
as $$ select encode(digest(coalesce(t, ''), 'sha256'), 'hex') $$;

create function meldo.zufall(n int) returns text language sql volatile set search_path = meldo, extensions as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + get_byte(b.r, i) % 32, 1), '')
  from (select gen_random_bytes(n) r) b, generate_series(0, n - 1) i $$;

create function meldo.neuer_code() returns text language plpgsql volatile set search_path = meldo, extensions as $$
declare c text; begin
  loop c := zufall(6); exit when not exists (select 1 from klassen where code = c); end loop; return c;
end $$;

create function meldo.schuljahr_jetzt() returns text language sql stable set search_path = meldo as $$
  select j || '/' || lpad(((j + 1) % 100)::text, 2, '0')
  from (select extract(year from heute())::int - case when extract(month from heute()) < 8 then 1 else 0 end j) x $$;

create function meldo.neue_sitzung(p_lehrkraft uuid, p_lernender uuid) returns text
language plpgsql set search_path = meldo, extensions as $$
declare t text := encode(gen_random_bytes(24), 'hex'); begin
  delete from sitzungen where ablauf < now();
  insert into sitzungen values (hash(t), p_lehrkraft, p_lernender, now() + interval '180 days');
  return t;
end $$;

create function meldo.lehrkraft(p_token text) returns uuid language plpgsql set search_path = meldo, extensions as $$
declare r sitzungen; begin
  select * into r from sitzungen where token_hash = hash(p_token) and ablauf > now() and lehrkraft_id is not null;
  if not found then raise exception 'Nicht angemeldet'; end if;
  if r.ablauf < now() + interval '150 days' then
    update sitzungen set ablauf = now() + interval '180 days' where token_hash = r.token_hash; end if;
  return r.lehrkraft_id;
end $$;

-- Höchstens 8 Fehlversuche in 10 Minuten je Konto
create function meldo.gesperrt(p text) returns boolean language sql stable set search_path = meldo
as $$ select count(*) >= 8 from anmeldeversuche where schluessel = p and am > now() - interval '10 minutes' $$;
create function meldo.fehlversuch(p text) returns void language sql set search_path = meldo as $$
  delete from anmeldeversuche where am < now() - interval '1 day';
  insert into anmeldeversuche(schluessel) values (p) $$;

create function meldo.norm(t text) returns text language sql immutable set search_path = meldo
as $$ select trim(regexp_replace(regexp_replace(lower(coalesce(t, '')), '[[:punct:]]', '', 'g'), '\s+', ' ', 'g')) $$;

create function meldo.auswerten(f meldo.fragen, p_wahl text, p_text text) returns boolean
language sql immutable set search_path = meldo as $$
  select case
    when f.typ = 'auswahl' then case when jsonb_array_length(f.richtig) = 0 or p_wahl is null then null else f.richtig ? p_wahl end
    when jsonb_array_length(f.loesungen) = 0 then null
    else exists (select 1 from jsonb_array_elements_text(f.loesungen) l(x) where norm(x) <> '' and norm(x) = norm(p_text)) end $$;

create function meldo.freier_benutzer(p_name text) returns text language plpgsql volatile set search_path = meldo, extensions as $$
declare b text; k text; begin
  b := translate(lower(split_part(trim(p_name), ' ', 1)), 'äöüáàâéèêëíìîïóòôúùûçğışñ', 'aouaaaeeeeiiiiooouuucgisn');
  b := coalesce(nullif(left(regexp_replace(b, '[^a-z0-9]', '', 'g'), 16), ''), 'person');
  loop k := b || '.' || lower(zufall(3)); exit when not exists (select 1 from lernende where benutzer = k); end loop;
  return k;
end $$;

create function meldo.ist_mitglied(p_stunde uuid, p_lernender uuid) returns boolean language sql stable set search_path = meldo as $$
  select exists (select 1 from stunden s join faecher f on f.id = s.fach_id join mitglieder m on m.klasse_id = f.klasse_id
                 where s.id = p_stunde and m.lernender_id = p_lernender) $$;

-- ---------- Konto ----------
create function public.meldo_l_registrieren(p_benutzer text, p_passwort text, p_name text) returns jsonb
language plpgsql security definer set search_path = meldo, extensions as $$
declare b text := lower(trim(coalesce(p_benutzer, ''))); i uuid; begin
  if b !~ '^[a-z0-9._-]{3,30}$' then raise exception 'Benutzername: 3 bis 30 Zeichen, nur Buchstaben, Ziffern, Punkt und Strich.'; end if;
  if length(coalesce(p_passwort, '')) < 10 then raise exception 'Das Passwort braucht mindestens 10 Zeichen.'; end if;
  if exists (select 1 from lehrkraefte where benutzer = b) then raise exception 'Dieser Benutzername ist vergeben.'; end if;
  if gesperrt('neu') then raise exception 'Gerade werden zu viele Konten angelegt. Bitte in 10 Minuten noch einmal.'; end if;
  perform fehlversuch('neu');
  insert into lehrkraefte(benutzer, name, pw_hash, schuljahr)
  values (b, left(coalesce(nullif(trim(p_name), ''), b), 60), crypt(p_passwort, gen_salt('bf', 8)), schuljahr_jetzt()) returning id into i;
  return jsonb_build_object('token', neue_sitzung(i, null));
end $$;

create function public.meldo_l_anmelden(p_benutzer text, p_passwort text) returns jsonb
language plpgsql security definer set search_path = meldo, extensions as $$
declare b text := lower(trim(coalesce(p_benutzer, ''))); r lehrkraefte; begin
  if gesperrt('l:' || b) then return jsonb_build_object('fehler', 'Zu viele Fehlversuche. Bitte in 10 Minuten noch einmal.'); end if;
  select * into r from lehrkraefte where benutzer = b;
  if not found or r.pw_hash <> crypt(coalesce(p_passwort, ''), r.pw_hash) then
    perform fehlversuch('l:' || b); return jsonb_build_object('fehler', 'Benutzername oder Passwort stimmt nicht.'); end if;
  return jsonb_build_object('token', neue_sitzung(r.id, null));
end $$;

create function public.meldo_abmelden(p_token text) returns void language sql security definer set search_path = meldo, extensions
as $$ delete from sitzungen where token_hash = hash(p_token) $$;

create function public.meldo_l_passwort(p_token text, p_alt text, p_neu text) returns jsonb
language plpgsql security definer set search_path = meldo, extensions as $$
declare lid uuid := lehrkraft(p_token); begin
  if gesperrt('lp:' || lid) then return jsonb_build_object('fehler', 'Zu viele Fehlversuche. Bitte in 10 Minuten noch einmal.'); end if;
  if not exists (select 1 from lehrkraefte where id = lid and pw_hash = crypt(coalesce(p_alt, ''), pw_hash)) then
    perform fehlversuch('lp:' || lid); return jsonb_build_object('fehler', 'Das bisherige Passwort stimmt nicht.'); end if;
  if length(coalesce(p_neu, '')) < 10 then return jsonb_build_object('fehler', 'Das neue Passwort braucht mindestens 10 Zeichen.'); end if;
  update lehrkraefte set pw_hash = crypt(p_neu, gen_salt('bf', 8)) where id = lid;
  delete from sitzungen where lehrkraft_id = lid and token_hash <> hash(p_token);
  return jsonb_build_object('ok', true);
end $$;

-- Neue Zugangsdaten für Lernende. Nur für Konten, die über diese Lehrkraft entstanden sind.
create function public.meldo_l_zugang(p_token text, p_klasse uuid, p_ids uuid[]) returns jsonb
language plpgsql security definer set search_path = meldo, extensions as $$
declare lid uuid := lehrkraft(p_token); r record; pw text; aus jsonb := '[]'; begin
  for r in select l.id, l.benutzer, m.name, l.heimat from mitglieder m join klassen k on k.id = m.klasse_id join lernende l on l.id = m.lernender_id
           where k.id = p_klasse and k.lehrkraft_id = lid and not m.weg and m.lernender_id = any(p_ids) order by m.name loop
    if r.heimat is distinct from lid then
      aus := aus || jsonb_build_object('name', r.name, 'benutzer', r.benutzer, 'passwort', null); continue; end if;
    pw := lower(zufall(8));
    update lernende set pw_hash = crypt(pw, gen_salt('bf', 6)) where id = r.id;
    delete from sitzungen where lernender_id = r.id;
    update mitglieder set weg = weg where klasse_id = p_klasse and lernender_id = r.id;
    aus := aus || jsonb_build_object('name', r.name, 'benutzer', r.benutzer, 'passwort', pw);
  end loop;
  return aus;
end $$;

-- ---------- Abgleich ----------
-- Eine Änderung vom Gerät der Lehrkraft. Alle Arten lassen sich gefahrlos wiederholen.
create function meldo.aenderung(lid uuid, t text, d jsonb) returns void
language plpgsql set search_path = meldo, extensions as $$
declare
  i uuid := nullif(d->>'id', '')::uuid; w boolean := coalesce((d->>'weg')::boolean, false);
  n text := nullif(trim(regexp_replace(coalesce(d->>'name', ''), '\s+', ' ', 'g')), '');
  st stunden; fr fragen; k jsonb; f jsonb; jahr text;
begin
  if t = 'profil' then
    update lehrkraefte set name = coalesce(left(n, 60), name) where id = lid;

  elsif t = 'schuljahr' then
    if coalesce(d->>'name', '') !~ '^\d{4}/\d{2}$' then raise exception 'Schuljahr bitte als 2026/27 angeben.'; end if;
    jahr := d->>'name';
    for k in select * from jsonb_array_elements(coalesce(d->'klassen', '[]')) loop
      if not exists (select 1 from klassen where id = (k->>'alt')::uuid and lehrkraft_id = lid) then raise exception 'Klasse nicht gefunden.'; end if;
      continue when exists (select 1 from klassen where id = (k->>'id')::uuid);
      insert into klassen(id, lehrkraft_id, schuljahr, name, code) values ((k->>'id')::uuid, lid, jahr, left(trim(k->>'name'), 40), neuer_code());
      insert into mitglieder(klasse_id, lernender_id, name)
        select (k->>'id')::uuid, lernender_id, name from mitglieder where klasse_id = (k->>'alt')::uuid and not weg;
      for f in select * from jsonb_array_elements(coalesce(k->'faecher', '[]')) loop
        insert into faecher(id, lehrkraft_id, klasse_id, name, skala, grundnote, schritt, anteil_muendlich, rueck_sichtbar)
          select (f->>'id')::uuid, lid, (k->>'id')::uuid, name, skala, grundnote, schritt, anteil_muendlich, rueck_sichtbar
          from faecher where id = (f->>'alt')::uuid and lehrkraft_id = lid;
      end loop;
    end loop;
    update stunden s set status = 'beendet' from faecher fa join klassen kl on kl.id = fa.klasse_id
      where fa.id = s.fach_id and s.lehrkraft_id = lid and s.status = 'offen' and kl.schuljahr <> jahr;
    update lehrkraefte set schuljahr = jahr where id = lid;

  elsif t = 'klasse' then
    update klassen set name = coalesce(left(n, 40), name), weg = case when d ? 'weg' then w else weg end,
      code = case when (d->>'code_neu')::boolean then neuer_code() else code end where id = i and lehrkraft_id = lid;
    if not found and not w then
      if n is null then raise exception 'Der Klassenname fehlt.'; end if;
      insert into klassen(id, lehrkraft_id, schuljahr, name, code)
      values (i, lid, coalesce(d->>'schuljahr', (select schuljahr from lehrkraefte where id = lid)), left(n, 40), neuer_code());
    end if;

  elsif t = 'mitglied' then
    if not exists (select 1 from klassen where id = (d->>'klasse_id')::uuid and lehrkraft_id = lid) then raise exception 'Klasse nicht gefunden.'; end if;
    update mitglieder set name = coalesce(left(n, 40), name), weg = case when d ? 'weg' then w else weg end
      where klasse_id = (d->>'klasse_id')::uuid and lernender_id = i;
    if not found and not w then
      if n is null then raise exception 'Der Name fehlt.'; end if;
      if not exists (select 1 from lernende where id = i) then
        insert into lernende(id, benutzer, name, heimat) values (i, freier_benutzer(n), left(n, 40), lid);
      elsif not exists (select 1 from mitglieder m join klassen kl on kl.id = m.klasse_id where m.lernender_id = i and kl.lehrkraft_id = lid) then
        raise exception 'Person nicht gefunden.';
      end if;
      insert into mitglieder(klasse_id, lernender_id, name) values ((d->>'klasse_id')::uuid, i, left(n, 40));
    end if;

  elsif t = 'fach' then
    update faecher set name = coalesce(left(n, 40), name), skala = coalesce(d->>'skala', skala), grundnote = coalesce(left(d->>'grundnote', 4), grundnote),
      schritt = coalesce((d->>'schritt')::numeric, schritt), anteil_muendlich = coalesce((d->>'anteil_muendlich')::int, anteil_muendlich),
      rueck_sichtbar = coalesce((d->>'rueck_sichtbar')::boolean, rueck_sichtbar), weg = case when d ? 'weg' then w else weg end
      where id = i and lehrkraft_id = lid;
    if not found and not w then
      if n is null then raise exception 'Der Fachname fehlt.'; end if;
      if not exists (select 1 from klassen where id = (d->>'klasse_id')::uuid and lehrkraft_id = lid) then raise exception 'Klasse nicht gefunden.'; end if;
      insert into faecher(id, lehrkraft_id, klasse_id, name) values (i, lid, (d->>'klasse_id')::uuid, left(n, 40));
    end if;

  elsif t = 'stunde' then
    select * into st from stunden where id = i and lehrkraft_id = lid;
    if not found then
      if w then return; end if;
      if not exists (select 1 from faecher where id = (d->>'fach_id')::uuid and lehrkraft_id = lid) then raise exception 'Fach nicht gefunden.'; end if;
      insert into stunden(id, lehrkraft_id, fach_id, datum, status, erstellt_am)
      values (i, lid, (d->>'fach_id')::uuid, coalesce((d->>'datum')::date, heute()), 'geplant', least(coalesce((d->>'erstellt_am')::timestamptz, now()), now())) returning * into st;
    end if;
    if d->>'status' = 'offen' then
      update stunden s set status = 'beendet' from faecher a, faecher b
        where a.id = st.fach_id and b.klasse_id = a.klasse_id and s.fach_id = b.id and s.status = 'offen' and s.id <> i;
    end if;
    update stunden set datum = coalesce((d->>'datum')::date, datum), status = coalesce(d->>'status', status),
      titel = case when d ? 'titel' then left(nullif(trim(d->>'titel'), ''), 80) else titel end, weg = case when d ? 'weg' then w else weg end where id = i;
    if d->>'status' = 'beendet' then
      update fragen set status = 'geschlossen' where stunde_id = i and status = 'offen';
      update beitraege set hand = 'runter' where stunde_id = i and hand = 'oben';
    end if;

  elsif t = 'leistung' then
    if not exists (select 1 from leistungen l join faecher a on a.id = l.fach_id where l.id = i and a.lehrkraft_id = lid) then
      if w then return; end if;
      if not exists (select 1 from faecher where id = (d->>'fach_id')::uuid and lehrkraft_id = lid) then raise exception 'Fach nicht gefunden.'; end if;
      insert into leistungen(id, fach_id, halbjahr, bereich, titel, datum)
      values (i, (d->>'fach_id')::uuid, (d->>'halbjahr')::int, d->>'bereich', left(trim(d->>'titel'), 60), (d->>'datum')::date);
    end if;
    update leistungen set halbjahr = coalesce((d->>'halbjahr')::int, halbjahr), bereich = coalesce(d->>'bereich', bereich),
      titel = coalesce(left(nullif(trim(d->>'titel'), ''), 60), titel), datum = coalesce((d->>'datum')::date, datum),
      gewicht = coalesce((d->>'gewicht')::numeric, gewicht), weg = case when d ? 'weg' then w else weg end where id = i;

  elsif t = 'note' then
    if not exists (select 1 from leistungen l join faecher a on a.id = l.fach_id join mitglieder m on m.klasse_id = a.klasse_id
      where l.id = (d->>'leistung_id')::uuid and a.lehrkraft_id = lid and m.lernender_id = (d->>'lernender_id')::uuid) then raise exception 'Eintrag nicht gefunden.'; end if;
    insert into noten(leistung_id, lernender_id, note, wert)
    values ((d->>'leistung_id')::uuid, (d->>'lernender_id')::uuid, left(d->>'note', 4), (d->>'wert')::numeric)
    on conflict (leistung_id, lernender_id) do update set note = excluded.note, wert = excluded.wert;

  elsif t = 'endnote' then
    if not exists (select 1 from faecher a join mitglieder m on m.klasse_id = a.klasse_id
      where a.id = (d->>'fach_id')::uuid and a.lehrkraft_id = lid and m.lernender_id = (d->>'lernender_id')::uuid) then raise exception 'Eintrag nicht gefunden.'; end if;
    insert into endnoten(fach_id, lernender_id, halbjahr, art, note, wert, notiz)
    values ((d->>'fach_id')::uuid, (d->>'lernender_id')::uuid, (d->>'halbjahr')::int, d->>'art', left(d->>'note', 4), (d->>'wert')::numeric, left(nullif(trim(d->>'notiz'), ''), 1000))
    on conflict (fach_id, lernender_id, halbjahr, art) do update set
      note = case when d ? 'note' then excluded.note else endnoten.note end, wert = case when d ? 'note' then excluded.wert else endnoten.wert end,
      notiz = case when d ? 'notiz' then excluded.notiz else endnoten.notiz end;

  else
    -- Alles Weitere gehört zu einer Stunde
    if t = 'frage' then select f2.* into fr from fragen f2 join stunden s on s.id = f2.stunde_id where f2.id = i and s.lehrkraft_id = lid;
      if w and fr.id is null then return; end if; end if;
    select s.* into st from stunden s where s.lehrkraft_id = lid and s.id = coalesce((d->>'stunde_id')::uuid, fr.stunde_id,
      (select stunde_id from beitraege where t = 'beitrag' and id = i));
    if not found then if w then return; end if; raise exception 'Stunde nicht gefunden.'; end if;
    if d ? 'lernender_id' and not ist_mitglied(st.id, (d->>'lernender_id')::uuid) then raise exception 'Person nicht gefunden.'; end if;

    if t = 'nachricht' then
      if length(trim(coalesce(d->>'text', ''))) not between 1 and 2000 then raise exception 'Nachricht: 1 bis 2000 Zeichen.'; end if;
      if d->>'an' is not null and not ist_mitglied(st.id, (d->>'an')::uuid) then raise exception 'Person nicht gefunden.'; end if;
      insert into nachrichten(id, stunde_id, an, bezug_id, text)
      values (i, st.id, (d->>'an')::uuid, (select id from beitraege where id = (d->>'bezug_id')::uuid and stunde_id = st.id), trim(d->>'text')) on conflict (id) do nothing;
      update beitraege set gesehen = true where id = (d->>'bezug_id')::uuid and stunde_id = st.id and not gesehen;

    elsif t = 'frage' then
      if fr.id is null then
        insert into fragen(id, stunde_id, typ) values (i, st.id, d->>'typ'); end if;
      if d->>'status' = 'offen' then update fragen set status = 'geschlossen' where stunde_id = st.id and status = 'offen' and id <> i; end if;
      update fragen set text = case when d ? 'text' then left(nullif(trim(d->>'text'), ''), 1000) else text end,
        optionen = case when jsonb_typeof(d->'optionen') = 'array' and jsonb_array_length(d->'optionen') <= 6 then d->'optionen' else optionen end,
        richtig = case when jsonb_typeof(d->'richtig') = 'array' then d->'richtig' else richtig end,
        loesungen = case when jsonb_typeof(d->'loesungen') = 'array' and jsonb_array_length(d->'loesungen') <= 20 then d->'loesungen' else loesungen end,
        status = coalesce(d->>'status', status), aufgeloest = coalesce((d->>'aufgeloest')::boolean, aufgeloest),
        gestartet_am = case when d->>'status' = 'offen' then coalesce(gestartet_am, now()) else gestartet_am end,
        weg = case when d ? 'weg' then w else weg end where id = i returning * into fr;
      update beitraege b set richtig = auswerten(fr, b.wahl, b.text)
        where b.frage_id = i and not b.richtig_manuell and b.richtig is distinct from auswerten(fr, b.wahl, b.text);

    elsif t = 'beitrag' then
      if not exists (select 1 from beitraege where id = i) then
        if w then return; end if;
        insert into beitraege(id, stunde_id, lernender_id, art, gesehen, erstellt_am)
        values (i, st.id, (d->>'lernender_id')::uuid, 'lehrer', true, least(coalesce((d->>'erstellt_am')::timestamptz, now()), now()));
      end if;
      update beitraege b set gesehen = coalesce((d->>'gesehen')::boolean, gesehen), sterne = coalesce((d->>'sterne')::int, sterne),
        minus = coalesce((d->>'minus')::int, minus), zaehlt = case when b.art = 'lehrer' then coalesce((d->>'zaehlt')::boolean, zaehlt) else zaehlt end, hand = case when b.art = 'hand' then coalesce(d->>'hand', hand) else hand end,
        dran_am = case when d->>'hand' = 'dran' then now() else dran_am end,
        richtig = case when d ? 'richtig' then coalesce((d->>'richtig')::boolean, (select auswerten(f3, b.wahl, b.text) from fragen f3 where f3.id = b.frage_id)) else richtig end,
        richtig_manuell = case when d ? 'richtig' then d->>'richtig' is not null else richtig_manuell end,
        weg = case when d ? 'weg' and b.art = 'lehrer' then w else weg end where id = i and stunde_id = st.id;

    elsif t = 'tagesnote' then
      insert into tagesnoten(stunde_id, lernender_id, anwesend, note, wert)
      values (st.id, (d->>'lernender_id')::uuid, (d->>'anwesend')::boolean, left(d->>'note', 4), (d->>'wert')::numeric)
      on conflict (stunde_id, lernender_id) do update set
        anwesend = case when d ? 'anwesend' then excluded.anwesend else tagesnoten.anwesend end,
        note = case when d ? 'note' then excluded.note else tagesnoten.note end, wert = case when d ? 'note' then excluded.wert else tagesnoten.wert end;
    else raise exception 'Unbekannte Änderung: %', t; end if;
  end if;
end $$;

create function public.meldo_l_sync(p_token text, p_aenderungen jsonb default '[]', p_seit bigint default 0) returns jsonb
language plpgsql security definer set search_path = meldo, extensions as $$
declare lid uuid := lehrkraft(p_token); a jsonb; fehler jsonb := '[]'; seit bigint := greatest(coalesce(p_seit, 0), 0); stand bigint; grenze bigint; begin
  if jsonb_array_length(coalesce(p_aenderungen, '[]')) > 500 then raise exception 'Zu viele Änderungen auf einmal.'; end if;
  for a in select * from jsonb_array_elements(coalesce(p_aenderungen, '[]')) loop
    begin perform aenderung(lid, a->>'t', a->'d');
    exception when others then
      fehler := fehler || jsonb_build_object('nr', a->'nr', 'text', case when sqlstate = 'P0001' then sqlerrm else 'Eine Änderung konnte nicht gespeichert werden.' end);
    end;
  end loop;
  if seit = 0 then -- beim vollständigen Laden: seit 30 Tagen Gelöschtes endgültig entfernen
    delete from klassen where lehrkraft_id = lid and weg and geaendert_am < now() - interval '30 days';
    delete from faecher where lehrkraft_id = lid and weg and geaendert_am < now() - interval '30 days';
    delete from stunden where lehrkraft_id = lid and weg and geaendert_am < now() - interval '30 days';
    delete from leistungen l using faecher f where f.id = l.fach_id and f.lehrkraft_id = lid and l.weg and l.geaendert_am < now() - interval '30 days';
  end if;
  select greatest(last_value - 20, seit) into stand from rev_seq;
  select x.rev into grenze from (select b.rev from beitraege b join stunden s on s.id = b.stunde_id
    where s.lehrkraft_id = lid and b.rev > seit order by b.rev limit 4000) x order by x.rev desc offset 0 limit 1;
  if (select count(*) from (select 1 from beitraege b join stunden s on s.id = b.stunde_id where s.lehrkraft_id = lid and b.rev > seit limit 4001) y) <= 4000 then grenze := null; end if;
  return jsonb_build_object(
    'stand', coalesce(grenze, stand), 'mehr', grenze is not null, 'fehler', fehler, 'heute', heute(),
    'ich', (select jsonb_build_object('name', name, 'benutzer', benutzer, 'schuljahr', schuljahr) from lehrkraefte where id = lid),
    'online', coalesce((select jsonb_agg(w.lernender_id) from anwesenheit w join stunden s on s.id = w.stunde_id
        where s.lehrkraft_id = lid and s.status = 'offen' and w.zuletzt > now() - interval '30 seconds'), '[]'),
    'klassen', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'schuljahr', schuljahr, 'code', code, 'weg', weg, 'rev', rev))
        from klassen where lehrkraft_id = lid and rev > seit), '[]'),
    'mitglieder', coalesce((select jsonb_agg(jsonb_build_object('klasse_id', m.klasse_id, 'lernender_id', m.lernender_id, 'name', m.name, 'benutzer', l.benutzer, 'eigen', l.heimat is not distinct from lid, 'zugang', l.pw_hash is not null, 'weg', m.weg, 'rev', m.rev))
        from mitglieder m join klassen k on k.id = m.klasse_id join lernende l on l.id = m.lernender_id where k.lehrkraft_id = lid and m.rev > seit), '[]'),
    'faecher', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'klasse_id', klasse_id, 'name', name, 'skala', skala, 'grundnote', grundnote, 'schritt', schritt,
        'anteil_muendlich', anteil_muendlich, 'rueck_sichtbar', rueck_sichtbar, 'weg', weg, 'rev', rev)) from faecher where lehrkraft_id = lid and rev > seit), '[]'),
    'stunden', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'fach_id', fach_id, 'datum', datum, 'titel', titel, 'status', status, 'erstellt_am', erstellt_am, 'weg', weg, 'rev', rev))
        from stunden where lehrkraft_id = lid and rev > seit), '[]'),
    'fragen', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'stunde_id', f.stunde_id, 'typ', f.typ, 'text', f.text, 'optionen', f.optionen, 'richtig', f.richtig, 'loesungen', f.loesungen,
        'status', f.status, 'aufgeloest', f.aufgeloest, 'gestartet_am', f.gestartet_am, 'erstellt_am', f.erstellt_am, 'weg', f.weg, 'rev', f.rev))
        from fragen f join stunden s on s.id = f.stunde_id where s.lehrkraft_id = lid and f.rev > seit), '[]'),
    'beitraege', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'stunde_id', b.stunde_id, 'lernender_id', b.lernender_id, 'art', b.art, 'frage_id', b.frage_id, 'wahl', b.wahl, 'text', b.text,
        'richtig', b.richtig, 'hand', b.hand, 'dran_am', b.dran_am, 'zaehlt', b.zaehlt, 'gesehen', b.gesehen, 'sterne', b.sterne, 'minus', b.minus, 'erstellt_am', b.erstellt_am, 'weg', b.weg, 'rev', b.rev))
        from beitraege b join stunden s on s.id = b.stunde_id where s.lehrkraft_id = lid and b.rev > seit and (grenze is null or b.rev <= grenze)), '[]'),
    'nachrichten', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'stunde_id', n.stunde_id, 'an', n.an, 'bezug_id', n.bezug_id, 'text', n.text, 'erstellt_am', n.erstellt_am, 'rev', n.rev))
        from nachrichten n join stunden s on s.id = n.stunde_id where s.lehrkraft_id = lid and n.rev > seit), '[]'),
    'anwesenheit', coalesce((select jsonb_agg(jsonb_build_object('stunde_id', w.stunde_id, 'lernender_id', w.lernender_id, 'rev', w.rev))
        from anwesenheit w join stunden s on s.id = w.stunde_id where s.lehrkraft_id = lid and w.rev > seit), '[]'),
    'tagesnoten', coalesce((select jsonb_agg(jsonb_build_object('stunde_id', t.stunde_id, 'lernender_id', t.lernender_id, 'anwesend', t.anwesend, 'note', t.note, 'wert', t.wert, 'rev', t.rev))
        from tagesnoten t join stunden s on s.id = t.stunde_id where s.lehrkraft_id = lid and t.rev > seit), '[]'),
    'leistungen', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'fach_id', l.fach_id, 'halbjahr', l.halbjahr, 'bereich', l.bereich, 'titel', l.titel, 'datum', l.datum, 'gewicht', l.gewicht, 'weg', l.weg, 'rev', l.rev))
        from leistungen l join faecher f on f.id = l.fach_id where f.lehrkraft_id = lid and l.rev > seit), '[]'),
    'noten', coalesce((select jsonb_agg(jsonb_build_object('leistung_id', o.leistung_id, 'lernender_id', o.lernender_id, 'note', o.note, 'wert', o.wert, 'rev', o.rev))
        from noten o join leistungen l on l.id = o.leistung_id join faecher f on f.id = l.fach_id where f.lehrkraft_id = lid and o.rev > seit), '[]'),
    'endnoten', coalesce((select jsonb_agg(jsonb_build_object('fach_id', e.fach_id, 'lernender_id', e.lernender_id, 'halbjahr', e.halbjahr, 'art', e.art, 'note', e.note, 'wert', e.wert, 'notiz', e.notiz, 'rev', e.rev))
        from endnoten e join faecher f on f.id = e.fach_id where f.lehrkraft_id = lid and e.rev > seit), '[]'));
end $$;
