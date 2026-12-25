-- Meldo: Lernende
create function meldo.lernende_id(p_token text) returns uuid language plpgsql set search_path = meldo, extensions as $$
declare r sitzungen; begin
  select * into r from sitzungen where token_hash = hash(p_token) and ablauf > now() and lernender_id is not null;
  if not found then raise exception 'Nicht angemeldet'; end if;
  if r.ablauf < now() + interval '150 days' then
    update sitzungen set ablauf = now() + interval '180 days' where token_hash = r.token_hash; end if;
  return r.lernender_id;
end $$;

-- Laufende Stunde von heute, an der die Person teilnehmen darf. Nachtrag: ohne Netz geschriebene Nachrichten kommen auch nach dem Ende noch an.
create function meldo.laufende_stunde(p_lernender uuid, p_stunde uuid, p_nachtrag boolean default false) returns meldo.stunden language plpgsql set search_path = meldo as $$
declare st stunden; begin
  select s.* into st from stunden s join faecher f on f.id = s.fach_id join klassen k on k.id = f.klasse_id
    join mitglieder m on m.klasse_id = k.id and m.lernender_id = p_lernender and not m.weg
    where s.id = p_stunde and (s.status = 'offen' or p_nachtrag and s.status = 'beendet') and s.datum = heute() and not s.weg and not f.weg and not k.weg;
  if not found then raise exception 'Die Stunde ist beendet.'; end if;
  if (select count(*) from beitraege where stunde_id = p_stunde and lernender_id = p_lernender) >= 300 then raise exception 'Zu viele Einträge in dieser Stunde.'; end if;
  insert into anwesenheit(stunde_id, lernender_id) values (p_stunde, p_lernender)
    on conflict (stunde_id, lernender_id) do update set zuletzt = now();
  return st;
end $$;

-- Mehrere Meldungen innerhalb von 20 Sekunden zählen einmal
create function meldo.zaehlt_neu(p_stunde uuid, p_lernender uuid) returns boolean language sql stable set search_path = meldo as $$
  select not exists (select 1 from beitraege where stunde_id = p_stunde and lernender_id = p_lernender and zaehlt and erstellt_am > now() - interval '20 seconds') $$;

create function public.meldo_s_registrieren(p_benutzer text, p_passwort text, p_name text, p_code text) returns jsonb
language plpgsql security definer set search_path = meldo, extensions as $$
declare b text := lower(trim(coalesce(p_benutzer, ''))); n text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')); k klassen; i uuid; begin
  if length(n) not between 2 and 40 then raise exception 'Bitte deinen Namen eingeben (2 bis 40 Zeichen).'; end if;
  if b !~ '^[a-z0-9._-]{3,30}$' then raise exception 'Benutzername: 3 bis 30 Zeichen, nur Buchstaben, Ziffern, Punkt und Strich.'; end if;
  if length(coalesce(p_passwort, '')) < 8 then raise exception 'Das Passwort braucht mindestens 8 Zeichen.'; end if;
  select kl.* into k from klassen kl join lehrkraefte l on l.id = kl.lehrkraft_id and l.schuljahr = kl.schuljahr
    where kl.code = upper(trim(coalesce(p_code, ''))) and not kl.weg;
  if not found then perform pg_sleep(0.5); raise exception 'Diesen Klassencode gibt es nicht.'; end if;
  if exists (select 1 from lernende where benutzer = b) then raise exception 'Dieser Benutzername ist vergeben.'; end if;
  insert into lernende(benutzer, name, pw_hash, heimat) values (b, n, crypt(p_passwort, gen_salt('bf', 8)), k.lehrkraft_id) returning id into i;
  insert into mitglieder(klasse_id, lernender_id, name) values (k.id, i, n);
  return jsonb_build_object('token', neue_sitzung(null, i), 'klasse', k.id);
end $$;

create function public.meldo_s_anmelden(p_benutzer text, p_passwort text) returns jsonb
language plpgsql security definer set search_path = meldo, extensions as $$
declare b text := lower(trim(coalesce(p_benutzer, ''))); r lernende; begin
  if gesperrt('s:' || b) then return jsonb_build_object('fehler', 'Zu viele Fehlversuche. Bitte in 10 Minuten noch einmal.'); end if;
  select * into r from lernende where benutzer = b;
  if not found or r.pw_hash is null or r.pw_hash <> crypt(coalesce(p_passwort, ''), r.pw_hash) then
    perform fehlversuch('s:' || b); return jsonb_build_object('fehler', 'Benutzername oder Passwort stimmt nicht.'); end if;
  return jsonb_build_object('token', neue_sitzung(null, r.id));
