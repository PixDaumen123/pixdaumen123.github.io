-- Rangliste für das Spiel Schattenboxer. Eigenes Schema, von außen nur über die Funktionen public.boxen_* erreichbar.
-- Einmal in Supabase Projekt B ausführen. Danach funktioniert die Seite "Rangliste" im Spiel von selbst.
create schema if not exists boxen;
revoke all on schema boxen from public;

create table boxen.geheim (nur_eins boolean primary key default true check (nur_eins), salz text not null default gen_random_uuid()::text || gen_random_uuid()::text);
insert into boxen.geheim default values;
create table boxen.tabu (wort text primary key);
insert into boxen.tabu select wort from sf.tabu on conflict do nothing;
create table boxen.spieler (
  id uuid primary key default gen_random_uuid(), schluessel bytea not null unique, name text not null, name_norm text not null unique,
  einverstanden_am timestamptz not null, erstellt_am timestamptz not null default now(), aktiv_am timestamptz not null default now(), gesperrt boolean not null default false);
create table boxen.meldung (
  kampf text not null, spieler uuid not null references boxen.spieler on delete cascade, ergebnis smallint not null check (ergebnis in (-1, 0, 1)),
  ko boolean not null, runde smallint not null check (runde between 1 and 12), zeit timestamptz not null default now(), primary key (kampf, spieler));
create index on boxen.meldung (spieler);
create table boxen.kampf (
  id text primary key, a uuid references boxen.spieler on delete set null, b uuid references boxen.spieler on delete set null,
  sieger smallint not null check (sieger in (0, 1, 2)), ko boolean not null, runde smallint not null, am timestamptz not null default now());
create index on boxen.kampf (a);
create index on boxen.kampf (b);
create index on boxen.kampf (am desc);
create table boxen.computer (
  spieler uuid not null references boxen.spieler on delete cascade, gegner text not null check (gegner in ('kalle', 'rosa', 'don')),
  siege integer not null default 0, niederlagen integer not null default 0, unentschieden integer not null default 0, ko integer not null default 0, zuletzt timestamptz not null default now(), primary key (spieler, gegner));
create table boxen.grenzen (art text not null, wer text not null, tag date not null, anzahl integer not null, primary key (art, wer, tag));
alter table boxen.geheim enable row level security;
alter table boxen.tabu enable row level security;
alter table boxen.spieler enable row level security;
alter table boxen.meldung enable row level security;
alter table boxen.kampf enable row level security;
alter table boxen.computer enable row level security;
alter table boxen.grenzen enable row level security;

create function boxen.heute() returns date language sql stable set search_path to '' as $$ select (now() at time zone 'Europe/Berlin')::date $$;
create function boxen.norm(p text) returns text language sql immutable set search_path to '' as $$
  select regexp_replace(translate(replace(lower(p), 'ß', 'ss'), 'äàáâãåæąçćčďèéêëęěğìíîïıįłñńňòóôõöőøœŕřśšşťùúûüűůýÿźżž', 'aaaaaaaacccdeeeeeegiiiiiilnnnoooooooorrssstuuuuuuyyzzz'), '[^a-z0-9]', '', 'g') $$;
create function boxen.hash(p text) returns bytea language sql immutable set search_path to '' as $$ select sha256(convert_to(coalesce(p, ''), 'utf8')) $$;
create function boxen.verboten(p text) returns boolean language sql stable set search_path to '' as $$
  with a as (select translate(boxen.norm(translate(lower(p), '@$!|', 'asii')), '0134578', 'oieastb') as t), b as (select t, regexp_replace(t, '(.)\1+', '\1', 'g') as k from a)
  select lower(p) ~ '^\s*(herr|frau|hr|fr|dr|prof)[ ._-]' or exists (select 1 from b, boxen.tabu w where strpos(b.t, w.wort) > 0 or strpos(b.k, w.wort) > 0) $$;
create function boxen.begrenzt(p_art text, p_wer text, p_max integer) returns boolean language plpgsql set search_path to '' as $$
declare n integer; begin
  insert into boxen.grenzen as g (art, wer, tag, anzahl) values (p_art, p_wer, boxen.heute(), 1) on conflict (art, wer, tag) do update set anzahl = g.anzahl + 1 returning anzahl into n;
  return n > p_max; end $$;
create function boxen.wer(p_schluessel text) returns boxen.spieler language plpgsql set search_path to '' as $$
declare s boxen.spieler; begin
  select * into s from boxen.spieler where schluessel = boxen.hash(p_schluessel) and not gesperrt;
  if s.id is not null and s.aktiv_am < now() - interval '1 hour' then update boxen.spieler set aktiv_am = now() where id = s.id; end if;
  return s; end $$;
create function boxen.aufraeumen() returns void language sql set search_path to '' as $$
  delete from boxen.meldung where zeit < now() - interval '1 day'; delete from boxen.grenzen where tag < boxen.heute() - 1;
  delete from boxen.spieler where aktiv_am < now() - interval '12 months'; delete from boxen.kampf where a is null and b is null $$;

