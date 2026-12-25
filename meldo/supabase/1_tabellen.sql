-- Meldo: Tabellen (Schema meldo). Zugriff nur über die Funktionen public.meldo_*.
create schema if not exists meldo;
revoke all on schema meldo from public, anon, authenticated;
create sequence meldo.rev_seq;

create function meldo.heute() returns date language sql stable set search_path = meldo
as $$ select (now() at time zone 'Europe/Berlin')::date $$;

-- Jede Änderung bekommt eine fortlaufende Nummer: Grundlage für den Abgleich.
create function meldo.stempel() returns trigger language plpgsql set search_path = meldo as $$
begin new.rev := nextval('meldo.rev_seq'); new.geaendert_am := clock_timestamp(); return new; end $$;

create table meldo.lehrkraefte (
  id uuid primary key default gen_random_uuid(),
  benutzer text not null unique, name text not null, pw_hash text not null, schuljahr text not null,
  erstellt_am timestamptz not null default now()
);
create table meldo.lernende (
  id uuid primary key default gen_random_uuid(),
  benutzer text not null unique, name text not null, pw_hash text,
  heimat uuid references meldo.lehrkraefte(id) on delete set null,
  erstellt_am timestamptz not null default now()
);
create table meldo.sitzungen (
  token_hash text primary key,
  lehrkraft_id uuid references meldo.lehrkraefte(id) on delete cascade,
  lernender_id uuid references meldo.lernende(id) on delete cascade,
  ablauf timestamptz not null,
  check (num_nonnulls(lehrkraft_id, lernender_id) = 1)
);
create table meldo.anmeldeversuche (schluessel text not null, am timestamptz not null default now());

create table meldo.klassen (
  id uuid primary key, lehrkraft_id uuid not null references meldo.lehrkraefte(id) on delete cascade,
  schuljahr text not null check (schuljahr ~ '^\d{4}/\d{2}$'),
  name text not null, code text not null unique,
  weg boolean not null default false, rev bigint not null, geaendert_am timestamptz not null
);
create table meldo.mitglieder (
  klasse_id uuid not null references meldo.klassen(id) on delete cascade,
  lernender_id uuid not null references meldo.lernende(id) on delete cascade,
  name text not null,
  weg boolean not null default false, rev bigint not null, geaendert_am timestamptz not null,
  primary key (klasse_id, lernender_id)
);
create table meldo.faecher (
  id uuid primary key, lehrkraft_id uuid not null references meldo.lehrkraefte(id) on delete cascade,
  klasse_id uuid not null references meldo.klassen(id) on delete cascade,
  name text not null,
  skala text not null default 'noten' check (skala in ('noten', 'tendenz', 'punkte')),
  grundnote text not null default '4',
  schritt numeric not null default 0.5 check (schritt between 0 and 1),
  anteil_muendlich int not null default 50 check (anteil_muendlich between 0 and 100),
  rueck_sichtbar boolean not null default true,
  weg boolean not null default false, rev bigint not null, geaendert_am timestamptz not null
);
create table meldo.stunden (
  id uuid primary key, lehrkraft_id uuid not null references meldo.lehrkraefte(id) on delete cascade,
  fach_id uuid not null references meldo.faecher(id) on delete cascade,
  datum date not null, titel text,
  status text not null default 'offen' check (status in ('geplant', 'offen', 'beendet')),
  erstellt_am timestamptz not null default now(),
  weg boolean not null default false, rev bigint not null, geaendert_am timestamptz not null
);
create table meldo.fragen (
  id uuid primary key, stunde_id uuid not null references meldo.stunden(id) on delete cascade,
  typ text not null check (typ in ('auswahl', 'kurz')),
  text text, optionen jsonb not null default '[]', richtig jsonb not null default '[]', loesungen jsonb not null default '[]',
  status text not null default 'geplant' check (status in ('geplant', 'offen', 'geschlossen')),
  aufgeloest boolean not null default false, gestartet_am timestamptz,
  erstellt_am timestamptz not null default now(),
  weg boolean not null default false, rev bigint not null, geaendert_am timestamptz not null
);
create table meldo.beitraege (
  id uuid primary key, stunde_id uuid not null references meldo.stunden(id) on delete cascade,
  lernender_id uuid not null references meldo.lernende(id) on delete cascade,
  art text not null check (art in ('text', 'hand', 'antwort', 'lehrer')),
  frage_id uuid references meldo.fragen(id) on delete cascade,
  wahl text, text text, richtig boolean, richtig_manuell boolean not null default false,
  hand text check (hand in ('oben', 'dran', 'runter')), dran_am timestamptz,
  zaehlt boolean not null default false, gesehen boolean not null default false,
  sterne smallint not null default 0 check (sterne between 0 and 2),
  minus smallint not null default 0 check (minus between 0 and 1),
  erstellt_am timestamptz not null default now(),
  weg boolean not null default false, rev bigint not null, geaendert_am timestamptz not null,
  check ((art = 'antwort') = (frage_id is not null))
);
create unique index on meldo.beitraege(frage_id, lernender_id) where frage_id is not null;
create table meldo.nachrichten (
  id uuid primary key, stunde_id uuid not null references meldo.stunden(id) on delete cascade,
  an uuid references meldo.lernende(id) on delete cascade,
  bezug_id uuid references meldo.beitraege(id) on delete set null,
  text text not null, erstellt_am timestamptz not null default now(),
  rev bigint not null, geaendert_am timestamptz not null
);
create table meldo.anwesenheit (
  stunde_id uuid not null references meldo.stunden(id) on delete cascade,
  lernender_id uuid not null references meldo.lernende(id) on delete cascade,
  zuletzt timestamptz not null default now(),
  rev bigint not null, geaendert_am timestamptz not null,
  primary key (stunde_id, lernender_id)
);
create table meldo.tagesnoten (
  stunde_id uuid not null references meldo.stunden(id) on delete cascade,
  lernender_id uuid not null references meldo.lernende(id) on delete cascade,
  anwesend boolean, note text, wert numeric,
  rev bigint not null, geaendert_am timestamptz not null,
  primary key (stunde_id, lernender_id)
);
create table meldo.leistungen (
  id uuid primary key, fach_id uuid not null references meldo.faecher(id) on delete cascade,
  halbjahr smallint not null check (halbjahr in (1, 2)),
  bereich text not null check (bereich in ('schriftlich', 'muendlich')),
  titel text not null, datum date not null, gewicht numeric not null default 1 check (gewicht between 0.5 and 5),
  weg boolean not null default false, rev bigint not null, geaendert_am timestamptz not null
);
create table meldo.noten (
  leistung_id uuid not null references meldo.leistungen(id) on delete cascade,
  lernender_id uuid not null references meldo.lernende(id) on delete cascade,
  note text, wert numeric, rev bigint not null, geaendert_am timestamptz not null,
  primary key (leistung_id, lernender_id)
);
create table meldo.endnoten (
  fach_id uuid not null references meldo.faecher(id) on delete cascade,
  lernender_id uuid not null references meldo.lernende(id) on delete cascade,
  halbjahr smallint not null check (halbjahr in (1, 2)),
  art text not null check (art in ('muendlich', 'vornote')),
  note text, wert numeric, notiz text, rev bigint not null, geaendert_am timestamptz not null,
  primary key (fach_id, lernender_id, halbjahr, art)
);

