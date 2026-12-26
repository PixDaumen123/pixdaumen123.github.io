-- Bis dann: Nachrichten, die sich erst zu einem bestimmten Zeitpunkt öffnen.
-- Eigenes Schema, Zugriff nur über die Funktionen public.bd_* (2_funktionen.sql).
create schema if not exists bisdann;
revoke all on schema bisdann from public, anon, authenticated;

-- Schlüssel für die Texte, Salz für Prüfwerte, Kennwort des Zeitplans. Entstehen hier und stehen nirgends im Repo.
create table bisdann.geheim (name text primary key, wert text not null);
insert into bisdann.geheim values
  ('text', encode(extensions.gen_random_bytes(32), 'hex')),
  ('salz', encode(extensions.gen_random_bytes(16), 'hex')),
  ('cron', encode(extensions.gen_random_bytes(32), 'hex'));

create table bisdann.konten (
  id uuid primary key default gen_random_uuid(),
  benutzer text not null unique check (benutzer ~ '^[a-z0-9][a-z0-9._-]{2,23}$'),
  name text not null check (length(name) between 1 and 40),
  pw_hash text not null,
  ersatz_hash text not null,                 -- Ersatzcode für ein vergessenes Passwort
  leitung boolean not null default false,    -- sieht gemeldete Nachrichten
  gesperrt boolean not null default false,
  erstellt_am timestamptz not null default now()
);

create table bisdann.sitzungen (
  token_hash text primary key,
  konto uuid not null references bisdann.konten on delete cascade,
  ablauf timestamptz not null
);

create table bisdann.nachrichten (
  id uuid primary key,                       -- vergibt die App, damit doppeltes Absenden nichts verdoppelt
  von uuid not null references bisdann.konten on delete cascade,
  an uuid references bisdann.konten on delete cascade,   -- leer, solange ein Link nicht angenommen ist
  link text unique,                          -- Code des Links, nur bei Versand per Link
  inhalt bytea not null,                     -- verschlüsselt, siehe bisdann.zu und bisdann.auf
  oeffnet_am timestamptz not null,
  geschickt_am timestamptz not null default now(),
  geoeffnet_am timestamptz,
  weg_von boolean not null default false,    -- aus der eigenen Liste entfernt
  weg_an boolean not null default false,
  hinweis_neu timestamptz,                   -- wann benachrichtigt wurde
  hinweis_offen timestamptz,
  check (an is not null or link is not null)
);

create table bisdann.blockiert (
  konto uuid not null references bisdann.konten on delete cascade,
  wen uuid not null references bisdann.konten on delete cascade,
  seit timestamptz not null default now(),
  primary key (konto, wen)
);

create table bisdann.meldungen (
  id uuid primary key default gen_random_uuid(),
  von uuid references bisdann.konten on delete set null,
  gegen uuid not null references bisdann.konten on delete cascade,
  nachricht uuid references bisdann.nachrichten on delete set null,
  inhalt bytea not null,                     -- Kopie, falls die Nachricht später gelöscht wird
  am timestamptz not null default now(),
  erledigt_am timestamptz
);

-- Geräte, die benachrichtigt werden wollen. Nur Adressen der bekannten Push-Dienste.
create table bisdann.geraete (
  adresse text primary key check (length(adresse) <= 1000 and adresse ~
    '^https://(fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'),
  konto uuid not null references bisdann.konten on delete cascade,
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'),
  seit timestamptz not null default now()
);

create table bisdann.versuche (was text not null, am timestamptz not null default now());

create index on bisdann.sitzungen (konto);
create index on bisdann.nachrichten (an, oeffnet_am);
create index on bisdann.nachrichten (von, geschickt_am desc);
create index on bisdann.nachrichten (oeffnet_am) where hinweis_offen is null and an is not null;
create index on bisdann.nachrichten (geschickt_am) where hinweis_neu is null and an is not null;
create index on bisdann.blockiert (wen);
create index on bisdann.meldungen (von);
create index on bisdann.meldungen (gegen);
create index on bisdann.meldungen (nachricht);
create index on bisdann.geraete (konto);
create index on bisdann.versuche (was, am);

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'bisdann' loop
    execute format('alter table bisdann.%I enable row level security', t);
  end loop;
end $$;
revoke all on all tables in schema bisdann from public, anon, authenticated;
