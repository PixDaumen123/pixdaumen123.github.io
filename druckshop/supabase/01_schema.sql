-- Druckshop: Bestellungen, Druckaufträge, Filament. Zugriff nur über die Edge Function "druckshop"
-- (service_role). RLS ist überall an, ohne Policies: anon und authenticated kommen nicht an die Tabellen.

create table public.ds_einstellungen (
  id int primary key default 1 check (id = 1),
  shop_name text not null default 'Schichtgut',
  modus text not null default 'schau' check (modus in ('schau','test','live')),  -- schau: nur ansehen, Bestellen ist aus
  versand_cent int not null default 499 check (versand_cent >= 0),
  versand_frei_ab_cent int check (versand_frei_ab_cent > 0),
  lieferzeit text not null default '3 bis 6 Werktage',
  inhaber text, anschrift text, email text, telefon text, ust_id text,
  steuer text not null default 'kleinunternehmer' check (steuer in ('kleinunternehmer','regelbesteuert')),
  admin_hash text not null default encode(extensions.gen_random_bytes(32),'hex'),
  agent_hash text,
  cron_schluessel text not null default encode(extensions.gen_random_bytes(24),'hex')
);
insert into public.ds_einstellungen(id) values (1);

create table public.ds_filament (
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  name text not null,
  hex text not null check (hex ~ '^#[0-9A-Fa-f]{6}$'),
  material text not null default 'PLA',
  gramm_rest int not null default 0 check (gramm_rest >= 0),
  warn_ab int not null default 200 check (warn_ab >= 0),
  platz int unique check (platz between 1 and 16),
  aktiv boolean not null default true,
  reihenfolge int not null default 0
);

create table public.ds_produkte (
  id text primary key check (id ~ '^[a-z0-9-]{1,60}$'),
  name text not null,
  kurz text not null default '',
  beschreibung text not null default '',
  preis_cent int not null check (preis_cent between 1 and 500000),
  gramm int not null default 50 check (gramm between 1 and 20000),
  minuten int not null default 60 check (minuten between 1 and 20000),
  masse text not null default '',
  kategorie text not null default 'sonstiges' check (kategorie in ('technik','haushalt','werkstatt','sonstiges')),
  farben text[] not null default '{}',
  bilder jsonb not null default '{}',
  datei text, datei_name text,
  aktiv boolean not null default true,
  ist_muster boolean not null default false,
  reihenfolge int not null default 0,
  erstellt_am timestamptz not null default now()
);

create table public.ds_drucker (
  id text primary key,
  name text not null,
  treiber text,
  zustand text,
  meldung text,
  platte_frei boolean not null default true,
  letzter_kontakt timestamptz,
  offline_gemeldet boolean not null default false
);
insert into public.ds_drucker(id, name) values ('haupt','Drucker'), ('virtuell','Testdrucker');

create table public.ds_bestellungen (
  id uuid primary key default gen_random_uuid(),
  nummer int generated always as identity (start with 1001) unique,
  token text not null unique default encode(extensions.gen_random_bytes(18),'hex'),
  status text not null default 'offen' check (status in ('offen','bezahlt','versendet','storniert','verfallen')),
  ist_test boolean not null,
  name text not null, email text not null, strasse text not null, zusatz text, plz text not null, ort text not null,
  waren_cent int not null, versand_cent int not null, summe_cent int not null,
  paypal_umgebung text, paypal_order_id text unique, paypal_capture_id text,
  erstattet_cent int not null default 0,
  versanddienst text, sendungsnummer text,
  widerruf_am timestamptz, widerruf_text text,
  erstellt_am timestamptz not null default now(), bezahlt_am timestamptz, versendet_am timestamptz
);
create index on public.ds_bestellungen (status, erstellt_am);

create table public.ds_positionen (
  id bigint generated always as identity primary key,
  bestellung_id uuid not null references public.ds_bestellungen(id) on delete cascade,
  produkt_id text references public.ds_produkte(id) on delete set null,
  name text not null, farbe text not null, farbe_name text not null,
  menge int not null check (menge between 1 and 10), einzel_cent int not null
);
create index on public.ds_positionen (bestellung_id);