end $$;

create function public.meldo_s_passwort(p_token text, p_alt text, p_neu text) returns jsonb
language plpgsql security definer set search_path = meldo, extensions as $$
declare sid uuid := lernende_id(p_token); begin
  if gesperrt('sp:' || sid) then return jsonb_build_object('fehler', 'Zu viele Fehlversuche. Bitte in 10 Minuten noch einmal.'); end if;
  if not exists (select 1 from lernende where id = sid and pw_hash = crypt(coalesce(p_alt, ''), pw_hash)) then
    perform fehlversuch('sp:' || sid); return jsonb_build_object('fehler', 'Das bisherige Passwort stimmt nicht.'); end if;
  if length(coalesce(p_neu, '')) < 8 then return jsonb_build_object('fehler', 'Das neue Passwort braucht mindestens 8 Zeichen.'); end if;
  update lernende set pw_hash = crypt(p_neu, gen_salt('bf', 8)) where id = sid;
  delete from sitzungen where lernender_id = sid and token_hash <> hash(p_token);
  return jsonb_build_object('ok', true);
end $$;

create function public.meldo_s_beitreten(p_token text, p_code text) returns jsonb
language plpgsql security definer set search_path = meldo, extensions as $$
declare sid uuid := lernende_id(p_token); k klassen; begin
  select kl.* into k from klassen kl join lehrkraefte l on l.id = kl.lehrkraft_id and l.schuljahr = kl.schuljahr
    where kl.code = upper(trim(coalesce(p_code, ''))) and not kl.weg;
  if not found then perform pg_sleep(0.5); raise exception 'Diesen Klassencode gibt es nicht.'; end if;
  insert into mitglieder(klasse_id, lernender_id, name) select k.id, sid, name from lernende where id = sid
    on conflict (klasse_id, lernender_id) do update set weg = false where mitglieder.weg;
  return jsonb_build_object('klasse', k.id);
end $$;

create function public.meldo_s_start(p_token text) returns jsonb
language plpgsql security definer set search_path = meldo, extensions as $$
declare sid uuid := lernende_id(p_token); begin
  return (select jsonb_build_object('name', l.name, 'benutzer', l.benutzer, 'klassen', coalesce((
    select jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'lehrkraft', lk.name,
      'laeuft', (select f.name from stunden s join faecher f on f.id = s.fach_id where f.klasse_id = k.id and s.status = 'offen' and s.datum = heute() and not s.weg and not f.weg limit 1),
      'faecher', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name) order by f.name) from faecher f where f.klasse_id = k.id and not f.weg), '[]')) order by k.name, lk.name)
    from mitglieder m join klassen k on k.id = m.klasse_id join lehrkraefte lk on lk.id = k.lehrkraft_id and lk.schuljahr = k.schuljahr
    where m.lernender_id = sid and not m.weg and not k.weg), '[]')) from lernende l where l.id = sid);
end $$;