create index on meldo.sitzungen(lehrkraft_id);
create index on meldo.sitzungen(lernender_id);
create index on meldo.lernende(heimat);
create index on meldo.anmeldeversuche(schluessel, am);
create index on meldo.klassen(lehrkraft_id);
create index on meldo.mitglieder(lernender_id);
create index on meldo.faecher(lehrkraft_id);
create index on meldo.faecher(klasse_id);
create index on meldo.stunden(lehrkraft_id);
create index on meldo.stunden(fach_id);
create index on meldo.fragen(stunde_id);
create index on meldo.beitraege(stunde_id, lernender_id);
create index on meldo.beitraege(lernender_id);
create index on meldo.beitraege(rev);
create index on meldo.nachrichten(stunde_id);
create index on meldo.nachrichten(an);
create index on meldo.nachrichten(bezug_id);
create index on meldo.anwesenheit(lernender_id);
create index on meldo.tagesnoten(lernender_id);
create index on meldo.leistungen(fach_id);
create index on meldo.noten(lernender_id);
create index on meldo.endnoten(lernender_id);

do $$ declare t text; begin
  foreach t in array array['klassen','mitglieder','faecher','stunden','fragen','beitraege','nachrichten','tagesnoten','leistungen','noten','endnoten'] loop
    execute format('create trigger stempel before insert or update on meldo.%I for each row execute function meldo.stempel()', t);
  end loop;
  create trigger stempel before insert on meldo.anwesenheit for each row execute function meldo.stempel();
  for t in select tablename from pg_tables where schemaname = 'meldo' loop
    execute format('alter table meldo.%I enable row level security', t);
  end loop;
end $$;
revoke all on all tables in schema meldo from public, anon, authenticated;
revoke all on all sequences in schema meldo from public, anon, authenticated;