-- Ein Auftrag = ein Druck = ein Teil. echt = false läuft nur auf dem Testdrucker.
create table public.ds_auftraege (
  id bigint generated always as identity primary key,
  bestellung_id uuid not null references public.ds_bestellungen(id) on delete cascade,
  position_id bigint not null references public.ds_positionen(id) on delete cascade,
  name text not null, farbe text not null, farbe_name text not null,
  gramm int not null, minuten int not null,
  datei text, datei_name text,
  echt boolean not null,
  status text not null default 'wartet' check (status in ('wartet','druckt','gedruckt','entnommen','fehler','abgebrochen')),
  drucker_id text references public.ds_drucker(id),
  fortschritt int not null default 0 check (fortschritt between 0 and 100),
  fehler text,
  filament_gemeldet boolean not null default false,
  gestartet_am timestamptz, fertig_am timestamptz
);
create index on public.ds_auftraege (bestellung_id);
create index on public.ds_auftraege (position_id);
create index on public.ds_auftraege (drucker_id);
create index on public.ds_auftraege (status, id);
-- Auf einem Drucker läuft nie mehr als ein Auftrag.
create unique index ds_ein_druck_je_drucker on public.ds_auftraege (drucker_id) where status = 'druckt';

create table public.ds_push (
  endpoint text primary key, abo jsonb not null, geraet text, erstellt_am timestamptz not null default now()
);
create table public.ds_ereignisse (
  id bigint generated always as identity primary key,
  zeit timestamptz not null default now(), titel text not null, text text not null default '',
  bestellung_id uuid references public.ds_bestellungen(id) on delete cascade
);
create index on public.ds_ereignisse (bestellung_id);
create index on public.ds_ereignisse (zeit);
create table public.ds_grenzen (schluessel text not null, zeit timestamptz not null default now());
create index on public.ds_grenzen (schluessel, zeit);