-- Mitmachen: Kampfname, ausdrückliche Zustimmung, geheimer Schlüssel nur einmal zurück
create function public.boxen_anmelden(p_name text, p_ok boolean default false) returns jsonb language plpgsql security definer set search_path to '' as $$
declare n text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g'); key text; ip text; neu uuid; begin
  if not coalesce(p_ok, false) then return jsonb_build_object('fehler', 'einverstanden'); end if;
  if n !~ '^[A-Za-zÀ-ÖØ-öø-ÿĀ-ž0-9 ._-]{3,14}$' or length(regexp_replace(boxen.norm(n), '[^a-z]', '', 'g')) < 2 then return jsonb_build_object('fehler', 'name'); end if;
  if boxen.verboten(n) then return jsonb_build_object('fehler', 'tabu'); end if;
  if exists (select 1 from boxen.spieler where name_norm = boxen.norm(n)) then return jsonb_build_object('fehler', 'vergeben'); end if;
  -- Schutz vor Massenanmeldung: Die IP-Adresse wird nur als Tages-Hash gezählt und nach zwei Tagen gelöscht
  ip := split_part(coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for', 'unbekannt'), ',', 1);
  if boxen.begrenzt('anmelden', encode(sha256(convert_to(ip || boxen.heute()::text || (select salz from boxen.geheim), 'utf8')), 'hex'), 20) or boxen.begrenzt('anmelden', 'alle', 500) then return jsonb_build_object('fehler', 'zu_oft'); end if;
  key := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into boxen.spieler (schluessel, name, name_norm, einverstanden_am) values (boxen.hash(key), n, boxen.norm(n), now()) on conflict (name_norm) do nothing returning id into neu;
  if neu is null then return jsonb_build_object('fehler', 'vergeben'); end if;
  return jsonb_build_object('schluessel', key, 'name', n); end $$;

-- Online-Kampf: zählt erst, wenn beide Seiten dasselbe Ergebnis melden. p_kampf ist eine Zufallszahl, die nur die beiden kennen.
create function public.boxen_online(p_schluessel text, p_kampf text, p_ergebnis integer, p_ko boolean, p_runde integer) returns jsonb language plpgsql security definer set search_path to '' as $$
declare s boxen.spieler := boxen.wer(p_schluessel); ich boxen.meldung; er boxen.meldung; begin
  if s.id is null then return jsonb_build_object('fehler', 'unbekannt'); end if;
  if coalesce(p_kampf, '') !~ '^[0-9a-f]{32}$' or p_ergebnis is null or p_ergebnis not in (-1, 0, 1) or p_runde is null or p_runde not between 1 and 12 then return jsonb_build_object('fehler', 'kampf'); end if;
  if boxen.begrenzt('online', s.id::text, 400) then return jsonb_build_object('fehler', 'zu_oft'); end if;
  perform pg_advisory_xact_lock(hashtextextended('boxen:' || p_kampf, 0));
  if exists (select 1 from boxen.kampf where id = p_kampf) then return jsonb_build_object('stand', 'gezaehlt'); end if;
  if (select count(*) from boxen.meldung where kampf = p_kampf and spieler <> s.id) > 1 then return jsonb_build_object('fehler', 'kampf'); end if;
  insert into boxen.meldung (kampf, spieler, ergebnis, ko, runde) values (p_kampf, s.id, p_ergebnis, coalesce(p_ko, false), p_runde) on conflict do nothing;
  select * into ich from boxen.meldung where kampf = p_kampf and spieler = s.id;
  select * into er from boxen.meldung where kampf = p_kampf and spieler <> s.id and zeit > now() - interval '15 minutes';
  if er.spieler is null then return jsonb_build_object('stand', 'wartet'); end if;
  if er.ergebnis + ich.ergebnis <> 0 then return jsonb_build_object('stand', 'widerspruch'); end if;
  -- Dieselben zwei können am Tag höchstens zehnmal gegeneinander punkten
  if (select count(*) from boxen.kampf where am > now() - interval '1 day' and ((a = s.id and b = er.spieler) or (b = s.id and a = er.spieler))) >= 10 then return jsonb_build_object('stand', 'genug'); end if;
  insert into boxen.kampf (id, a, b, sieger, ko, runde) values (p_kampf, er.spieler, s.id, case er.ergebnis when 1 then 1 when -1 then 2 else 0 end, er.ko and ich.ko, greatest(er.runde, ich.runde)) on conflict do nothing;
  return jsonb_build_object('stand', 'gezaehlt'); end $$;

create function public.boxen_computer(p_schluessel text, p_gegner text, p_ergebnis integer, p_ko boolean) returns jsonb language plpgsql security definer set search_path to '' as $$
declare s boxen.spieler := boxen.wer(p_schluessel); begin
  if s.id is null then return jsonb_build_object('fehler', 'unbekannt'); end if;
  if coalesce(p_gegner, '') not in ('kalle', 'rosa', 'don') or p_ergebnis is null or p_ergebnis not in (-1, 0, 1) then return jsonb_build_object('fehler', 'kampf'); end if;
  if boxen.begrenzt('computer', s.id::text, 80) then return jsonb_build_object('fehler', 'zu_oft'); end if;
  if exists (select 1 from boxen.computer where spieler = s.id and zuletzt > now() - interval '8 seconds') then return jsonb_build_object('fehler', 'zu_schnell'); end if;
  insert into boxen.computer as c (spieler, gegner, siege, niederlagen, unentschieden, ko) values (s.id, p_gegner, (p_ergebnis = 1)::integer, (p_ergebnis = -1)::integer, (p_ergebnis = 0)::integer, (p_ergebnis = 1 and coalesce(p_ko, false))::integer)
  on conflict (spieler, gegner) do update set siege = c.siege + excluded.siege, niederlagen = c.niederlagen + excluded.niederlagen, unentschieden = c.unentschieden + excluded.unentschieden, ko = c.ko + excluded.ko, zuletzt = now();
  return jsonb_build_object('stand', 'gezaehlt'); end $$;

create function public.boxen_rangliste() returns jsonb language sql stable security definer set search_path to '' as $$
  with e as (select a as s, case sieger when 1 then 1 when 2 then -1 else 0 end as x, ko from boxen.kampf union all select b, case sieger when 2 then 1 when 1 then -1 else 0 end, ko from boxen.kampf),
  o as (select p.name, count(*) filter (where x = 1) as s, count(*) filter (where x = 0) as u, count(*) filter (where x = -1) as n, count(*) filter (where x = 1 and ko) as k from e join boxen.spieler p on p.id = e.s and not p.gesperrt group by p.id, p.name),
  c as (select p.name, sum(q.siege) as s, sum(q.unentschieden) as u, sum(q.niederlagen) as n, sum(q.ko) as k, sum(q.siege * case q.gegner when 'don' then 3 when 'rosa' then 2 else 1 end) as pkt from boxen.computer q join boxen.spieler p on p.id = q.spieler and not p.gesperrt group by p.id, p.name)
  select jsonb_build_object(
    'online', coalesce((select jsonb_agg(jsonb_build_object('name', name, 's', s, 'u', u, 'n', n, 'k', k) order by s desc, n, k desc, name) from (select * from o order by s desc, n, k desc, name limit 100) z), '[]'::jsonb),
    'computer', coalesce((select jsonb_agg(jsonb_build_object('name', name, 's', s, 'u', u, 'n', n, 'k', k, 'p', pkt) order by pkt desc, n, k desc, name) from (select * from c order by pkt desc, n, k desc, name limit 100) z), '[]'::jsonb),
    'kaempfe', coalesce((select jsonb_agg(jsonb_build_object('a', a, 'b', b, 'sieger', sieger, 'ko', ko, 'runde', runde, 'am', am) order by am desc) from (select x.name as a, y.name as b, f.sieger, f.ko, f.runde, f.am from boxen.kampf f left join boxen.spieler x on x.id = f.a and not x.gesperrt left join boxen.spieler y on y.id = f.b and not y.gesperrt order by f.am desc limit 30) z), '[]'::jsonb)) $$;

create function public.boxen_loeschen(p_schluessel text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare s boxen.spieler := boxen.wer(p_schluessel); begin
  if s.id is null then return jsonb_build_object('fehler', 'unbekannt'); end if;
  delete from boxen.spieler where id = s.id; return jsonb_build_object('ok', true); end $$;

revoke all on all tables in schema boxen from public, anon, authenticated, service_role;
revoke all on all functions in schema boxen from public, anon, authenticated, service_role;
revoke all on function public.boxen_anmelden(text, boolean), public.boxen_online(text, text, integer, boolean, integer), public.boxen_computer(text, text, integer, boolean), public.boxen_rangliste(), public.boxen_loeschen(text) from public;
grant execute on function public.boxen_anmelden(text, boolean), public.boxen_online(text, text, integer, boolean, integer), public.boxen_computer(text, text, integer, boolean), public.boxen_rangliste(), public.boxen_loeschen(text) to anon, authenticated;
select cron.schedule('boxen-aufraeumen', '29 3 * * *', 'select boxen.aufraeumen()');
insert into verwaltung.apps (schema_name, anzeige_name, repo, webseite, notiz) values ('boxen', 'Schattenboxer', 'PixDaumen123/pixdaumen123.github.io', 'https://pixdaumen123.github.io/schattenboxer/', 'Schema boxen, Functions public.boxen_*, Cron boxen-aufraeumen, Realtime-Kanal schattenboxer-*');
