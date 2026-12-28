-- Bis dann: Nachrichten, die sich erst zu einem bestimmten Zeitpunkt öffnen.
-- Eigenes Schema, Zugriff nur über die Funktionen public.bd_* (2_funktionen.sql).
create schema if not exists bisdann;
revoke all on schema bisdann from public, anon, authenticated;

-- Schlüssel für die Texte, Salz für Prüfwerte, Kennwort des Zeitplans. Entstehen hier und stehen nirgends im Repo.
create table bisdann.geheim (name text primary key, wert text not null);
insert into bisdann.geheim values
  ('text', encode(extensions.gen_random_bytes(32), 'hex')),
  ('salz', encode(extensions.gen_random_bytes(16), 'hex')),
  ('cron', encode(extensions.gen_random_bytes(32), 'hex')),
  ('dienste', 'https://ikjcmqlafpynogzirndz.supabase.co/functions/v1/');

-- E-Mail-Adressen, an die etwas geht oder von denen etwas kommt. Ein Passwort gibt es nicht:
-- Wer eine Adresse benutzen will, bestätigt sie mit einem Code aus einer E-Mail.
create table bisdann.adressen (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and length(email) <= 254),
  stopp text not null unique default encode(extensions.gen_random_bytes(18), 'hex'),   -- steht im Abmeldelink der E-Mails
  bestaetigt_am timestamptz,
  leitung boolean not null default false,    -- sieht gemeldete Nachrichten
  gesperrt boolean not null default false,
  erstellt_am timestamptz not null default now()
);

create table bisdann.sitzungen (
  token_hash text primary key,
  adresse uuid not null references bisdann.adressen on delete cascade,
  ablauf timestamptz not null
);

create table bisdann.codes (                 -- je Adresse gilt nur der neueste
  adresse uuid primary key references bisdann.adressen on delete cascade,
  code_hash text not null,
  versuche int not null default 0,
  ablauf timestamptz not null
);

create table bisdann.nachrichten (
  id uuid primary key,                       -- vergibt die App, damit doppeltes Absenden nichts verdoppelt
  code text not null unique,                 -- steht im Link: Wer ihn hat, sieht das Deckblatt und ab dem Zeitpunkt den Text
  geheim_hash text not null,                 -- damit verwaltet das Gerät, auf dem sie geschrieben wurde, die Nachricht
  von uuid references bisdann.adressen on delete cascade,   -- leer, wenn jemand ohne Adresse einen Link verschickt
  von_name text not null check (length(von_name) <= 40),    -- so heißt der Absender auf dem Deckblatt
  an uuid references bisdann.adressen on delete cascade,    -- leer bei Versand per Link, gleich von bei Nachrichten an sich selbst
  inhalt bytea not null,                     -- verschlüsselt, siehe bisdann.zu und bisdann.auf
  zone text not null,                        -- Zeitzone beim Schreiben, für die Uhrzeit in den E-Mails
  oeffnet_am timestamptz not null,
  geschickt_am timestamptz not null default now(),
  geoeffnet_am timestamptz,
  unzustellbar boolean not null default false,
  weg_von boolean not null default false,    -- aus der eigenen Liste entfernt
  weg_an boolean not null default false
);

-- Versandliste und Zeitplan in einem: Die E-Mail zum Öffnen steht hier ab dem Schreiben, fällig wird sie am gewählten Tag.
create table bisdann.post (
  id bigint generated always as identity primary key,
  art text not null check (art in ('code', 'neu', 'offen', 'zurueck', 'meldung')),
  adresse uuid not null references bisdann.adressen on delete cascade,
  nachricht uuid references bisdann.nachrichten on delete cascade,
  code text,                                 -- nur bei art = code, nach dem Versand leer
  erstellt_am timestamptz not null default now(),
  faellig_am timestamptz not null default now(),
  versuche int not null default 0,
  in_arbeit_bis timestamptz,
  gesendet_am timestamptz,
  aufgegeben_am timestamptz,
  kennung text,                              -- Nummer beim Maildienst
  pruefen_ab timestamptz,                    -- wann nachgesehen wird, ob die E-Mail ankam
  push_am timestamptz,                       -- wann die Geräte dieser Adresse Bescheid bekamen
  fehler text
);

create table bisdann.stopp (                 -- will keine E-Mails mehr. Die Adresse selbst steht hier nicht.
  email_hash text primary key,
  token text not null unique,
  seit timestamptz not null default now()
);

create table bisdann.blockiert (
  adresse uuid not null references bisdann.adressen on delete cascade,
  wen uuid not null references bisdann.adressen on delete cascade,
  seit timestamptz not null default now(),
  primary key (adresse, wen)
);

create table bisdann.meldungen (
  id uuid primary key default gen_random_uuid(),
  nachricht uuid references bisdann.nachrichten on delete set null,
  von uuid references bisdann.adressen on delete set null,
  gegen uuid references bisdann.adressen on delete set null,
  gegen_name text not null,
  inhalt bytea not null,                     -- Kopie, falls die Nachricht später gelöscht wird
  am timestamptz not null default now(),
  erledigt_am timestamptz
);

-- Geräte, die benachrichtigt werden wollen. Nur Adressen der bekannten Push-Dienste.
create table bisdann.geraete (
  endpunkt text primary key check (length(endpunkt) <= 1000 and endpunkt ~
    '^https://(fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'),
  adresse uuid not null references bisdann.adressen on delete cascade,
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  seit timestamptz not null default now()
);

create table bisdann.versuche (was text not null, am timestamptz not null default now());

create index on bisdann.sitzungen (adresse);
create index on bisdann.nachrichten (an, oeffnet_am);
create index on bisdann.nachrichten (von, geschickt_am desc);
create index on bisdann.nachrichten (geheim_hash);
create index on bisdann.post (faellig_am) where gesendet_am is null and aufgegeben_am is null;
create index on bisdann.post (pruefen_ab) where pruefen_ab is not null;
create index on bisdann.post (adresse);
create index on bisdann.post (nachricht);
create index on bisdann.blockiert (wen);
create index on bisdann.meldungen (von);
create index on bisdann.meldungen (gegen);
create index on bisdann.meldungen (nachricht);
create index on bisdann.geraete (adresse);
create index on bisdann.versuche (was, am);

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'bisdann' loop
    execute format('alter table bisdann.%I enable row level security', t);
  end loop;
end $$;
revoke all on all tables in schema bisdann from public, anon, authenticated;