do $$ declare t text; begin
  foreach t in array array['ds_einstellungen','ds_filament','ds_produkte','ds_drucker','ds_bestellungen','ds_positionen','ds_auftraege','ds_push','ds_ereignisse','ds_grenzen'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- ---------- Abläufe (jeweils in einer Transaktion) ----------

-- Zahlung da: Bestellung umstellen und je Teil einen Druckauftrag anlegen. true nur beim ersten Mal.
create function public.ds_bezahlen(p_id uuid, p_capture text) returns boolean
language plpgsql set search_path = '' as $$
declare b public.ds_bestellungen;
begin
  update public.ds_bestellungen set status = 'bezahlt', bezahlt_am = now(), paypal_capture_id = coalesce(p_capture, paypal_capture_id)
   where id = p_id and status = 'offen' returning * into b;
  if not found then return false; end if;
  insert into public.ds_auftraege (bestellung_id, position_id, name, farbe, farbe_name, gramm, minuten, datei, datei_name, echt)
  select b.id, p.id, p.name, p.farbe, p.farbe_name, coalesce(pr.gramm, 50), coalesce(pr.minuten, 60), pr.datei, pr.datei_name, not b.ist_test
    from public.ds_positionen p left join public.ds_produkte pr on pr.id = p.produkt_id
    cross join lateral generate_series(1, p.menge)
   where p.bestellung_id = b.id order by p.id;
  return true;
end $$;

create function public.ds_druckbar(p_datei text) returns boolean
language sql immutable set search_path = '' as $$ select coalesce(p_datei ~* '\.(gcode|gco|g|bgcode|3mf)$', false) $$;

-- Nächsten Auftrag holen: Platte frei, Druckdatei da, passendes Filament eingelegt und genug davon.
create function public.ds_druck_holen(p_drucker text) returns setof public.ds_auftraege
language plpgsql set search_path = '' as $$
declare d public.ds_drucker; a public.ds_auftraege; v_echt boolean := p_drucker <> 'virtuell';
begin
  select * into d from public.ds_drucker where id = p_drucker for update;
  if not found or not d.platte_frei then return; end if;
  if exists (select 1 from public.ds_auftraege where drucker_id = p_drucker and status = 'druckt') then return; end if;
  select x.* into a from public.ds_auftraege x join public.ds_bestellungen b on b.id = x.bestellung_id
   where x.status = 'wartet' and b.status = 'bezahlt' and x.echt = v_echt
     and (not v_echt or (public.ds_druckbar(x.datei) and exists (
       select 1 from public.ds_filament f where f.id = x.farbe and f.platz is not null and f.gramm_rest >= x.gramm)))
   order by b.bezahlt_am, x.id limit 1 for update of x skip locked;
  if not found then return; end if;
  if v_echt then update public.ds_filament set gramm_rest = greatest(0, gramm_rest - a.gramm) where id = a.farbe; end if;
  update public.ds_drucker set platte_frei = false where id = p_drucker;
  return query update public.ds_auftraege set status = 'druckt', drucker_id = p_drucker, fortschritt = 0, fehler = null,
    gestartet_am = now(), fertig_am = null where id = a.id returning *;
end $$;

-- Rückmeldung zum laufenden Druck. Liefert die Zeile nur, wenn sich der Status geändert hat.
create function public.ds_druck_melden(p_id bigint, p_drucker text, p_status text, p_fortschritt int, p_text text, p_begonnen boolean)
returns setof public.ds_auftraege language plpgsql set search_path = '' as $$
declare a public.ds_auftraege;
begin
  select * into a from public.ds_auftraege where id = p_id and drucker_id = p_drucker and status = 'druckt' for update;
  if not found then return; end if;
  if p_status = 'druckt' then
    update public.ds_auftraege set fortschritt = least(99, greatest(0, coalesce(p_fortschritt, 0))) where id = p_id; return;
  elsif p_status = 'gedruckt' then
    return query update public.ds_auftraege set status = 'gedruckt', fortschritt = 100, fertig_am = now() where id = p_id returning *;
  elsif p_status = 'fehler' then
    -- Druck hat nie begonnen: Platte ist noch leer, Filament nicht verbraucht.
    if not coalesce(p_begonnen, true) then
      update public.ds_drucker set platte_frei = true where id = p_drucker;
      if a.echt then update public.ds_filament set gramm_rest = gramm_rest + a.gramm where id = a.farbe; end if;
    end if;
    return query update public.ds_auftraege set status = 'fehler', fehler = left(p_text, 300) where id = p_id returning *;
  end if;
end $$;

create function public.ds_platte_frei(p_drucker text) returns boolean
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.ds_drucker where id = p_drucker for update;
  if exists (select 1 from public.ds_auftraege where drucker_id = p_drucker and status = 'druckt') then return false; end if;
  update public.ds_auftraege set status = 'entnommen' where drucker_id = p_drucker and status = 'gedruckt';
  update public.ds_drucker set platte_frei = true where id = p_drucker;
  return true;
end $$;

-- Versand freigeben: nur wenn alle Teile gedruckt sind. Liegt das letzte Teil noch auf der Platte, gilt sie danach als leer.
create function public.ds_versenden(p_id uuid, p_dienst text, p_nummer text) returns boolean
language plpgsql set search_path = '' as $$
declare d text;
begin
  perform 1 from public.ds_bestellungen where id = p_id and status = 'bezahlt' for update;
  if not found then return false; end if;
  if exists (select 1 from public.ds_auftraege where bestellung_id = p_id and status not in ('gedruckt','entnommen'))
     or not exists (select 1 from public.ds_auftraege where bestellung_id = p_id) then return false; end if;
  for d in select drucker_id from public.ds_auftraege where bestellung_id = p_id and status = 'gedruckt' and drucker_id is not null loop
    update public.ds_drucker set platte_frei = true where id = d;
  end loop;
  update public.ds_auftraege set status = 'entnommen' where bestellung_id = p_id and status = 'gedruckt';
  update public.ds_bestellungen set status = 'versendet', versendet_am = now(), versanddienst = p_dienst, sendungsnummer = p_nummer where id = p_id;
  return true;
end $$;

-- Von Hand gedruckt (kein Drucker verbunden oder keine Druckdatei hinterlegt)
create function public.ds_von_hand(p_id bigint) returns setof public.ds_auftraege
language plpgsql set search_path = '' as $$
declare a public.ds_auftraege;
begin
  select x.* into a from public.ds_auftraege x join public.ds_bestellungen b on b.id = x.bestellung_id
   where x.id = p_id and x.status in ('wartet','fehler') and b.status = 'bezahlt' for update of x;
  if not found then return; end if;
  if a.echt and a.status = 'wartet' then update public.ds_filament set gramm_rest = greatest(0, gramm_rest - a.gramm) where id = a.farbe; end if;
  return query update public.ds_auftraege set status = 'gedruckt', drucker_id = null, fehler = null, fortschritt = 100, fertig_am = now() where id = p_id returning *;
end $$;

create function public.ds_nochmal(p_id bigint) returns boolean
language plpgsql set search_path = '' as $$
begin
  update public.ds_auftraege x set status = 'wartet', drucker_id = null, fehler = null, fortschritt = 0, filament_gemeldet = false
    from public.ds_bestellungen b where b.id = x.bestellung_id and b.status = 'bezahlt' and x.id = p_id and x.status in ('fehler','gedruckt','entnommen');
  return found;
end $$;

-- Der Testdrucker braucht 40 Sekunden je Teil.
create function public.ds_virtuell_fertig() returns setof public.ds_auftraege
language sql set search_path = '' as $$
  update public.ds_auftraege set status = 'gedruckt', fortschritt = 100, fertig_am = now()
   where drucker_id = 'virtuell' and status = 'druckt' and gestartet_am < now() - interval '40 seconds' returning * $$;

create function public.ds_filament_einlegen(p_id text, p_platz int) returns void
language plpgsql set search_path = '' as $$
begin
  if p_platz is not null then update public.ds_filament set platz = null where platz = p_platz and id <> p_id; end if;
  update public.ds_filament set platz = p_platz where id = p_id;
end $$;

-- true = erlaubt. Zählt den Versuch gleich mit.
create function public.ds_grenze(p_schluessel text, p_max int, p_minuten int) returns boolean
language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext(p_schluessel));
  if (select count(*) from public.ds_grenzen where schluessel = p_schluessel and zeit > now() - make_interval(mins => p_minuten)) >= p_max then return false; end if;
  insert into public.ds_grenzen(schluessel) values (p_schluessel);
  return true;