-- Schickt nur dann den ganzen Stand, wenn sich seit p_stand etwas geändert hat (spart Datenvolumen)
create function public.meldo_s_live(p_token text, p_klasse uuid, p_stand text default null) returns jsonb
language plpgsql security definer set search_path = meldo, extensions as $$
declare sid uuid := lernende_id(p_token); k klassen; lk text; f faecher; st stunden; fr fragen; mb beitraege; h beitraege; fj jsonb; hj jsonb; anw int; aus jsonb; begin
  select kl.* into k from klassen kl join mitglieder m on m.klasse_id = kl.id and m.lernender_id = sid and not m.weg where kl.id = p_klasse and not kl.weg;
  if not found then raise exception 'Du bist nicht mehr in dieser Klasse.'; end if;
  select name into lk from lehrkraefte where id = k.lehrkraft_id;
  select s.* into st from stunden s join faecher x on x.id = s.fach_id
    where x.klasse_id = k.id and s.status = 'offen' and s.datum = heute() and not s.weg and not x.weg order by s.erstellt_am desc limit 1;
  if not found then return jsonb_build_object('klasse', k.name, 'lehrkraft', lk, 'stunde', null); end if;
  select * into f from faecher where id = st.fach_id;
  insert into anwesenheit as a (stunde_id, lernender_id) values (st.id, sid)
    on conflict (stunde_id, lernender_id) do update set zuletzt = now() where a.zuletzt < now() - interval '12 seconds';

  select * into fr from fragen where stunde_id = st.id and status <> 'geplant' and not weg order by (status = 'offen') desc, gestartet_am desc nulls last limit 1;
  if found then
    select * into mb from beitraege where frage_id = fr.id and lernender_id = sid;
    fj := jsonb_build_object('id', fr.id, 'typ', fr.typ, 'text', fr.text, 'optionen', fr.optionen, 'offen', fr.status = 'offen',
      'meine', case when mb.id is null then null else jsonb_build_object('wahl', mb.wahl, 'text', mb.text) end,
      'loesung', case when fr.aufgeloest then jsonb_build_object('richtig', mb.richtig, 'optionen', fr.richtig, 'texte', fr.loesungen) end);
  end if;
  select * into h from beitraege where stunde_id = st.id and lernender_id = sid and art = 'hand' order by erstellt_am desc limit 1;
  if found then
    if h.hand = 'oben' then hj := jsonb_build_object('status', 'oben', 'platz', (select count(*) from beitraege where stunde_id = st.id and hand = 'oben' and erstellt_am <= h.erstellt_am));
    elsif h.hand = 'dran' and h.dran_am > now() - interval '45 seconds' then hj := jsonb_build_object('status', 'dran'); end if;
  end if;
  select count(*) into anw from anwesenheit where stunde_id = st.id;
  aus := jsonb_build_object('klasse', k.name, 'lehrkraft', lk, 'fach', f.name, 'fach_id', f.id,
    'stunde', jsonb_build_object('id', st.id, 'titel', st.titel), 'frage', fj, 'hand', hj,
    'heute', jsonb_build_object('meldungen', (select count(*) from beitraege where stunde_id = st.id and lernender_id = sid and zaehlt),
      'schnitt', (select round(count(*)::numeric / greatest(anw, 1), 1) from beitraege where stunde_id = st.id and zaehlt)),
    'verlauf', coalesce((select jsonb_agg(x.j order by x.e) from (
      select b.erstellt_am e, jsonb_build_object('id', b.id, 'art', b.art, 'text', b.text, 'am', b.erstellt_am, 'sterne', case when f.rueck_sichtbar then b.sterne else 0 end, 'gesehen', f.rueck_sichtbar and b.gesehen) j
        from beitraege b where b.stunde_id = st.id and b.lernender_id = sid and not b.weg
          and (b.art = 'text' or (f.rueck_sichtbar and b.sterne > 0 and b.art in ('hand', 'lehrer')))
      union all
      select n.erstellt_am, jsonb_build_object('id', n.id, 'art', case when n.an is null then 'alle' else 'dich' end, 'text', n.text, 'am', n.erstellt_am, 'bezug', n.bezug_id)
        from nachrichten n where n.stunde_id = st.id and (n.an is null or n.an = sid)) x), '[]'));
  if md5(aus::text) = p_stand then return jsonb_build_object('gleich', true); end if;
  return aus || jsonb_build_object('stand', md5(aus::text));
end $$;

create function public.meldo_s_statistik(p_token text, p_fach uuid) returns jsonb
language plpgsql security definer set search_path = meldo, extensions as $$
declare sid uuid := lernende_id(p_token); f faecher; begin
  select fa.* into f from faecher fa join mitglieder m on m.klasse_id = fa.klasse_id and m.lernender_id = sid and not m.weg where fa.id = p_fach and not fa.weg;
  if not found then raise exception 'Fach nicht gefunden.'; end if;
  return (with b as (select x.* from beitraege x join stunden s on s.id = x.stunde_id where s.fach_id = f.id and not s.weg and not x.weg),
      m as (select lernender_id from mitglieder where klasse_id = f.klasse_id and not weg),
      st as (select coalesce(t.anwesend, w.lernender_id is not null) as da from stunden s
        left join tagesnoten t on t.stunde_id = s.id and t.lernender_id = sid left join anwesenheit w on w.stunde_id = s.id and w.lernender_id = sid
        where s.fach_id = f.id and not s.weg and s.status <> 'geplant' and (t.anwesend is not null or w.lernender_id is not null))
    select jsonb_build_object(
      'meldungen', (select count(*) from b where zaehlt and lernender_id = sid),
      'schnitt', (select round(count(*)::numeric / greatest((select count(*) from m), 1), 1) from b where zaehlt and lernender_id in (select lernender_id from m)),
      'stunden', (select count(*) from st), 'dabei', (select count(*) from st where da),
      'sterne', case when f.rueck_sichtbar then (select coalesce(sum(sterne), 0) from b where lernender_id = sid) end,
      'richtig', (select count(*) from b where richtig and lernender_id = sid), 'fragen', (select count(*) from b where richtig is not null and lernender_id = sid)));