end $$;

-- Zugangsdaten (PayPal, E-Mail, Push) liegen verschlüsselt im Supabase Vault.
create function public.ds_geheim_lesen(p_name text) returns text
language sql security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = p_name and p_name like 'ds\_%' $$;

create function public.ds_geheim_setzen(p_name text, p_wert text, p_nur_neu boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if p_name not like 'ds\_%' then raise exception 'Name nicht erlaubt'; end if;
  perform pg_advisory_xact_lock(hashtext(p_name));
  select id into v from vault.secrets where name = p_name;
  if v is null then perform vault.create_secret(p_wert, p_name);
  elsif not p_nur_neu then perform vault.update_secret(v, p_wert); end if;
end $$;

create function public.ds_aufraeumen() returns void
language sql set search_path = '' as $$
  update public.ds_bestellungen set status = 'verfallen' where status = 'offen' and paypal_capture_id is null and erstellt_am < now() - interval '6 hours';
  delete from public.ds_bestellungen where status = 'verfallen' and paypal_capture_id is null and erstellt_am < now() - interval '14 days';
  delete from public.ds_bestellungen where ist_test and erstellt_am < now() - interval '14 days';
  delete from public.ds_grenzen where zeit < now() - interval '1 day';
  delete from public.ds_ereignisse where zeit < now() - interval '90 days';
$$;

do $$ declare f text; begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'ds\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('ds-bilder','ds-bilder', true, 5242880, array['image/webp','image/jpeg','image/png']),
  ('ds-dateien','ds-dateien', false, 52428800, null);