end $$;

create function public.meldo_s_melden(p_token text, p_stunde uuid, p_hoch boolean) returns jsonb
language plpgsql security definer set search_path = meldo, extensions as $$
declare sid uuid := lernende_id(p_token); st stunden := laufende_stunde(sid, p_stunde); begin
  if not p_hoch then
    update beitraege set hand = 'runter' where stunde_id = st.id and lernender_id = sid and hand = 'oben';
  elsif not exists (select 1 from beitraege where stunde_id = st.id and lernender_id = sid and hand = 'oben') then
    if exists (select 1 from beitraege where stunde_id = st.id and lernender_id = sid and art = 'hand' and erstellt_am > now() - interval '3 seconds') then raise exception 'Bitte kurz warten.'; end if;
    insert into beitraege(id, stunde_id, lernender_id, art, hand, zaehlt) values (gen_random_uuid(), st.id, sid, 'hand', 'oben', zaehlt_neu(st.id, sid));
  end if;
  return jsonb_build_object('ok', true);
end $$;

create function public.meldo_s_schreiben(p_token text, p_stunde uuid, p_id uuid, p_text text) returns jsonb
language plpgsql security definer set search_path = meldo, extensions as $$
declare sid uuid := lernende_id(p_token); st stunden; begin
  if exists (select 1 from beitraege where id = p_id and lernender_id = sid) then return jsonb_build_object('ok', true); end if;
  st := laufende_stunde(sid, p_stunde, true);
  if length(trim(coalesce(p_text, ''))) not between 1 and 1000 then raise exception 'Nachricht: 1 bis 1000 Zeichen.'; end if;
  insert into beitraege(id, stunde_id, lernender_id, art, text, zaehlt) values (p_id, st.id, sid, 'text', trim(p_text), zaehlt_neu(st.id, sid));
  return jsonb_build_object('ok', true);
end $$;

create function public.meldo_s_antworten(p_token text, p_frage uuid, p_wahl text, p_text text) returns jsonb
language plpgsql security definer set search_path = meldo, extensions as $$
declare sid uuid := lernende_id(p_token); f fragen; st stunden; t text := nullif(trim(coalesce(p_text, '')), ''); w text; begin
  select * into f from fragen where id = p_frage and not weg;
  if not found then raise exception 'Frage nicht gefunden.'; end if;
  st := laufende_stunde(sid, f.stunde_id);
  if f.status <> 'offen' then raise exception 'Diese Frage ist geschlossen.'; end if;
  if f.typ = 'auswahl' then
    if not exists (select 1 from jsonb_array_elements(f.optionen) o where o->>'k' = p_wahl) then raise exception 'Diese Antwort gibt es nicht.'; end if;
    w := p_wahl; t := null;
  elsif t is null or length(t) > 500 then raise exception 'Antwort: 1 bis 500 Zeichen.'; end if;
  insert into beitraege as b (id, stunde_id, lernender_id, frage_id, art, wahl, text, richtig)
  values (gen_random_uuid(), st.id, sid, f.id, 'antwort', w, t, auswerten(f, w, t))
  on conflict (frage_id, lernender_id) where frage_id is not null do update set wahl = excluded.wahl, text = excluded.text, richtig = excluded.richtig, richtig_manuell = false;
  return jsonb_build_object('ok', true);
end $$;

revoke all on all functions in schema meldo from public, anon, authenticated;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'meldo\_%' loop
    execute format('revoke all on function %s from public, authenticated', f);
    execute format('grant execute on function %s to anon', f);
  end loop;
end $$;
